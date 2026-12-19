import test from 'node:test'
import assert from 'node:assert/strict'
import {kitchen} from './shift.harness.mjs'

// A successful HTML response alone cannot catch a broken lazy staff view.
// Walk the dependencies the browser will request, including the two sound threads.
test('整店入口｜后厨、收银、其他岗位和点餐页的静态依赖必须逐层可载入',async t=>{
 const online=process.env.NOODLE_FRONTEND_CHECK
 const base=online?new URL(online):new URL((await kitchen(t)).origin+'/')
 if(online)assert.ok(['https://mianguan17.jidingding.cn/saig/17/','https://js-sfhy.com/saig/17/'].includes(base.href))
 const seen=new Set()
 const visit=async (name,via='入口')=>{
  const url=new URL(name,base)
  assert.ok(url.href.startsWith(base.href),name)
  if(seen.has(url.href))return
  seen.add(url.href)
  const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000)})
  assert.equal(r.status,200,via+' → '+name)
  const kind=name.endsWith('.js')?/javascript/:name.endsWith('.css')?/text\/css/:/text\/html/
  assert.match(r.headers.get('content-type')||'',kind,via+' → '+name)
  const text=await r.text()
  assert.ok(text.length>20&&!text.includes('\uFFFD'),name)
  if(name.endsWith('.css'))return
  const refs=name.endsWith('.js')?
   /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.\/[a-zA-Z0-9._/-]+\.js)['"]/g:
   /(?:src|href)=['"](\.\/[a-zA-Z0-9._/-]+\.(?:js|css))['"]/g
  for(const [,file] of text.matchAll(refs)){
   if(file.startsWith('./wake/'))continue // Pack version and byte-level checks in buddy-stream.test.mjs.
   await visit(new URL(file,url).href.slice(base.href.length),name)
  }
 }
 for(const page of ['','staff','board.js','dash.js','manage.js','prep.js','ledger.js','reviews.js','studio.js','members.js','buddy-input.js','buddy-worker.js','noodle-assistant.js'])await visit(page)
 for(const name of ['staff.js','menu.js','buddy.js','buddy.css','buddy-mic.js','buddy-speaker.js','buddy-stream.js','tuntun.js','shared.js','shift.js']){
  assert.ok(seen.has(new URL(name,base).href),name+' 未接入实际页面')
 }
 for(const old of ['five','five.html']){
  const legacy=await fetch(new URL(old,base),{redirect:'manual',signal:AbortSignal.timeout(15000)})
  assert.ok([302,303,307,308].includes(legacy.status),old)
  assert.equal(new URL(legacy.headers.get('location'),base).href,new URL('staff#kitchen',base).href)
 }
 for(const old of ['five.js','five.css'])assert.equal(seen.has(new URL(old,base).href),false,'正常页面不应加载 '+old)
 t.diagnostic('页面与依赖共 '+seen.size+' 项，旧入口已指向后厨')
})
