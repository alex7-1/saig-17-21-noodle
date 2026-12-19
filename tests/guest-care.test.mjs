import test from 'node:test'
import assert from 'node:assert/strict'
import {kitchen} from './shift.harness.mjs'
import {writeWithModel,defaults} from '../server/studio-copy.js'

test('核料提醒覆盖菜单追问、快捷问及豚豚打招呼',async t=>{
 const h=await kitchen(t)
 const ask=(question,context)=>h.request('guest','ask',{question,context})
 const first=await ask('我对芝麻过敏，招牌几点开卖')
 assert.deepEqual(first.context,{check:true})
 for(const r of [first,await ask('两个人30元呢',first.context),await ask('有不辣的面吗',first.context)]){
  assert.equal(r.source,'menu')
  assert.match(r.message,/向店员核实/)
  assert.deepEqual(r.items,[])
  assert.ok(!r.plan&&!r.assisted)
 }
 const greet=await h.request('guest','buddy/guest/ask',{question:'你好，芝麻过敏吃哪种面'})
 assert.ok(greet.check&&!greet.chat)
 const follow=await h.request('guest','buddy/guest/ask',{question:'两个人30元呢',check:greet.check})
 assert.match(follow.text,/向店员核实/)
 assert.equal(follow.action.key,'restart')
 assert.ok((await ask('热干面两碗')).plan)
})

test('图文要区分未连接、返回不合规与采用的文案',async t=>{
 const {ctx}=await kitchen(t)
 const source={store:ctx.store(),items:ctx.menu(),images:[]}
 const spec=defaults(source,1)
 const write=ask=>writeWithModel({ask},source,spec,3)
 const offline=await write(async()=>{throw Error('offline')})
 assert.equal(offline.mode,'local')
 assert.ok(!offline.rejected)
 for(const raw of ['无格式','{"line":"最好吃","copy":"来一碗"}','{"line":"热面","copy":"只卖1元"}']){
  const result=await write(async()=>raw)
  assert.equal(result.mode,'local')
  assert.equal(result.rejected,true)
  assert.doesNotMatch(result.line+result.copy,/最好吃|只卖1元/)
 }
 const valid=await write(async(_task,input)=>{
  assert.match(JSON.parse(input).版面要求,/26/)
  return '{"line":"鱼籽炸酱面","copy":"挑一筷子，拌开肉酱。"}'
 })
 assert.equal(valid.mode,'model')
})

test('菜名前后及各来几份要按整单核价，分碗不同加料不能混算',async t=>{
 const h=await kitchen(t)
 const ask=question=>h.request('guest','ask',{question,smart:false})
 for(const [text,qty,total] of [
  ['热干面两碗多少钱',[2],1600],['三份热干面加两份豆皮',[3,2],4200],
  ['热干面两碗，豆皮一份',[2,1],2500],['热干面和豆皮各两份',[2,2],3400],
  ['酸梅汤三杯，热干面两碗',[3,2],3400],['鱼籽炸酱面两碗每碗加煎蛋',[2],4200]
 ]){
  const r=await ask(text)
  assert.deepEqual(r.plan.lines.map(l=>l.qty),qty,text)
  assert.equal(r.plan.total,total)
  const items=r.plan.lines.map(l=>({...l,opts:l.opts||[]}))
  assert.equal((await h.request('guest','bag-reading',{items})).total,total)
 }
 for(const text of ['两碗热干面，一碗加蛋一碗不加','热干面两碗，其中一碗加煎蛋','两碗热干面一碗热干面']){
  const r=await ask(text)
  assert.ok(!r.plan)
  assert.match(r.message,/分开/)
 }
})
