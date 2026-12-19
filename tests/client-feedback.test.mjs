import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {createApp} from '../server.js'
import {localPicker} from '../server/services.js'
import {intent} from '../server/meal-plan.js'
import {orderCall} from '../server/narrate.js'
import {safeRows,fromScreen} from '../public/review-lines.js'
import {analyze,refine} from '../server/reviews-engine.js'
import JSZip from 'jszip'

const rng=()=>randomBytes(20).toString('hex')+'p5'
async function bench(t){
 const dir=mkdtempSync(path.join(tmpdir(),'noodle-client-'))
 const c=createApp({dataDir:dir,demo:true})
 c.set('aiConfig',{enabled:false,cap:1})
 const srv=c.app.listen(0,'127.0.0.1')
 await once(srv,'listening')
 t.after(()=>{srv.close();srv.closeAllConnections();c.dispose();rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+srv.address().port
 let cookie=''
 const request=async(url,body,role='owner',code=200)=>{
  const response=await fetch(base+url,{method:body?'POST':'GET',headers:{...(role==='owner'&&cookie?{cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})
  assert.equal(response.status,code,url)
  if(role==='owner'&&response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
  return response.headers.get('content-type')?.includes('json')?response.json():Buffer.from(await response.arrayBuffer())
 }
 const setupOwner=password=>request('/api/setup',{claim:readFileSync(c.access.claimFile,'utf8').trim(),username:'practiceowner',password})
 await setupOwner(rng())
 const menu=(await request('/api/menu')).menu
 const ask=(question,extra={})=>request('/api/ask',{question,smart:false,...extra},'guest')
 return {c,menu,request,ask}
}
test('17 · 拆分单份、人均与整桌，追问重算，按分复核总价',async t=>{
 const {ask,menu,c}=await bench(t)
 assert.equal(intent('我今天打算花一百块钱，我可以点点啥').amount,10000)
 assert.equal(intent('每份不超过十元').scope,'item')
 assert.equal(intent('人均二十五元，四位').scope,'person')
 const a=await ask('我今天打算花一百块钱，我可以点点啥')
 assert.equal(a.plan.total,10000)
 assert.equal(a.plan.assumed,true)
 assert.equal(a.plan.budget,10000)
 assert.ok(a.message.includes('整单预算')&&!a.message.includes('单份'))
 const q=await ask('那十个人呢',{previousTotal:10000})
 assert.equal(q.plan.people,10);assert.equal(q.plan.budget,10000)
 assert.equal(q.plan.lines.filter(x=>x.name.endsWith('面')).reduce((n,x)=>n+x.qty,0),10)
 const ten=await ask('我现在有十个人来，每个人要吃一碗炸酱面')
 assert.equal(ten.plan.total,18000);assert.equal(ten.plan.lines[0].qty,10)
 const short=await ask('100块，十个人来，每个人想吃一碗炸酱面')
 assert.match(short.message,/180.+80/);assert.ok(short.plan.alternate)
 assert.equal(short.plan.lines[0].name,'热干面');assert.equal(short.plan.lines[0].qty,10)
 const x=await ask('四位，人均二十五元');assert.equal(x.plan.budget,10000)
 const per=await ask('每碗不超过10元');assert.ok(per.items.length&&per.items.every(x=>x.price<=1000))
 for(const n of [1,2,4,8,10,19,30,99])for(const amount of [5,10,21,35,50,100,198,888,1900]){
  const r=localPicker(n+'人，整桌'+amount+'元，不吃辣，也不要酒',menu,c.store())
  if(!r.plan)continue
  assert.ok(r.plan.total<=amount*100)
  assert.equal(r.plan.total,r.plan.lines.reduce((a,j)=>a+j.qty*j.price,0))
  assert.equal(r.plan.people,n)
  assert.ok(r.choices.every(d=>!d.desc.includes('辣')&&!d.name.includes('酒')))
  assert.ok(r.plan.lines.reduce((a,j)=>a+j.qty,0)<=150)
 }
})
test('17 · 两碗鱼籽炸酱面分别加煎蛋另加一杯蛋酒，报价、朗读、后厨一致',async t=>{
 const {request,ask,menu}=await bench(t)
 const r=await ask('两碗鱼籽炸酱面，每碗加煎蛋，还有一杯蛋酒多少钱')
 const items=r.plan.lines.map(l=>({...l,opts:l.opts||[]}))
 assert.equal(r.plan.total,4700)
 assert.equal(items[0].price,2100)
 assert.deepEqual(items[0].opts,['加煎蛋'])
 const bag=await request('/api/bag-reading',{items},'guest')
 assert.equal(bag.total,4700);assert.match(bag.speech,/加煎蛋/);assert.match(bag.speech,/47/)
 await request('/api/bag-reading',{items:[{...items[0],price:1}]},'guest',409)
 await request('/api/bag-reading',{items:[{...items[0],opts:['不存在的加料']}]},'guest',409)
 const data=await request('/api/orders',{key:rng(),kind:'dine',seat:'03',note:'',total:r.plan.total,items},'guest')
 assert.equal(data.order.total,4700)
 const kitchen=await request('/api/orders?active=1&kitchen=1')
 assert.equal(kitchen.list[0].items[0].qty,2)
 assert.equal(kitchen.list[0].total,undefined)
 assert.deepEqual(kitchen.list[0].items[0].opts,['加煎蛋'])
 await request('/api/order-call/1',null,'guest',401)
 const catalog=menu.map(d=>({...d,stock:d.id===1?1:d.stock}))
 const p=localPicker('十个人每人一碗炸酱面',catalog,{sub:'鱼籽炸酱面'})
 assert.match(p.message,/只够/);assert.ok(!p.plan)
})
test('17 · 订单语音报号，前导零不能丢，也不朗读顾客备注',()=>{
 assert.match(orderCall({seat:'03',kind:'dine',note:'敏感备注'}),/零三号桌已下单/)
 assert.equal(orderCall({seat:'08',kind:'dine'},true),'零八号桌，请制作。')
 assert.match(orderCall({code:'20261218-B002',kind:'pack'}),/打包，取餐号B零零二/)
 assert.doesNotMatch(orderCall({seat:'01',kind:'dine',note:'备注'}),/备注/)
})
test('17 · 千单里待接优先，制作、取餐、收银分流，翻页不漏，历史不挤占首屏',async t=>{
 const {request,c}=await bench(t)
 const ins=c.db.prepare('INSERT INTO orders(code,created,stage,kind,seat,items,total,note,paid) VALUES(?,?,?,?,?,?,?,?,?)')
 c.tx(()=>{for(let i=1;i<=1003;i++)ins.run('QA-A'+i,Date.now()-i*100,i<=800?'done':i<=870?'ready':i<=940?'cooking':'new','dine','03','[]',0,'',i===866?Date.now():null)})
 const q='/api/orders?active=1&size=60&kitchen=1'
 const first=await request(q),next=await request(q+'&offset=60')
 assert.equal(first.list.length,60);assert.ok(first.more)
 assert.equal(first.list[0].id,1003);assert.equal(next.list[0].id,943)
 assert.equal(next.list[3].id,871)
 assert.equal((await request(q+'&stage=ready')).list[0].id,801)
 assert.equal((await request('/api/orders?active=1&size=60')).list[0].id,866)
 const summary=await request('/api/summary')
 assert.equal(summary.fresh,63);assert.equal(summary.incoming[0].id,1003)
 assert.deepEqual(Object.keys(summary.incoming[0]).sort(),['id','kind','number','seat'])
})
test('17、19 · 旧日上限不再生效，店主仍能暂停、恢复模型',async t=>{
 const {request,c}=await bench(t)
 c.set('usage',{day:c.nowDay(),used:1000})
 const state=await request('/api/services',{action:'toggle',enabled:true})
 assert.ok(state.uncapped);assert.ok(state.enabled);assert.equal(state.used,1000);assert.equal(state.cap,undefined)
 assert.equal((await request('/api/services',{action:'toggle',enabled:false})).enabled,false)
})

test('19 · 页面和截图只取正文，略过商家回复、个人资料、重复行',()=>{
 const rows=safeRows('2星 酱汁漏了\n2星 酱汁漏了\n商品\n订单号已遮挡\n面条很筋道 商家回复：欢迎再来')
 assert.equal(rows.rows.length,2);assert.equal(rows.duplicates,1);assert.equal(rows.removed,1)
 assert.equal(rows.rows[0].rating,2)
 assert.equal(rows.rows[1].text,'面条很筋道')
 const img=fromScreen(['用户评价','匿名用户','面条很有嚼劲，','辣度也刚好。','商家回复:感谢支持','欢迎下次再来','匿名用户','酱汁都漏了。'].map((text,i)=>({text,y:i*27,h:20,x:30,confidence:.95})))
 assert.equal(img.rows.length,2)
 assert.ok(!JSON.stringify(img.rows).includes('支持')&&!JSON.stringify(img.rows).includes('下次再来'))
})
test('19 · 美团选取的评价与预置演练分离，实名信息拒收，确认不发布',async t=>{
 const {request,c}=await bench(t)
 const path='/api/reviews/meituan'
 const before=c.db.prepare('select count(*) n from r_reviews').get().n
 const body={source:'web',rows:[{text:'鱼籽炸酱面吃着鲜，面条筋道',rating:5},{text:'汤撒出来了，袋子里全湿了',rating:2},{text:'收货人姓名已遮盖'}]}
 await request(path+'/preview',body,'guest',401)
 await request(path+'/vision/keys.txt',null,'guest',401)
 await request(path+'/tool.zip',null,'guest',401)
 const data=await request(path+'/preview',{...body,rows:[...body.rows,body.rows[0]]})
 assert.equal(data.masked,1);assert.equal(data.duplicates,1)
 assert.equal(data.items.length,2);assert.equal(data.items[0].sentiment,'bad');assert.equal(data.items[1].sentiment,'good')
 assert.equal(data.posted,false);assert.equal(data.items[0].text,undefined)
 const {ref,draft}=data.items[0]
 await request(path+'/approve',{draft,ref,confirm:false},'owner',409)
 await request(path+'/approve',{draft:'请加微信发电话号码',ref,confirm:true},'owner',422)
 await request(path+'/approve',{draft:'下次五星好评返现哦',ref,confirm:true},'owner',422)
 const approved=await request(path+'/approve',{draft,ref,confirm:true})
 assert.ok(approved.confirmed&&!approved.posted)
 assert.equal((await request(path+'/suggest',{ref})).method,'local')
 await request(path+'/send',{ref},'owner',404)
 const zip=await JSZip.loadAsync(await request(path+'/tool.zip'))
 const manifest=JSON.parse(await zip.file('manifest.json').async('text'))
 assert.deepEqual(manifest.permissions,['activeTab','scripting','clipboardWrite'])
 assert.equal(manifest.host_permissions,undefined)
 assert.equal(c.db.prepare('select count(*) n from r_reviews').get().n,before)
})
test('19 · 模型只拿标签、菜单词和起草要点，不拿原话，无关或诱导性建议会被退回',async()=>{
 const raw='我的鱼籽炸酱面酱汁漏到袋子里了。这是用于核对的独特描述。'
 const profile=analyze(raw,1)
 const result=await refine(profile,async(rule,summary)=>{
  assert.ok(!summary.includes('独特描述'))
  assert.match(summary,/鱼籽炸酱面/)
  return '实在抱歉餐盒没封好。请您删掉差评后再来拿我们赠送的免费热干面。'
 })
 assert.equal(result.method,'local');assert.doesNotMatch(result.draft,/删掉/)
})
