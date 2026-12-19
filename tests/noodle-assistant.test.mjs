import test from 'node:test'
import assert from 'node:assert/strict'
import {kitchen} from './shift.harness.mjs'
import {shopAssistant} from '../public/noodle-assistant.js'

const statement='我今天买了20斤猪肉 卖出去100碗热干面，帮我记一下'
function client(s,who,openLedger){
 const calls=[]
 const request=async(input,options)=>{
  const pathname=new URL(input).pathname.split('/public/').at(-1)
  const body=options.body?JSON.parse(options.body):undefined
  calls.push(pathname)
  try{return {ok:true,json:async()=>await s.request(who,pathname.replace(/^api\//,''),body)}}catch(e){throw e}
 }
 return {helper:shopAssistant({staff:who!=='guest',request,openLedger}),calls}
}
test('悬浮豚豚｜截图原句拆成两笔，只出草稿且金额不编造',async t=>{
 const s=await kitchen(t),opened=[]
 const before=await s.admin('ledger')
 const c=client(s,'owner',async text=>opened.push(text))
 const answer=await c.helper.ask(statement)
 assert.match(answer.reply,/猪肉.*20斤.*热干面.*100碗/)
 assert.equal(answer.action.title,'核对流水')
 assert.equal(opened.length,0)
 assert.deepEqual((await s.admin('ledger')).rows,before.rows)
 await answer.action.run()
 assert.deepEqual(opened,[statement])
 assert.ok(c.calls.every(p=>!p.includes('entries')&&!p.includes('_tuntun')))
 const rows=(await s.admin('ledger/parse',{text:statement})).entries
 assert.equal(rows.length,2)
 assert.equal(rows[0].cents,0)
})
test('悬浮豚豚｜访客和其他岗位不能得到记账草稿',async t=>{
 const s=await kitchen(t)
 for(const role of ['guest','kitchen','prep','cashier','marketing']){
  if(role!=='guest')await s.employee(role)
  const c=client(s,role)
  const a=await c.helper.ask(statement)
  assert.equal(a.action,undefined)
  assert.match(a.reply,/店主/)
  assert.ok(c.calls.every(p=>!p.includes('ledger')))
 }
})
test('悬浮豚豚｜店内查询不经过电脑配对，不提交补料',async t=>{
 const s=await kitchen(t),c=client(s,'owner')
 const a=await c.helper.ask('还有多少单')
 assert.match(a.reply,/0单/)
 assert.ok(c.calls.includes('api/buddy/kitchen/ask'))
 assert.ok(c.calls.every(p=>!p.includes('_tuntun')&&!p.includes('entries')))
})
test('悬浮豚豚｜确认前身份变化拒绝打开旧草稿',async t=>{
 const s=await kitchen(t),c=client(s,'owner',()=>assert.fail('stale action'))
 const a=await c.helper.ask(statement)
 await s.admin('logout',{})
 await assert.rejects(a.action.run(),/登录已变化/)
})
