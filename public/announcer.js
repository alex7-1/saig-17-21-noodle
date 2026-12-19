import {url,modal,toast,icon} from './shared.js'
const pref='jc17.call'
const read=(k,def)=>{try{return localStorage.getItem(pref+k)??def}catch{return def}}
const save=(k,v)=>{try{localStorage.setItem(pref+k,v)}catch{}}
const bell=()=>{try{return localStorage.getItem('jc17.bell')}catch{return null}}
let mode=read('mode',bell()==='off'?'off':'voice')
let volume=Math.max(10,Math.min(100,Number(read('volume','100'))||100))
let brief=read('brief','0')==='1'
let serverVoice=false,player,run=false,playing=null,serial=0,live=new Set(),pending=[],blocked=false
const preview={id:'sample',kind:'dine',seat:'03'}
export const place=o=>o.kind==='pack'?'打包 '+o.number:o.seat+' 桌'
// 手机上“手指按下”不算用户操作，浏览器不让开声音。每次抬起、点击或按键都再试，直到声音真正打开。
export function unlockSound(){
 if(mode==='off')return
 try{
  const AudioPlayer=window.AudioContext||window.webkitAudioContext
  if(!AudioPlayer)return
  if(!player){
   player=new AudioPlayer()
   player.onstatechange=()=>{if(player.state==='running')blocked=false;refresh()}
  }
  if(player.state==='running')return
  player.resume().then(refresh,()=>{})
  try{const s=player.createBufferSource();s.buffer=player.createBuffer(1,1,22050);s.connect(player.destination);s.start(0)}catch{}
 }catch{}
}
export function listenForTap(doc=document){
 for(const type of ['pointerup','touchend','click','keydown'])doc.addEventListener(type,unlockSound,{capture:true,passive:true})
 doc.addEventListener('visibilitychange',()=>{if(!doc.hidden&&player&&mode!=='off'&&player.state!=='running')player.resume().then(refresh,()=>{})})
}
function refresh(){
 const btn=document.querySelector('#call-settings')
 if(!btn)return
 const asleep=player?.state!=='running'
 btn.classList.toggle('needs-tap',mode==='off'||asleep||blocked)
 btn.title='设置新单提醒'
 btn.innerHTML=icon(mode==='off'?'volume-x':'volume-2',17)+(mode==='off'?'新单静音':asleep?'开启声音':blocked?'新单提醒':mode==='bell'?'新单铃声':'新单播报')
}
export function attachSound(el){
 const button=el.querySelector('#call-settings')
 if(button)button.onclick=settings
 refresh()
}
function gain(target,v=volume){
 const g=player.createGain()
 g.gain.value=v/100;target.connect(g);g.connect(player.destination)
 return g
}
export function ring(){
 if(mode==='off')return false
 if(player?.state!=='running'){blocked=true;refresh();return false}
 for(const [i,hz] of [784,988,1175].entries()){
  const osc=player.createOscillator(),t=player.currentTime+i*.185
  osc.frequency.value=hz
  const g=gain(osc)
  g.gain.setValueAtTime(.0001,t)
  g.gain.exponentialRampToValueAtTime(.33*volume/100,t+.012)
  g.gain.exponentialRampToValueAtTime(.0001,t+.36)
  osc.start(t);osc.stop(t+.38)
 }
 blocked=false;refresh()
 return true
}
function stop(){
 ++serial;pending=[];playing?.();playing=null
}
function say(o){
 const digits=t=>String(t).replace(/\d/g,k=>'零一二三四五六七八九'[+k])
 const subject=o.kind==='pack'?'打包，取餐号'+digits(o.number):digits(o.seat)+'号桌'
 if(o.wait)return subject+'，等补料，请核对。'
 return brief?subject+'，请制作。':'请注意，您有新订单。'+subject+(o.kind==='pack'?'，':'已下单，')+'请尽快制作。'
}
const active=(o,n)=>n===serial&&(o===preview||live.has(o.id))
function fallback(o,n){
 if(!active(o,n)||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return Promise.resolve(false)
 return new Promise(resolve=>{
  const msg=new SpeechSynthesisUtterance(say(o))
  msg.lang='zh-CN';msg.volume=volume/100;msg.rate=1
  const done=ok=>{clearTimeout(timer);playing=null;resolve(ok)}
  const timer=setTimeout(()=>{if(active(o,n))speechSynthesis.cancel();done(false)},9500)
  msg.onend=()=>done(true);msg.onerror=()=>done(false)
  playing=()=>{speechSynthesis.cancel();done(false)}
  try{speechSynthesis.speak(msg)}catch{done(false)}
 })
}
async function announce(o,n){
 if(serverVoice&&player?.state==='running'){
  try{
   const res=await fetch(url('api/order-call/'+o.id+'?brief='+(brief?'1':'0')),{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(4900)})
   if(res.status===404&&o!==preview)return true
   if(res.ok){
    const audio=await player.decodeAudioData(await res.arrayBuffer())
    if(!active(o,n))return true
    if(player.state==='running')return await new Promise(resolve=>{
     const src=player.createBufferSource()
     src.buffer=audio;gain(src)
     const end=()=>{clearTimeout(timer);playing=null;resolve(true)}
     const timer=setTimeout(end,Math.max(8000,1000*audio.duration+1200))
     src.onended=end;playing=()=>{try{src.stop()}catch{}end()};src.start()
    })
   }
  }catch{}
 }
 return fallback(o,n)
}
async function drain(){
 if(run)return
 run=true
 window.dispatchEvent(new CustomEvent('kitchen-sound',{detail:true}))
 try{
  while(pending.length){
   const o=pending.shift(),n=serial
   if(!active(o,n)||mode==='off')continue
   const rang=ring()
   if(mode==='bell'){
    if(!rang)toast('点一下开启声音')
    await new Promise(r=>setTimeout(r,810));continue
   }
   await new Promise(r=>setTimeout(r,470))
   if(!active(o,n))continue
   const read=await announce(o,n).catch(()=>false)
   if(!active(o,n))continue
   blocked=!read;refresh()
   if(!read)toast(rang?'语音不可用，已响铃':'请点开启声音再试听')
  }
 }finally{run=false;window.dispatchEvent(new CustomEvent('kitchen-sound',{detail:false}))}
}
export const isCalling=()=>run
export function observe(incoming,added,ready){
 serverVoice=!!ready
 live=new Set(incoming.map(x=>x.id))
 pending=pending.filter(o=>o===preview||live.has(o.id)).map(o=>incoming.find(v=>v.id===o.id)||o)
 if(mode==='off'||!added.length)return
 for(const o of added.slice().reverse())if(!pending.some(p=>p.id===o.id))pending.push(o)
 drain()
}
export function quiet(){stop();live.clear()}
export function settings(){
 unlockSound()
 const d=modal('新单提醒','<div class="stack"><div id="call-modes" class="seg">'+[['voice','语音播报'],['bell','只响铃'],['off','静音']].map(([key,title])=>'<button data-call="'+key+'">'+title+'</button>').join('')+'</div><label class="field" id="call-words">播报内容<select id="call-phrase"><option value="0">请注意，您有新订单。03 号桌已下单，请尽快制作</option><option value="1">03 号桌，请制作</option></select></label><div class="stack" id="call-gain"><div class="between"><b>提醒音量</b><output id="call-vol"></output></div><input aria-label="提醒音量" id="call-range" type="range" min="10" max="100" step="5"><button class="btn alt" id="call-play">'+icon('volume-2',18)+'试听</button></div><p class="note">本机生效。请保持页面打开，确保设备有声。</p><button class="btn" id="call-ok">完成</button></div>')
 d.el.dataset.bbPause='orders'
 const $=s=>d.el.querySelector(s)
 function draw(){
  d.el.querySelectorAll('[data-call]').forEach(b=>{b.classList.toggle('selected',mode===b.dataset.call);b.setAttribute('aria-pressed',String(mode===b.dataset.call))})
  $('#call-words').hidden=mode!=='voice';$('#call-gain').hidden=mode==='off'
  $('#call-range').value=volume;$('#call-vol').textContent=volume+'%'
  $('#call-phrase').value=brief?'1':'0';refresh()
 }
 d.el.querySelectorAll('[data-call]').forEach(b=>b.onclick=()=>{
  stop();mode=b.dataset.call;save('mode',mode);blocked=false
  if(mode!=='off')unlockSound()
  draw()
 })
 $('#call-phrase').onchange=e=>{brief=e.target.value==='1';save('brief',e.target.value)}
 $('#call-range').oninput=e=>{volume=+e.target.value;save('volume',String(volume));$('#call-vol').textContent=volume+'%'}
 $('#call-play').onclick=()=>{unlockSound();if(!pending.includes(preview))pending.push(preview);drain()}
 $('#call-ok').onclick=()=>d.close()
 draw()
}
