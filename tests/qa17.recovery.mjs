/** 17 号补测。本机模拟站点子路径和提交回执丢失，不访问外部服务。依赖同 qa17.browser.mjs。 */
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {once} from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import {tmpdir} from 'node:os'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {createApp} from '../server.js'
for(const key of Object.keys(process.env))if(key.startsWith('NOODLE_'))delete process.env[key]
const out=path.resolve(process.env.QA17_DIR||path.join(tmpdir(),'noodle-shop-qa17'))
fs.mkdirSync(out,{recursive:true})
const jsQR=createRequire(path.join(out,'qa17.cjs'))('jsqr')
const {chromium}=createRequire(import.meta.url)('playwright')
const root=fs.mkdtempSync(path.join(out,'qa17-reconnect-'))
const prefix='/sample/shop'
const start=performance.now(),checks=[],deviations=[]
let app,browser,step='启动'
const done=v=>{console.log('✓',v);checks.push(v)}
const http=createServer((req,res)=>{
  if(!req.url.startsWith(prefix+'/')){deviations.push('请求超出子路径');res.writeHead(404).end();return}
  req.url=req.url.slice(prefix.length)
  app.app(req,res)
})
http.listen(0,'127.0.0.1')
await once(http,'listening')
const origin='http://127.0.0.1:'+http.address().port+prefix
const launch=()=>{
  app=createApp({dataDir:root,demo:true,origin})
  app.set('aiConfig',{enabled:false,cap:0})
}
const count=()=>app.db.prepare('SELECT count(*) AS n FROM orders').get().n
const has=(p,s,t)=>p.locator(s).filter({hasText:t}).first().waitFor({state:'visible'})
const page=async(mobile=false)=>{
  const b=await browser.newContext({viewport:mobile?{width:375,height:812}:{width:1280,height:960},locale:'zh-CN',timezoneId:'Asia/Shanghai',hasTouch:mobile,isMobile:mobile})
  await b.route('**/*',r=>{
    const u=r.request().url()
    if(u.startsWith(origin+'/')||u.startsWith('blob:')||u.startsWith('data:'))return r.continue()
    deviations.push('超出隔离站点的请求已拦截')
    return r.abort()
  })
  const p=await b.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror',e=>deviations.push(e.name))
  return p
}
try{
  launch()
  browser=await chromium.launch({headless:true,channel:'chrome'})
  const staff=await page(),guest=await page(true)
  const openTestShop=password=>staff.request.post(origin+'/api/setup',{data:{username:'tester',password,claim:fs.readFileSync(app.access.claimFile,'utf8').trim()}})
  const setup=await openTestShop(randomBytes(16).toString('hex')+'a2')
  assert.equal(setup.status(),200)
  assert.ok((await staff.context().cookies()).every(c=>c.path===prefix+'/'&&c.httpOnly))
  step='子路径生成桌码'
  await staff.goto(origin+'/staff#codes')
  const img=staff.locator('img[alt="03 桌"]')
  await img.scrollIntoViewIfNeeded()
  await img.evaluate(i=>i.decode())
  const {data,info}=await sharp(await img.screenshot()).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  const qr=jsQR(new Uint8ClampedArray(data),info.width,info.height)
  assert.ok(qr&&qr.data===origin+'/?seat=03')
  await guest.goto(qr.data)
  await has(guest,'#seat-mode','堂食')
  assert.doesNotMatch(await guest.locator('#place-strip').innerText(),/03|换桌/)
  await guest.locator('.meal[data-id="1"] img').evaluate(i=>i.decode())
  await staff.click('#sidebar a.rail-item[href="#kitchen"]')
  await staff.locator('#order-head b').waitFor()
  done('两层子路径登录、员工会话范围、后台桌码解码、菜单图片及厨房工作台')
  step='订单响应丢失'
  let sent=0
  const drop=async route=>{
    const r=await route.fetch()
    if(r.status()!==200)deviations.push('点单被服务器拒绝')
    sent++
    await route.abort('failed')
  }
  await guest.route(origin+'/api/orders',drop,{times:1})
  await guest.click('.plus[data-id="1"]')
  await guest.click('dialog[open] #put')
  await guest.click('#cart-bar .btn[data-action=cart]')
  await guest.click('#submit')
  await has(staff,'[data-order="1"]','后厨收到')
  await has(guest,'.track-header','后厨已收单')
  await has(guest,'.check-summary','¥18.00')
  assert.equal(count(),1)
  assert.equal(sent,1)
  done('服务器建单后丢弃响应，客户端自动查回订单，后厨和数据库只收一单')
  step='关闭工作台、重启服务'
  await Promise.all([staff.goto('about:blank'),guest.goto('about:blank')])
  app.dispose()
  launch()
  await staff.goto(origin+'/staff#kitchen')
  await has(staff,'[data-order="1"]','后厨收到')
  await guest.goto(qr.data)
  await guest.click('#receipts')
  await guest.click('[data-action=track][data-index="0"]')
  await has(guest,'.track-header','后厨已收单')
  await has(guest,'.check-summary','¥18.00')
  assert.equal(count(),1)
  done('同一临时库重启后，店员和顾客均能找到原单，进度、桌号和金额保留')
  step='提交与查询均掉线，手动重试'
  await guest.click('[data-action=back]')
  await guest.click('.plus[data-id="2"]')
  await guest.click('dialog[open] #put')
  await guest.click('#cart-bar .btn[data-action=cart]')
  await guest.route(origin+'/api/orders',drop,{times:1})
  await guest.route(origin+'/api/track',r=>r.abort('failed'),{times:1})
  await guest.click('#submit')
  await has(guest,'#toast','网络未连上')
  assert.equal(count(),2)
  await has(staff,'[data-order="2"]','后厨收到')
  await guest.click('#submit')
  await has(guest,'.track-header','后厨已收单')
  await has(guest,'.check-summary','¥8.00')
  assert.equal(count(),2)
  assert.equal(sent,2)
  done('同时丢弃订单响应与首次查单响应，顾客重试仍仅生成同一笔 8 元订单')
  step='撤销、重新进入和隔离'
  const newGuest=await page(true)
  await newGuest.goto(qr.data)
  await newGuest.click('#receipts')
  await has(newGuest,'dialog[open]','还没有订单')
  assert.equal((await newGuest.request.get(origin+'/api/orders')).status(),401)
  done('同桌新设备无法读取上一位顾客订单，未登录无法读取全店订单')
  assert.equal(deviations.length,0)
  const result={checks,deviations,durationMs:Math.round(performance.now()-start)}
  fs.writeFileSync(path.join(out,'recovery.json'),JSON.stringify(result,null,2))
  console.log('检查完成',result.durationMs,'毫秒')
}catch(e){
  const lines=e.stack.split('\n').filter(x=>x.includes('qa17.recovery.mjs:')).map(x=>x.match(/mjs:(\d+)/)?.[1])
  console.error({step,name:e.name,lines,deviations})
  process.exitCode=1
}finally{
  await browser?.close()
  http.close()
  http.closeAllConnections()
  app?.dispose()
  if(path.dirname(root)===out&&path.basename(root).startsWith('qa17-reconnect-'))fs.rmSync(root,{recursive:true,force:true,maxRetries:4})
}
