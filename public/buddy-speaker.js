import {url} from './shared.js'

// Use the same on-premise speech engine as the menu. No third-party speech service.
export function speaker(room){
 const base=url('api/buddy/'+room+'/')
 let ctx,now
 const unlock=()=>{
  const Ctx=window.AudioContext||window.webkitAudioContext
  try{
   if(Ctx&&(!ctx||ctx.state==='closed'))ctx=new Ctx()
   if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{})
   if(ctx){
    const src=ctx.createBufferSource()
    src.buffer=ctx.createBuffer(1,1,ctx.sampleRate)
    src.connect(ctx.destination);src.start()
   }
  }catch{}
  return ctx
 }
 const stop=()=>{now?.();now=null}
 const close=()=>{stop();ctx?.close().catch(()=>{});ctx=null}
 const request=async (path,body,signal,ms=20000)=>{
  const cancel=new AbortController()
  const abort=()=>cancel.abort()
  const timeout=setTimeout(abort,ms)
  if(signal?.aborted)abort()
  signal?.addEventListener('abort',abort,{once:true})
  try{
   const r=await fetch(base+path,{method:body?'POST':'GET',cache:'no-store',credentials:'same-origin',signal:cancel.signal,
    headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined})
   if(r.status===401&&room==='kitchen')window.dispatchEvent(new CustomEvent('session-ended'))
   if(r.ok&&path==='read')return await r.arrayBuffer()
   const result=await r.json().catch(()=>null)
   if(!r.ok||!result)throw Object.assign(Error(result?.error||'暂时没连上门店'),{status:r.status})
   return result
  }catch(e){
   if(e.status)throw e
   throw Error(cancel.signal.aborted?'等待超时，请再试一次':'请检查网络后再试')
  }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort)}
 }
 const speak=async (card,signal)=>{
  if(!ctx||!card?.spoken||!card?.id||signal.aborted)return false
  const context=ctx,bytes=await request('read',{id:card.id},signal,18000)
  if(context!==ctx||signal.aborted)return false
  const sound=await context.decodeAudioData(bytes)
  if(context!==ctx||context.state!=='running'||signal.aborted)return false
  return new Promise(resolve=>{
   const player=context.createBufferSource()
   player.buffer=sound;player.playbackRate.value=1.07;player.connect(context.destination)
   const finish=ok=>{
    clearTimeout(timer);now=null;signal.removeEventListener('abort',halt)
    player.onended=null
    try{player.stop();player.disconnect()}catch{}
    resolve(ok)
   }
   const halt=()=>finish(false)
   const timer=setTimeout(halt,1000*sound.duration+1300)
   player.onended=()=>finish(true);now=halt
   signal.addEventListener('abort',halt,{once:true})
   try{player.start()}catch{halt()}
  })
 }
 return {unlock,stop,close,request,speak}
}
