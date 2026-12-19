import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {makeStream,wakeWords} from '../public/buddy-stream.js'
import {addressed,normalizeWake} from '../server/buddy.js'
import {wakeFolder,assets} from '../server/wake.js'
import {voicePath} from '../server/ledger-voice.js'
import {kitchen} from './shift.harness.mjs'
function driver(at=0){
 let calls=0
 const events=[]
 const detector={reset(){calls=0},processAudio(){return ++calls===at?[{label:'call'}]:[]}}
 const d=makeStream(detector,event=>events.push(event))
 const feed=(n,signal,hz=48000,serial=1)=>d.push(new Float32Array(Math.round(n*hz/1000)).fill(signal),hz,serial)
 return {events,d,feed}
}
test('本机唤醒｜普通聊天、停用、过期的语音帧都不产生识别请求',()=>{
 const {d,feed,events}=driver()
 d.reset('wake',1)
 for(let i=0;i<8;i++){feed(850,.15);feed(560,0)}
 assert.deepEqual(events,[])
 d.reset('tap',2)
 feed(2200,.15);feed(1600,0)
 d.reset('pause',3)
 feed(3000,.15,16000,3);feed(1200,0,16000,3)
 assert.deepEqual(events,[])
 assert.deepEqual(wakeWords().map(x=>x.label),['call','other'])
})
test('本机唤醒｜相近读音属于排除项，连续说话也不会发起语音识别',()=>{
 const avoid=wakeWords().find(k=>k.label==='other')
 const tokens=avoid.matches.map(m=>m.tokens.join(' '))
 for(const name of ['t ūn t ūn','t óng t óng','h ún t ún','m àn t ūn'])assert.ok(tokens.includes(name))
 const calls=wakeWords().find(k=>k.label==='call').matches.map(m=>m.tokens.join(' '))
 assert.ok(calls.includes('t ún t ún'))
 assert.ok(calls.every(t=>!t.includes('sh ')))
 for(const name of ['豚豚','嘿！豚豚','吞吞','你好，屯屯','屯囤']){
  assert.equal(addressed(name+'，还有多少单？'),true)
  assert.equal(normalizeWake(name+'，还有多少单？'),'还有多少单')
 }
 for(const s of ['馄饨多少钱','慢吞吞','吞吞吐吐','还有多少单','你知道豚豚吗'])assert.equal(addressed(s),false)
 const events=[]
 const input=makeStream({reset(){},processAudio:()=>[{label:avoid.label}]},e=>events.push(e))
 input.reset('wake',1)
 input.push(new Float32Array(2*16000).fill(.18),16000,1)
 input.push(new Float32Array(16000),16000,1)
 assert.deepEqual(events,[])
})
test('本机唤醒｜连说、分句、无回应超时、按键短问及最长录音均有终点',()=>{
 for(const rate of [44100,48000,16000]){
  const {d,feed,events}=driver(49)
  d.reset('wake',1)
  feed(600,.08,rate);feed(1600,0,rate)
  assert.deepEqual(events.map(x=>x.type),['wake','name'])
  d.reset('tap',1);feed(11000,0,rate)
  assert.equal(events.at(-1).type,'empty')
  d.reset('tap',1);feed(100,.01,rate);feed(1450,.1,rate);feed(950,0,rate)
  const clip=events.at(-1)
  assert.equal(clip.type,'clip');assert.equal(clip.wake,false)
  assert.ok(clip.data.length>27000&&clip.data.length<44000)
  d.reset('wake',1);feed(2600,.17,rate);feed(1200,0,rate)
  assert.equal(events.at(-1).type,'clip')
  assert.equal(events.at(-1).wake,true)
  d.reset('tap',1);feed(20000,.2,rate)
  assert.equal(events.at(-1).type,'clip')
  assert.ok(events.at(-1).data.length<=12*16000)
 }
})
test('连续聊｜无需唤醒包，闲置一分钟结束，每句有上限，暂停不采音',()=>{
 const events=[]
 const d=makeStream(null,e=>events.push(e))
 const feed=(ms,volume=0)=>d.push(new Float32Array(ms*16).fill(volume),16000,1)
 d.reset('chat',1)
 feed(59000)
 assert.deepEqual(events,[])
 feed(1020)
 assert.deepEqual(events.map(e=>e.type),['empty'])
 for(let i=0;i<2;i++){
  d.reset('chat',1);feed(600,.09);feed(800)
  assert.equal(events.at(-1).type,'clip')
  assert.equal(events.at(-1).wake,false)
 }
 assert.equal(events.filter(e=>e.type==='clip').length,2)
 d.reset('chat',1);feed(20000,.1)
 assert.ok(events.at(-1).data.length<=12*16000)
 const n=events.length
 d.reset('pause',1);feed(2000,.12);feed(1000)
 assert.equal(events.length,n)
})
test('本机唤醒｜仅专用线程加载语音包，资源类型、压缩传输和内容指纹一致',async t=>{
 const s=await kitchen(t)
 const state=await s.request('guest','buddy/guest/state')
 assert.equal(state.wake,!!wakeFolder());assert.equal(state.voice,!!voicePath())
 const worker=await fetch(s.origin+'/buddy-worker.js')
 assert.match(worker.headers.get('content-security-policy'),/wasm-unsafe-eval/)
 const menu=await fetch(s.origin+'/')
 assert.doesNotMatch(menu.headers.get('content-security-policy'),/unsafe-eval/)
 assert.match(await menu.text(),/buddy\.css/)
 if(state.wake){
  for(const [name,n,hash] of assets){
   const f=await fetch(s.origin+'/wake/v1/'+name)
   assert.equal(f.status,200)
   if(name.endsWith('.wasm'))assert.match(f.headers.get('content-type'),/application\/wasm/)
   if(name.endsWith('.js'))assert.match(f.headers.get('content-type'),/javascript/)
   const buf=Buffer.from(await f.arrayBuffer())
   assert.equal(buf.length,n)
   assert.equal(createHash('sha256').update(buf).digest('hex'),hash)
   assert.ok(readFileSync(join(wakeFolder(),name)).equals(buf))
  }
 }
})
test('本机语音｜门店朗读与语音识别实跑，顾客听不到私有录音',async t=>{
 const s=await kitchen(t)
 const state=await s.admin('buddy/kitchen/state')
 if(!state.spoken||!state.voice){
  assert.equal(state.spoken&&state.voice,false)
  return
 }
 const res=await s.request('guest','buddy/guest/ask',{question:'讲个笑话'})
 const clip=await fetch(s.origin+'/api/buddy/guest/read',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:res.id})})
 assert.equal(clip.status,200)
 assert.match(clip.headers.get('cache-control'),/no-store/)
 assert.match(clip.headers.get('content-type'),/audio\/wav/)
 assert.ok((await clip.arrayBuffer()).byteLength>12000)
 await s.count(2,84);await s.ten()
 const bytes=await s.ctx.buddyAudio('还有多少单呢？')
 const rate=bytes.readUInt32LE(24)
 const pcm=Buffer.alloc(Math.floor((bytes.length-44)/2*16000/rate)*2)
 for(let i=0;i<pcm.length/2;i++)pcm.writeInt16LE(bytes.readInt16LE(44+2*Math.floor(i*rate/16000)),i*2)
 const reply=await s.admin('buddy/kitchen/hear',{audio:pcm.toString('base64')})
 assert.match(reply.text,/10单没出餐，3单可做，7单等料/)
 const missed=await s.request('guest','buddy/guest/hear',{audio:pcm.toString('base64'),woken:true})
 assert.equal(missed.label,'没听清')
 assert.equal(missed.id,undefined)
 assert.equal(missed.turn,undefined)
 await s.request('guest','buddy/guest/read',{id:reply.id},404)
})
