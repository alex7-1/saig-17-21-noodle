import test from 'node:test'
import assert from 'node:assert/strict'
import {opening,shift,advance,demoShop} from '../public/market-shift.js'
import {practice,insights} from '../server/member-insights.js'
import {huddle} from '../server/member-crew.js'
import {existsSync,readFileSync} from 'node:fs'

test('21｜五岗样例与后台三十天演练相同，电脑交付包不带旧演示页，纯计算模块无对外请求',()=>{
 const t=Date.parse('2026-12-18T19:30:00+08:00')
 const data=huddle(null,{...insights(practice(t),t,30),sample:true},null)
 assert.deepEqual(demoShop(),data.table)
 const retired=['five.js','five.html','five.css']
 const portable=existsSync(new URL('../runtime/node.exe',import.meta.url))
 if(portable)for(const f of retired)assert.equal(existsSync(new URL('../public/'+f,import.meta.url)),false,'电脑包仍带旧演示文件 '+f)
 for(const f of [...(portable?[]:retired),'market-shift.js','serving.js']){
  const code=readFileSync(new URL('../public/'+f,import.meta.url),'utf8')
  assert.doesNotMatch(code,/https?:|\/api\/|localStorage|sessionStorage|document\.cookie|fetch\(|XMLHttpRequest|sendBeacon|EventSource|WebSocket/)
 }
})

test('21｜演练先按缺料改变方案，经顾客同意才换面，差评暂停宣传，退订排除旧卡',()=>{
 for(const route of ['swap','stock']){
  const s0=opening(),s1=advance(s0,'short')
  assert.equal(shift(s0).p.limit,12);assert.equal(s1.missing,196)
  assert.equal(shift(s1).p.enough,false)
  for(const key of ['preview','check','leak','stop'])assert.equal(advance(s1,key),s1)
  const s2=advance(s1,route),s3=advance(s2,'leak')
  assert.equal(shift(s2).p.enough,true)
  assert.equal(s2.dish,route==='swap'?2:1)
  assert.equal(s3.paid,route==='swap'?8000:18000)
  assert.equal(shift(s3).p.focus,'care');assert.equal(shift(s3).p.promote,false)
  const s4=advance(s3,'check')
  assert.equal(shift(s4).p.promote,route==='stock')
  assert.equal(advance(s4,'preview'),s4)
  const s5=advance(s4,'stop'),s6=advance(s5,'preview')
  assert.equal(shift(s5).p.batch,1);assert.equal(s6.part,6)
  assert.deepEqual(advance(s6,'reset'),opening())
 }
})
