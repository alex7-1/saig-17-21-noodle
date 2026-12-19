import test from 'node:test'
import assert from 'node:assert/strict'
import {microphone,supported,audioBody} from '../public/buddy-mic.js'
import {reportEntry} from '../public/tuntun.js'

function phone(t,authorize){
 const context={
  state:'running',sampleRate:16000,destination:{},
  createMediaStreamSource:()=>({connect(){},disconnect(){}}),
  createGain:()=>({gain:{},connect(){},disconnect(){}}),
  createScriptProcessor(){return context.processor={connect(){},disconnect(){}}}
 }
 const track={enabled:true,stopped:false,stop(){track.stopped=true},addEventListener(){}}
 const stream={active:true,getTracks:()=>[track],getAudioTracks:()=>[track]}
 const calls=[],events=[]
 const props={window:{isSecureContext:true,AudioContext:class{}},navigator:{mediaDevices:{
  getUserMedia:opts=>{calls.push(opts);return authorize?authorize(stream,calls.length):Promise.resolve(stream)}
 }}}
 for(const [key,value] of Object.entries(props)){
  const prev=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{value,configurable:true})
  t.after(()=>{if(prev)Object.defineProperty(globalThis,key,prev);else delete globalThis[key]})
 }
 const device=microphone(context,false,e=>events.push(e))
 t.after(()=>device.close())
 const feed=(time,level)=>context.processor.onaudioprocess({inputBuffer:{getChannelData:()=>new Float32Array(16*time).fill(level)}})
 return {device,track,feed,calls,events}
}
test('豚豚｜无唤醒包和专用线程也能单次说话，暂停期间不能生成片段',async t=>{
 const {device,track,feed,calls,events}=phone(t)
 assert.equal(supported(),true);assert.equal(supported(true),false)
 const start=device.start()
 assert.equal(calls.length,1,'点击当下就须请求许可')
 await start
 assert.equal(track.enabled,false)
 device.listen('tap')
 assert.equal(track.enabled,true)
 feed(210,.12)
 device.listen('pause')
 assert.equal(track.enabled,false)
 feed(600,.15);feed(1200,0)
 assert.equal(events.some(e=>e.type==='clip'),false)
 device.listen('tap')
 feed(420,.09);feed(1000,0)
 assert.equal(track.enabled,false)
 const clips=events.filter(e=>e.type==='clip')
 assert.equal(clips.length,1)
 assert.equal(clips[0].wake,false)
 const v=clips[0].data
 assert.ok(audioBody(v).length>17000)
 assert.ok(v.every(n=>n===0))
 device.close()
 assert.ok(track.stopped)
})
test('豚豚｜连续聊只在明确恢复时收下一句，回复期间关闭采音，结束释放话筒',async t=>{
 const {device,track,feed,calls,events}=phone(t)
 await device.start()
 device.listen('chat');feed(600,.1);feed(800,0)
 assert.equal(events.filter(e=>e.type==='clip').length,1)
 assert.equal(track.enabled,false)
 feed(600,.1);feed(800,0)
 assert.equal(events.filter(e=>e.type==='clip').length,1)
 device.listen('chat');feed(600,.1);feed(800,0)
 assert.equal(events.filter(e=>e.type==='clip').length,2)
 assert.equal(calls.length,1)
 device.listen('chat');feed(60100,0)
 assert.equal(events.at(-1).type,'empty')
 assert.equal(track.enabled,false)
 device.close();assert.equal(track.stopped,true)
})
test('豚豚｜退出或取消后到达的麦克风许可不会重新开麦',async t=>{
 let grant
 const {device,track,events}=phone(t,stream=>new Promise(resolve=>{grant=()=>resolve(stream)}))
 const start=device.start()
 device.close()
 await start
 grant()
 await Promise.resolve()
 assert.equal(track.stopped,true)
 assert.equal(events.length,0)
})
test('豚豚｜拒绝录音不给第二次弹窗，浏览器不接受约束时只试普通音频',async t=>{
 const {device,calls}=phone(t,()=>Promise.reject(Object.assign(Error(),{name:'NotAllowedError'})))
 await assert.rejects(device.start(),/系统设置/)
 assert.equal(calls.length,1)
})
test('豚豚｜旧版手机可降为系统默认单麦，不访问摄像头',async t=>{
 const {device,calls,track}=phone(t,(s,n)=>n===1?Promise.reject(Object.assign(Error(),{name:'OverconstrainedError'})):Promise.resolve(s))
 await device.start()
 assert.equal(calls.length,2)
 assert.equal(calls[0].video,false)
 assert.deepEqual(calls[1],{audio:true,video:false})
 assert.equal(track.enabled,false)
})
test('问题反馈｜仅店主用原来独立登录，登录后各题对应反馈编号',t=>{
 const oldDoc=Object.getOwnPropertyDescriptor(globalThis,'document'),oldObs=Object.getOwnPropertyDescriptor(globalThis,'MutationObserver')
 const restore=(k,d)=>{if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k]}
 t.after(()=>{restore('document',oldDoc);restore('MutationObserver',oldObs)})
 const items=[]
 let linked=true,signed=false
 globalThis.document={
  body:{classList:{add(){},remove(){}}},
  querySelector:key=>key==='private-report'?signed:linked,
  createElement:()=>({isConnected:true,addEventListener(){}})
 }
 globalThis.MutationObserver=class{observe(){}}
 const bar={querySelector:()=>({after:item=>items.push(item)})}
 for(const role of ['guest','cashier','kitchen','marketing','prep'])reportEntry(bar,role,'home')
 linked=false;reportEntry(bar,'owner','kitchen')
 assert.equal(items.length,0)
 linked=true;reportEntry(bar,'owner','kitchen')
 assert.ok(items[0].href.endsWith('/_owner/login'))
 signed=true
 reportEntry(bar,'owner','prep')
 assert.ok(items.at(-1).href.endsWith('/_owner/?n=18'))
 for(const [i,page] of ['kitchen','ledger','reviews','studio','members'].entries()){
  reportEntry(bar,'owner',page)
  assert.ok(items.at(-1).href.endsWith('/_owner/?n='+(i+17)))
  assert.equal(items.at(-1).referrerPolicy,'no-referrer')
 }
})
