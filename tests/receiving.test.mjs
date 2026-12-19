import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {kitchen} from './shift.harness.mjs'
import {parseArrival} from '../server/receiving.js'
const ask='buddy/kitchen/ask',undo='buddy/kitchen/undo'
const say=(question,clarification)=>({question,clarification,key:randomUUID()})
const stock=async(s,name)=>(await s.admin('buddy/stock')).stock.find(x=>x.name===name)

test('豚豚听写｜同音先问，拒绝或取消不动库存，保留口述单价',()=>{
 const heard=parseArrival('倒了十个鸡蛋',[],null,true)
 assert.equal(heard.text,'鸡蛋 10 个 是新到的吗？')
 assert.equal(heard.row,undefined)
 assert.equal(parseArrival('不是',[],heard.draft).row,undefined)
 assert.equal(parseArrival('是的',[],heard.draft).row.qty,10)
 assert.equal(parseArrival('倒了十个鸡蛋',[]),null)
 assert.equal(parseArrival('补了五斤猪肉一斤二十元',[]).row.cents,10000)
 assert.equal(parseArrival('到了猪肉一斤二十元',[]).row.cents,2000)
 assert.equal(parseArrival('进货黄瓜三斤半，共7块5',[]).row.cents,750)
 assert.equal(parseArrival('到了5、6斤牛肉',[]).row,undefined)
})

test('豚豚补料｜库存单位不一致追问数量，盘点后旧撤销失效，账号停用不能补',async t=>{
 const s=await kitchen(t)
 await s.employee('prep')
 const a=await s.request('prep',ask,say('到了两箱鸡蛋，花了50元'))
 assert.ok(a.clarification)
 const r=await s.request('prep',ask,say('五十个',a.clarification))
 assert.equal(r.text,'鸡蛋 +50 个，现在 66 个')
 assert.equal((await s.admin('ledger')).rows[0].cents,5000)
 await s.count(4,70)
 await s.request('prep',undo,{undo:r.undo},409)
 const who=(await s.admin('staff')).staff.find(x=>x.role==='prep')
 await s.admin('staff/'+who.id,{action:'disable'})
 await s.request('prep',ask,say('到了五十个鸡蛋'),401)
 assert.equal((await stock(s,'鸡蛋')).balance,70)
})

test('豚豚补料｜库存按克，按斤报结果。重发、撤销、再撤销及后续入库',async t=>{
 const s=await kitchen(t)
 await s.admin('ledger/stock',{name:'猪肉',unit:'克',balance:60000})
 const before=(await s.admin('ledger')).rows.length
 const body=say('豚豚，到了 500 斤猪肉。')
 const [r,other]=await Promise.all([s.admin(ask,body),s.admin(ask,body)])
 assert.equal(r.text,'猪肉 +500 斤，现在 620 斤')
 assert.equal(r.undo,other.undo)
 assert.equal(r.chat,false)
 assert.equal((await s.admin('ledger')).rows.length,before)
 await s.admin(ask,{...body,question:'到了1斤牛肉'},409)
 await s.admin(ask,say('猪肉到了两斤半'))
 assert.equal((await s.admin(undo,{undo:r.undo})).text,'猪肉 −500 斤，现在 122.5 斤')
 await s.admin(undo,{undo:r.undo},409)
 assert.equal((await s.admin(ask,body)).label,'已撤销')
 const item=await stock(s,'猪肉')
 assert.equal(item.balance,61250)
 const {changes}=await s.admin('ledger/moves?id='+item.id)
 assert.deepEqual(changes.map(m=>m.delta),[-250000,1250,250000,60000])
 const {list}=await s.admin('history')
 assert.deepEqual(list.slice(0,3).map(r=>r.action),['撤销补料','豚豚补料','豚豚补料'])
})

test('豚豚补料｜备料员可以报单价、撤销自己这笔，不能查账、看订单、撤销别人的',async t=>{
 const s=await kitchen(t)
 await s.employee('prep')
 const r=await s.request('prep',ask,say('收到牛肉1.5公斤，每斤20元'))
 assert.equal(r.text,'牛肉 +1.5 公斤，现在 3 公斤')
 assert.equal((await s.admin('ledger')).rows[0].cents,6000)
 await s.request('prep','ledger',null,403)
 await s.request('prep','orders?active=1',null,403)
 assert.deepEqual(await s.request('prep','summary'),{})
 await s.request('prep','ledger/void',{id:1},403)
 await s.admin(undo,{undo:r.undo},404)
 await s.request('prep',undo,{undo:r.undo})
 assert.ok((await s.admin('ledger')).rows[0].voided)
 assert.equal((await stock(s,'牛肉')).balance,1500)
})

test('豚豚补料｜一句追问保留数量与金额，不串账号或重复用答案',async t=>{
 const s=await kitchen(t)
 await s.employee('prep')
 const q=await s.admin(ask,say('到了五百斤肉，花了六千元'))
 assert.equal(q.text,'猪肉还是牛肉？')
 assert.ok(q.clarification)
 const a=say('猪肉',q.clarification)
 assert.equal((await s.request('prep',ask,a)).received,undefined)
 assert.equal(await stock(s,'猪肉'),undefined)
 assert.equal((await s.admin(ask,a)).text,'猪肉 +500 斤，现在 500 斤')
 assert.equal((await s.admin('ledger')).rows[0].cents,600000)
 assert.equal((await s.admin(ask,say('猪肉',q.clarification))).received,undefined)
 const qty=await s.admin(ask,say('鸡蛋到了'))
 assert.equal((await s.admin(ask,say('十个',qty.clarification))).text,'鸡蛋 +10 个，现在 26 个')
 const unit=await s.admin(ask,say('到了牛肉五百'))
 assert.equal((await s.admin(ask,say('克',unit.clarification))).text,'牛肉 +500 克，现在 2000 克')
})

test('豚豚补料｜其他岗位、疑问、否定、模糊数字和混合指令不写库存',async t=>{
 const s=await kitchen(t)
 const before=(await s.admin('ledger')).stock
 for(const who of ['guest','marketing','cashier','kitchen']){
  if(who!=='guest')await s.employee(who)
  const body={...say('到了500斤猪肉'),role:'owner'}
  const result=await s.request(who,ask,body,who==='guest'?401:who==='kitchen'?200:403)
  assert.ok(!result.received)
  await s.request(who,undo,{undo:body.key},who==='guest'?401:403)
  await s.request(who,'buddy/stock',null,who==='guest'?401:403)
 }
 for(const q of ['牛肉到了500斤吗','如果到了500斤猪肉','还没到货500斤猪肉','到了500斤猪肉？','到了2斤猪肉3斤牛肉','补了-5斤牛肉','到了2斤鸡蛋','到了3斤牛肉，改成4斤','到了0斤猪肉','到了3斤猪肉收款100元','库存里牛肉多少','到了三斤牛肉大约60元']){
  assert.ok(!(await s.admin(ask,say(q))).received,q)
 }
 assert.deepEqual((await s.admin('ledger')).stock,before)
})
