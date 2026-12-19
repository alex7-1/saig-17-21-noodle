import test,{after,before} from 'node:test'
import assert from 'node:assert/strict'
import {createApp} from '../server.js'
import {secret} from '../server/base.js'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import sharp from 'sharp'
const safeDir=mkdtempSync(join(tmpdir(),'jc17-check-'))
const pw=secret()+'9w', names=['owner','cashier','kitchen','marketing']
const auth={}
let ctx,s,url
async function start(){
 ctx=createApp({dataDir:safeDir,demo:true})
 s=ctx.app.listen(0,'127.0.0.1');await once(s,'listening')
 url='http://127.0.0.1:'+s.address().port
}
async function stop(){
 s.closeAllConnections();await new Promise(ok=>s.close(ok));ctx.dispose()
}
async function call(who,path,body,expected=200,origin){
 const headers={}
 if(origin)headers.origin=origin
 if(who&&auth[who])headers.cookie=auth[who]
 if(body)headers['content-type']='application/json'
 const r=await fetch(url+'/api/'+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined})
 const o=await r.json()
 if(expected)assert.equal(r.status,expected,path+' expected '+expected+' got '+r.status+' '+(o.error||''))
 if(who&&r.headers.get('set-cookie'))auth[who]=r.headers.get('set-cookie').split(';')[0]
 return {...o,http:r.status}
}
const owner=(...a)=>call('owner',...a), pub=(...a)=>call('',...a)
const creds=username=>{const row={username};row.password=pw;return row}
const makeOrder=(dish,qty=1,opts=[],extra=0)=>({key:secret(),kind:'dine',seat:'01',note:'少葱',items:[{id:dish.id,price:dish.price+extra,version:dish.version,qty,opts}],total:(dish.price+extra)*qty})
const getDish=async id=>(await pub('menu')).menu.find(d=>d.id===id)
const doStep=async(role,o,action,data={},status=200)=>(await call(role,'orders/'+o.id,{action,revision:o.revision,...data},status)).order
before(start)
after(async()=>{await stop();rmSync(safeDir,{recursive:true,force:true})})
test('开通、账号岗位、未登录与跨站保护',async()=>{
 await pub('manage',null,401)
 await pub('setup',{...creds('owner'),claim:'no'},403)
 const one=readFileSync(ctx.access.claimFile,'utf8')
 await owner('setup',{...creds('owner'),claim:one})
 await pub('setup',{...creds('owner'),claim:one},409)
 for(const role of names.slice(1)){
  await owner('staff',{...creds(role),role,name:role})
  await call(role,'login',creds(role))
  for(const path of ['ledger','archives','history','staff','reviews','services'])await call(role,path,null,403)
  await call(role,'store',{open:false},403)
  assert.ok(!(await call(role,'summary')).ledger)
 }
 await owner('staff/1',{action:'remove'},400)
 await owner('staff',{...creds('extra'),name:'额外',role:'owner'},400)
 await owner('store',{open:false},403,'https://example.invalid')
 await call('marketing','orders',null,403)
 await call('cashier','studio/state',null,403)
})
test('17 · 价格、规格、售罄、停单和旧菜单',async()=>{
 let item=await getDish(1)
 const b=makeOrder(item,2,['加面'],200)
 await pub('orders',{...b,total:1},409)
 await pub('orders',{...b,items:[{...b.items[0],price:1}]},409)
 await pub('orders',{...b,items:[{...b.items[0],qty:-1}]},400)
 await pub('orders',{...b,items:[{...b.items[0],opts:['加面','加面']}]},400)
 await pub('orders',{...b,seat:'999'},400)
 await owner('dishes',{id:1,version:item.version,price:2025})
 await pub('orders',b,409)
 item=await getDish(1);assert.equal(item.price,2025)
 await owner('dishes',{id:1,version:item.version,offsale:true})
 const t=await getDish(1);assert.equal(t.soldout,true)
 await pub('orders',makeOrder(t),409)
 const ans=await pub('ask',{question:'想吃鱼籽炸酱面'})
 assert.ok(!ans.items.some(it=>it.id===1))
 await owner('dishes',{id:1,version:t.version,price:1800,offsale:false})
 await owner('store',{open:false});await pub('orders',makeOrder(await getDish(1)),409)
 await owner('store',{open:true})
})
test('17 · 十次重复提交只生成一单，后厨不展示金额，状态不能跳步',async()=>{
 const request=makeOrder(await getDish(1),2,['加面','加煎蛋'],500)
 const result=await Promise.all(Array.from({length:10},()=>pub('orders',request)))
 assert.equal(new Set(result.map(o=>o.order.id)).size,1)
 assert.equal(result.filter(o=>!o.repeat).length,1)
 await pub('orders',{...request,note:'改口'},409)
 let o=result[0].order;assert.equal(o.total,4600)
 const r=await call('kitchen','orders?active=1')
 assert.equal(r.list.length,1);assert.equal(r.list[0].total,undefined);assert.equal(r.list[0].items[0].price,undefined)
 await call('kitchen','seen',{ids:[o.id]})
 assert.ok((await pub('track',{key:request.key})).order.seen)
 await doStep('cashier',o,'accept',{},403)
 await doStep('kitchen',o,'ready',{},409)
 await doStep('kitchen',o,'paid',{total:4600},403)
 const old=o;o=await doStep('kitchen',o,'accept')
 const seen=o.seen
 o=await doStep('cashier',o,'remind')
 assert.equal(o.seen,seen)
 assert.ok((await call('kitchen','orders?active=1')).list[0].reminded)
 await doStep('kitchen',old,'accept',{},409)
 await doStep('owner',o,'collect',{},409)
 o=await doStep('kitchen',o,'ready')
 assert.equal(o.stage,'ready')
 assert.equal(o.reminded,undefined)
 const prior=(await owner('summary')).ledger
 o=await doStep('cashier',o,'paid',{total:4600})
 await doStep('cashier',o,'paid',{total:4600},409)
 assert.equal((await owner('summary')).ledger.income-prior.income,4600)
 o=await doStep('cashier',o,'collect')
 o=await doStep('cashier',o,'refund',{cents:300,reason:'少加料'})
 assert.equal((await owner('summary')).ledger.income-prior.income,4300)
 assert.equal((await pub('track',{key:request.key})).order.refunded,300)
 await doStep('owner',o,'refund',{cents:4400,reason:'超额'},400)
})
test('17、18 · 争抢最后一份，已收款再取消回补库存与销售额',async()=>{
 let i=await getDish(2)
 await owner('dishes',{id:2,version:i.version,stock:1})
 i=await getDish(2)
 const results=await Promise.all(Array.from({length:8},()=>pub('orders',{...makeOrder(i),kind:'pack',seat:''},0)))
 assert.equal(results.filter(r=>r.http===409).length,7)
 assert.ok((await getDish(2)).soldout)
 await owner('dishes',{id:2,version:i.version,price:880,originalStock:i.stock,stock:3},409)
 await owner('dishes',{id:2,version:i.version,price:880,originalStock:i.stock,stock:i.stock})
 assert.equal((await getDish(2)).stock,0)
 const cur=await getDish(2)
 await owner('dishes',{id:2,version:cur.version,price:i.price})
 let o=results.find(r=>r.http===200).order
 const value=(await owner('summary')).ledger.income
 o=await doStep('owner',o,'paid',{total:800})
 o=await doStep('cashier',o,'cancel',{reason:'打包重复'})
 assert.equal(o.refunded,800)
 assert.equal((await getDish(2)).stock,1)
 assert.equal((await owner('summary')).ledger.income,value)
})
test('17、20 · 上传权限、素材来源、分类、引用保护、历史价',async()=>{
 const png=await sharp({create:{width:160,height:160,channels:3,background:'#336644'}}).png().toBuffer()
 const upload={name:'原始菜图',data:png.toString('base64')}
 await owner('images',upload,400)
 await call('kitchen','images',{...upload,ai:true},403)
 const img=await owner('images',{...upload,ai:true})
 await owner('images',{...upload,ai:true,data:Buffer.from('invalid').toString('base64')},400)
 const cat=(await owner('categories',{name:'试吃'})).categories.at(-1)
 const params={name:'加餐',price:1000,cat:cat.id,image:img.url}
 const {id}=await owner('dishes',params)
 const d=await getDish(id)
 assert.equal(d.ai,true)
 await owner('images/'+img.id+'/remove',{},409)
 await owner('categories',{id:cat.id,remove:true},409)
 const o=(await pub('orders',makeOrder(d))).order
 await owner('dishes',{id,version:d.version,remove:true})
 await owner('images/'+img.id+'/remove',{})
 await owner('categories',{id:cat.id,remove:true})
 const found=(await owner('orders')).list.find(r=>r.id===o.id)
 assert.equal(found.total,1000);await doStep('owner',o,'cancel',{reason:'测试结束'})
})
test('17、20 · 宣传可调素材顺序，后厨无权，旧页面不覆盖新顺序',async()=>{
 const before=(await owner('images')).images.map(i=>i.id)
 const url='images/'+before.at(-1)+'/position'
 const change={index:1,order:before.join(',')}
 await call('kitchen',url,change,403)
 await call('marketing',url,change)
 await owner(url,change,409)
 const after=(await owner('images')).images.map(i=>i.id)
 assert.deepEqual(after,[before.at(-1),...before.slice(0,-1)])
 await owner(url,{index:after.length,order:after.join(',')})
 assert.deepEqual((await owner('images')).images.map(i=>i.id),before)
})
test('四题联动 · 改价拦旧稿、漏汁整改带到打包单、收款不重记、退款回写日周报',async()=>{
 const {stamp,spec}=await owner('studio/state')
 const art=await owner('studio/save',{stamp,spec})
 await owner('studio/approve/'+art.id,{confirmed:true})
 await owner('studio/printed/'+art.id,{})
 const initial=await getDish(1)
 await owner('dishes',{id:1,version:initial.version,price:2000})
 assert.ok((await owner('studio/state')).replacements.some(r=>r.id===art.id))
 await owner('studio/download/'+art.id,null,409)
 const text='酱汁漏了，袋底全湿了。'
 await owner('reviews/import',{text})
 const review=(await owner('reviews?q='+encodeURIComponent('袋底全湿'))).items[0]
 const {task}=await owner('reviews/'+review.id+'/task',{version:review.version,action:'seal'})
 const taskURL='reviews/tasks/'+task.id
 await call('kitchen',taskURL+'/done',{})
 const closed=await owner(taskURL+'/review',{decision:'close'})
 assert.equal(closed.task.packing,true)
 const base=await owner('ledger')
 const dish=await getDish(1),request={...makeOrder(dish,2),kind:'pack',seat:''}
 let o=(await pub('orders',request)).order
 assert.equal(o.total,4000)
 assert.equal((await pub('orders',request)).order.id,o.id)
 const kitchen=async()=>(await call('kitchen','orders?active=1')).list.find(r=>r.id===o.id)
 assert.equal((await kitchen()).packing.length,1)
 assert.equal(JSON.stringify(await kitchen()).includes('袋底全湿'),false)
 await call('kitchen',taskURL+'/packing',{enabled:false},403)
 await owner(taskURL+'/packing',{enabled:false})
 assert.deepEqual((await kitchen()).packing,[])
 o=await doStep('kitchen',o,'accept')
 o=await doStep('cashier',o,'paid',{total:4000})
 const {entries}=await owner('ledger/parse',{text:'刚才两碗面卖了四十'})
 assert.ok(entries[0].duplicates.some(d=>d.orderId===o.id))
 assert.equal((await owner('ledger')).daily.income-base.daily.income,4000)
 o=await doStep('kitchen',o,'ready')
 o=await doStep('cashier',o,'collect')
 await doStep('cashier',o,'refund',{cents:2000,reason:'退一碗'})
 const current=await owner('ledger')
 for(const f of ['daily','weekly'])assert.equal(current[f].income-base[f].income,2000)
 await owner('studio/retire/'+art.id,{confirmed:true})
 await owner('dishes',{id:1,version:dish.version,price:initial.price})
})
test('17 · 不夸张宣传、过敏提示、预算、账号实时撤权',async()=>{
 await owner('dishes',{id:1,version:(await getDish(1)).version,name:'最正宗的面'},400)
 assert.equal((await pub('ask',{question:'芝麻过敏'})).items.length,0)
 const budget=await pub('ask',{question:'十元以内，不吃辣'})
 assert.ok(budget.items.length&&budget.items.every(d=>d.price<=1000&&!d.desc.includes('辣')))
 const c=(await owner('staff')).staff.find(s=>s.role==='cashier')
 const ep='staff/'+c.id
 await owner(ep,{action:'disable'});await call('cashier','orders',null,401)
 await owner(ep,{action:'enable'});await call('cashier','orders',null,401)
 await call('cashier','login',creds('cashier'))
 await owner(ep,{action:'remove'});await call('cashier','orders',null,401)
})
test('备份恢复、账本权限与进程重启',async()=>{
 const spot=await owner('table-spots',{table:'01',label:'靠窗',revision:(await owner('manage')).ver})
 const id=(await owner('archives',{action:'new'})).list[0].id
 await owner('table-spots',{id:spot.id,remove:true,revision:(await owner('manage')).ver})
 assert.equal((await pub('menu?spot='+spot.id)).binding,null)
 await owner('store',{name:'新店名'})
 await owner('archives',{confirm:'wrong',action:'restore',id},403)
 await owner('archives',{confirm:pw,action:'restore',id})
 assert.equal((await pub('menu')).store.name,'一碗江城')
 assert.ok((await pub('menu?spot='+spot.id)).binding)
 const before=(await owner('summary')).ledger
 await stop();await start()
 assert.equal((await owner('manage')).spots.find(p=>p.id===spot.id).table,'01')
 assert.deepEqual((await owner('summary')).ledger,before)
 await call('kitchen','ledger',null,403)
})
