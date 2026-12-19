import {url} from './shared.js'
import {makeStream} from './buddy-stream.js'
export function supported(wake=false){
 return !!(window.isSecureContext&&navigator.mediaDevices?.getUserMedia&&(window.AudioContext||window.webkitAudioContext)&&(!wake||window.Worker&&window.WebAssembly))
}
export function audioBody(data){
 const pcm=new Uint8Array(data.buffer)
 let b=''
 for(let i=0;i<pcm.length;i+=8192)b+=String.fromCharCode(...pcm.subarray(i,i+8192))
 pcm.fill(0)
 return btoa(b)
}
export function microphone(context,wake,onEvent){
 let stream,source,input,zero,worker,paused=true,seq=0,ended=false,backlog=0
 let stall,permission,limit,contextTimer,lastFrame=0,ready=false,stopWaiting
 const stopped=new Promise(resolve=>{stopWaiting=resolve})
 const packError='唤醒包没加载好。可点“点一下说”，或换网络再开麦。'
 // Single utterances need only the small local speech/silence gate. No worker or wake model.
 const single=wake?null:makeStream(null,receive)
 const finish=()=>{
  if(ended)return
  ended=true;seq++;paused=true;stopWaiting()
  clearTimeout(stall);clearTimeout(permission);clearTimeout(contextTimer);clearInterval(limit)
  for(const t of stream?.getTracks()||[])t.stop()
  worker?.terminate();single?.reset('pause',seq)
  if(input?.port)input.port.onmessage=null
  else if(input)input.onaudioprocess=null
  try{source?.disconnect();input?.disconnect();zero?.disconnect()}catch{}
 }
 const failure=()=>{if(!ended){finish();onEvent({type:'lost'})}}
 const listen=mode=>{
  if(ended)return
  paused=mode==='pause'
  seq++
  for(const t of stream?.getAudioTracks()||[])t.enabled=!paused
  worker?.postMessage({kind:'reset',mode,id:seq})
  single?.reset(mode,seq)
  clearInterval(limit);lastFrame=performance.now()
  if(!paused)limit=setInterval(()=>{if(performance.now()-lastFrame>7500||context.state==='closed')failure()},2000)
 }
 function receive(data){
  if(ended||data.id!==seq||paused){data.data?.fill(0);return}
  if(['clip','name','empty'].includes(data.type))listen('pause')
  onEvent(data)
 }
 function audio(a){
  if(ended||paused){a.fill(0);return}
  lastFrame=performance.now()
  if(single){single.push(a,context.sampleRate,seq);a.fill(0);return}
  if(backlog>=70){a.fill(0);return failure()}
  backlog++
  worker.postMessage({kind:'frame',id:seq,audio:a,hz:context.sampleRate},[a.buffer])
 }
 function loadWake(){
  return new Promise((resolve,reject)=>{
   const failed=()=>{if(!ended){if(!ready)reject(Error(packError));else failure()}}
   try{worker=new Worker(url('buddy-worker.js'),{type:'module',name:'豚豚唤醒'})}catch{return failed()}
   worker.onerror=e=>{e.preventDefault();failed()}
   stall=setTimeout(failed,45000)
   worker.onmessage=({data})=>{
    if(ended)return
    if(data.type==='consumed'){backlog=Math.max(0,backlog-1);return}
    if(data.type==='progress'){onEvent(data);return}
    if(data.type==='ready'&&data.wake){clearTimeout(stall);ready=true;resolve();return}
    if(data.type==='unavailable'||data.type==='ready')return failed()
    receive(data)
   }
   worker.postMessage({kind:'init',wake:true})
  })
 }
 async function acquire(){
  const media=navigator.mediaDevices
  try{
   // Invoke getUserMedia on the original user gesture, before any network wait.
   try{stream=await media.getUserMedia({video:false,audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}})}
   catch(e){
    if(ended||!['OverconstrainedError','TypeError','ConstraintNotSatisfiedError'].includes(e?.name))throw e
    stream=await media.getUserMedia({audio:true,video:false})
   }
  }catch(e){
   if(['NotAllowedError','PermissionDeniedError','SecurityError'].includes(e?.name))throw Error('请在系统设置允许微信或浏览器使用麦克风，再点开麦。')
   if(['NotReadableError','TrackStartError','AbortError'].includes(e?.name))throw Error('话筒被占用，请结束通话或录音再试。')
   throw Error('没找到可用的话筒。微信内可点右上角“…”用浏览器打开。')
  }
  clearTimeout(permission)
  if(ended){for(const t of stream.getTracks())t.stop();return}
  const tracks=stream.getAudioTracks()
  if(!stream.active||!tracks.length)throw Error('没有可用的话筒，请检查麦克风权限。')
  for(const t of tracks){t.enabled=false;t.addEventListener('ended',failure,{once:true})}
  onEvent({type:'granted'})
 }
 async function setup(){
  const expired=new Promise((_,reject)=>{permission=setTimeout(()=>reject(Error('等待麦克风授权超时，请点开麦再试。')),30000)})
  await Promise.all([Promise.race([acquire(),expired]),wake?loadWake():null])
  if(ended)return
  const soundTimeout=new Promise((_,reject)=>{contextTimer=setTimeout(()=>reject(Error('话筒启动超时，请用系统浏览器打开。')),7500)})
  if(context.state!=='running')await Promise.race([context.resume().catch(()=>{}),soundTimeout])
  if(ended)return
  if(context.state!=='running')throw Error('声音被暂停，请重新开麦。')
  source=context.createMediaStreamSource(stream)
  zero=context.createGain();zero.gain.value=0;zero.connect(context.destination)
  if(context.audioWorklet&&window.AudioWorkletNode){
   try{
    await Promise.race([context.audioWorklet.addModule(url('buddy-input.js')),soundTimeout])
    if(ended)return
    input=new AudioWorkletNode(context,'stove-input',{numberOfInputs:1,numberOfOutputs:1,channelCount:1})
    input.port.onmessage=e=>audio(e.data)
   }catch{}
  }
  clearTimeout(contextTimer)
  if(ended)return
  if(!input){
   if(!context.createScriptProcessor)throw Error('当前页面无法录音，请用系统浏览器打开。')
   input=context.createScriptProcessor(2048,1,1)
   input.onaudioprocess=e=>{if(!paused)audio(new Float32Array(e.inputBuffer.getChannelData(0)))}
  }
  source.connect(input);input.connect(zero)
 }
 async function start(){
  try{await Promise.race([setup(),stopped])}catch(e){finish();throw e}
 }
 return {start,listen,close:finish}
}
