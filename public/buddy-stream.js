// Continuous listening stops here, on the user's own device. Only a wake or a deliberate
// tap can start a short utterance. Explicit continuous-chat consent also permits
// speech-gated turns, with a one-minute silence limit. Idle audio is never sent.
const RATE=16000,FRAME=320,PRE=63,QUIET=35,LIMIT=570
export const wakeWords=()=>[
 {label:'call',score:1.68,threshold:.085,matches:['t ún t ún','t ún t ūn','h ūn t ūn','h ūn t ún','h ún t ūn'].map(t=>({tokens:t.split(' ')}))},
 // Counterexamples include 馄饨, 慢吞吞 and 彤彤. The transcript is checked again after a hit.
 {label:'other',score:1.73,threshold:.085,matches:['t ūn t ūn','t óng t óng','h ún t ún','d uō t ún','m àn t ūn','h ūn t ūn t ǔ'].map(t=>({tokens:t.split(' ')}))}
]
export function makeStream(detector,emit){
 let mode='pause',generation=0,history=[],clip=[],idle=0,quiet=0,voice=0,loud=0
 let carry=0,filled=0,ratio=0,part=new Float32Array(FRAME),offset=0
 let floor=.003,noise=[],age=0
 function reset(next,id){
  mode=next;generation=id;idle=quiet=voice=loud=0
  for(const a of history)a.fill(0)
  for(const a of clip)a.fill(0)
  history=[];clip=[];part.fill(0);offset=filled=carry=age=0
  detector?.reset()
 }
 function sent(type,fields={}){emit({type,id:generation,...fields})}
 function finish(){
  const data=new Int16Array(clip.length*FRAME)
  let i=0
  for(const a of clip)for(const y of a)data[i++]=Math.round(32767*Math.max(-1,Math.min(1,y)))
  const wake=mode==='query'
  reset('pause',generation)
  sent('clip',{data,wake})
 }
 function frame(a){
  if(mode==='pause')return
  const n=a.reduce((s,x)=>s+x*x,0),energy=Math.sqrt(n/FRAME)
  const speech=energy>Math.max(.004,Math.min(.065,floor*2.7))
  if(mode==='wake'){
   noise.push(energy);if(noise.length>95)noise.shift()
   if(noise.length>24&&age%10===0)floor=[...noise].sort((a,b)=>a-b)[Math.floor(noise.length*.18)]
   history.push(a);if(history.length>PRE)history.shift().fill(0)
   quiet=speech?0:quiet+1
   const hits=detector.processAudio(a,RATE)
   if(hits.some(h=>h.label==='call')){
    mode='query';clip=history;history=[];quiet=Math.min(quiet,15);voice=0
    sent('wake')
   }else if(++age>=6000){
    // After two minutes renew the decoder. Re-feed its short look-behind to avoid a lost keyword.
    detector.reset();age=0
    for(const f of history.slice(-42))detector.processAudio(f,RATE)
   }
   return
  }
  if(mode==='tap'||mode==='chat'){
   history.push(a);if(history.length>17)history.shift().fill(0)
   loud=speech?loud+1:Math.max(0,loud-1)
   if(loud>=3){mode='follow';clip=history;history=[];quiet=0;voice=loud;sent('voice')}
   else if(++idle>=(mode==='chat'?3000:500)){reset('pause',generation);sent('empty')}
   return
  }
  clip.push(a)
  if(speech){voice++;quiet=0}else quiet++
  if(clip.length>=LIMIT||quiet>=QUIET){
   if(mode==='query'&&voice<4&&clip.length<PRE+55){
    reset('pause',generation);sent('name')
   }else if(clip.length>=14&&voice>=3)finish()
   else{reset('pause',generation);sent('empty')}
  }
 }
 function push(data,hz,id){
  if(generation!==id||mode==='pause'||!Number.isFinite(hz)||hz<8000||hz>192000)return
  ratio=hz/RATE
  for(const x of data){
   let weight=1
   while(weight>1e-8){
    const used=Math.min(weight,ratio-filled)
    carry+=x*used;filled+=used;weight-=used
    if(filled>=ratio-1e-8){
     part[offset++]=Math.min(1,Math.max(-1,carry/ratio));filled=carry=0
     if(offset===FRAME){
      const a=part;part=new Float32Array(FRAME);offset=0
      frame(a)
      if(mode==='pause')return
     }
    }
   }
  }
 }
 return {reset,push}
}
