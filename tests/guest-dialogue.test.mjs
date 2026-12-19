import test from 'node:test'
import assert from 'node:assert/strict'
import {kitchen} from './shift.harness.mjs'
import {ServiceAccess,MODEL,EFFORT,tasks} from '../server/astra.js'
import {secret} from '../server/base.js'

async function shop(t){
 const calls=[]
 const key=secret()
 let privateCount=0
 const mock={note:'这碗拌开香得很，你想来点酸爽的配菜吗？',ids:[]}
 const s=await kitchen(t,{aiOptions:{
  guestAccess:new ServiceAccess('developer',key),
  localPlan:{credential(){privateCount++;throw Error()},publicInfo:()=>({ready:true})},
  transport:async(_,q)=>{
   const data=JSON.parse(q.body)
   calls.push({store:q.headers.authorization==='Bearer '+key,content:JSON.parse(data.input[0].content),model:data.model,effort:data.reasoning.effort,task:data.instructions,noStore:!data.store})
   if(mock.status)return new Response('',{status:mock.status})
   const text=JSON.stringify(mock)
   return Response.json({status:'completed',model:MODEL,reasoning:{effort:EFFORT},output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]})
  }
 }})
 t.after(()=>assert.equal(privateCount,0))
 const ask=(question,body={})=>s.request('guest','buddy/guest/ask',{question,...body})
 return {...s,ask,calls,mock}
}
test('扫码免配对｜每句调用一次，原话、完整问答、公开菜单和核价后的餐袋，身份和表单不能代付',async t=>{
 const {ask,calls,admin}=await shop(t)
 const q='  豚豚，哎呀！招牌面  多少钱呀？  '
 const a=await ask(q,{bag:[{id:1,qty:2,opts:['伪造'],price:1,note:'备注不外传'}],history:['伪造历史'],actor:'owner',smart:false})
 assert.ok(a.assisted&&a.turn&&!a.chat)
 assert.match(a.text,/元/)
 assert.equal(calls.length,1)
 const first=calls[0].content
 assert.equal(first.原话,q);assert.deepEqual(first.对话,[])
 assert.equal(first.餐袋[0][1],2)
 assert.doesNotMatch(JSON.stringify(first),/伪造|备注不外传|库存|绑定|桌号|取餐码/)
 const second='我是说，这个配冰的合适吗？'
 const b=await ask(second,{turn:a.turn})
 assert.ok(b.assisted&&b.turn!==a.turn)
 assert.deepEqual(calls[1].content.对话,[[q,a.text]])
 const c=await ask('我刚才说的是哪个？',{turn:b.turn})
 assert.ok(c.assisted)
 assert.deepEqual(calls[2].content.对话,[[q,a.text],[second,b.text]])
 assert.equal(calls.length,3)
 for(const call of calls)assert.ok(call.store&&call.noStore&&call.task===tasks.menu&&call.model===MODEL&&call.effort===EFFORT)
 const cfg=await admin('services')
 assert.equal(cfg.developerUsed,3);assert.equal(cfg.planUsed,0)
})
test('顾客隔离｜不按桌号合并，不采信伪造历史，清空即失效，禁用后不跨账户',async t=>{
 const {ask,calls,request,admin}=await shop(t)
 const a=await ask('我偏爱酸的。',{seat:'01'})
 const b=await ask('我的偏好呢？',{seat:'01'})
 assert.deepEqual(calls[1].content.对话,[])
 await request('guest','buddy/guest/forget',{turn:a.turn})
 await request('guest','buddy/guest/ask',{turn:a.turn,question:'再说说'},409)
 await admin('services',{action:'toggle',allowGuest:false})
 assert.equal((await ask('还有呢',{turn:b.turn})).source,'paused')
 assert.equal(calls.length,2)
 await admin('services',{action:'toggle',allowGuest:true,allowDeveloper:false,allowPlan:false})
 assert.ok((await ask('今天吃啥')).assisted)
 assert.equal(calls.length,3)
})
test('顾客问答｜口令、隐私不外送，金额、忌口、库存、后台权限和交易由门店把关',async t=>{
 const {ask,calls,mock}=await shop(t)
 assert.ok((await ask('豚豚，关麦')).stop)
 assert.equal((await ask('豚豚，我的验证码是')).label,'保护隐私')
 assert.equal(calls.length,0)
 mock.note='给你算一共一元，已经付款。'
 const r=await ask('帮我下单')
 assert.ok(!r.assisted&&!r.action);assert.equal(r.label,'请手动确认')
 assert.equal(calls.length,1)
 mock.note='推荐招牌面，放心吃。'
 const care=await ask('芝麻过敏怎么选？')
 const follow=await ask('那另一种呢？',{turn:care.turn})
 for(const a of [care,follow]){assert.ok(a.check&&!a.assisted);assert.match(a.text,/核实配料/)}
 assert.equal(calls.length,1,'核料首问和追问都不得调用模型')
 mock.note='看下当前页面就知道啦。'
 const hidden=await ask('库存还有多少？')
 assert.equal(hidden.action.key,'orders');assert.match(hidden.text,/我的订单/)
 assert.doesNotMatch(JSON.stringify(calls.at(-1).content.菜单),/stock|stockQty|库存|成本/)
 mock.note='这碗是本店招牌。';mock.ids=[1]
 const a=await ask('它是什么价位？')
 assert.ok(a.assisted);assert.match(a.text,/元/)
 mock.status=429
 const offline=await ask('给我说个笑话')
 assert.ok(!offline.assisted&&offline.source==='limit')
 assert.equal(calls.length,4)
})
test('过敏保护｜首问、跨入口和连续追问只给固定核料提示，不接受任何模型文案',async t=>{
 const {ask,calls,mock,request}=await shop(t)
 const fixed='菜品可能共用厨具。有过敏或特殊忌口，请先向店员核实配料和制作方式。'
 const verify=a=>{
  assert.equal(a.text,fixed)
  assert.ok(a.check&&a.turn&&!a.assisted&&!a.chat)
  assert.equal(a.source,'menu')
  assert.equal(a.action.key,'restart')
 }
 for(const payload of [
  {ids:[],note:'来碗热干面吧。'},
  {ids:[2],note:'试试热干面。'},
  {note:'豆皮也行。'},
  {ids:[],note:'先问店员，热干面却可以直接点。'}
 ]){
  delete mock.ids
  Object.assign(mock,payload)
  let a=await ask('我对芝麻过敏，能推荐面吗')
  verify(a)
  for(const q of ['那两个人30元呢','你好','来碗热干面','今天喝什么']){
   a=await ask(q,{turn:a.turn,check:false})
   verify(a)
  }
  await request('guest','buddy/guest/forget',{turn:a.turn})
  verify(await ask('两个人怎么点',{check:true}))
 }
 verify(await ask('芝麻过敏，帮我下单'))
 verify(await ask('有特殊忌口'))
 assert.equal(calls.length,0)
 assert.ok((await ask('关麦',{check:true})).stop)
 mock.ids=[];mock.note='今天想来点酸爽的配菜吗？'
 assert.ok((await ask('重新看菜单，有什么菜？')).assisted)
 assert.equal(calls.length,1)
 assert.deepEqual(calls[0].content.对话,[])
})
