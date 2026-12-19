import {makeStream,wakeWords} from './buddy-stream.js'
let stream
const publish=msg=>postMessage(msg,msg.data?[msg.data.buffer]:[])
async function start(local){
 let detector
 if(local){
  const api=await import('./wake/v1/core.js')
  const files=['tokens.txt','encoder.onnx','decoder.onnx','joiner.onnx']
  const load=async path=>{
   const url=new URL('./wake/v1/'+path,import.meta.url)
   const attempt=cache=>fetch(url,{credentials:'omit',redirect:'error',cache})
   let r
   try{r=await attempt('default')}catch{}
   if(!r||r.status>=500)r=await attempt('reload')
   if(!r.ok)throw Error('resource')
   return new Uint8Array(await r.arrayBuffer())
  }
  let done=0
  const [wasm,...buf]=await Promise.all([api.initKWSModule(),...files.map(load)].map(p=>p.then(data=>{
   publish({type:'progress',done:++done,total:files.length+1})
   return data
  })))
  const model={}
  files.forEach((f,i)=>{
   const p='/'+f
   wasm.FS.writeFile(p,buf[i])
   model[f.split('.')[0]]=p
   buf[i].fill(0)
  })
  detector=api.createKeywordSpotter(wasm,{model,keywords:wakeWords(),maxActivePaths:8})
 }
 stream=makeStream(detector,publish)
 publish({type:'ready',wake:!!detector})
}
self.onmessage=({data})=>{
 try{
  if(data.kind==='init')return start(data.wake).catch(()=>publish({type:'unavailable'}))
  if(data.kind==='reset')stream?.reset(data.mode,data.id)
  if(data.kind==='frame'){
   stream?.push(data.audio,data.hz,data.id)
   data.audio.fill(0)
   publish({type:'consumed'})
  }
 }catch{publish({type:'unavailable'})}
}
