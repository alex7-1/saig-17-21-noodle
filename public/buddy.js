import {icon,esc,modal,toast,makeKey} from './shared.js'
import {microphone,supported,audioBody} from './buddy-mic.js'
import {speaker} from './buddy-speaker.js'
import {face,bindCompanion} from './tuntun.js'

const level='<span class="bb-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>'
const endMsg='已关麦'
const cool=10*60*1000
const now=()=>Date.now()
// 顾客两处问答共用本页的核料提示。不保存问题或过敏原。
export const guestCare={check:false}
const pref=k=>{try{return localStorage.getItem('j17-buddy-'+k)!=='off'}catch{return true}}
const setPref=(k,v)=>{try{localStorage.setItem('j17-buddy-'+k,v?'on':'off')}catch{}}
export function attachBuddy({host,after,chef=false,owner=false,prep=false,onStock,signal,action,bag=()=>[],interrupt=()=>{},calling=()=>false}){
 const receiving=chef&&(owner||prep)
 let clarification
 const sound=speaker(chef?'kitchen':'guest')
 const options=chef?[['还有多少单','后厨还有多少单'],['能做几碗','这批面能做几碗'],['缺什么料','库存还剩多少'],['先做哪单','先做哪一单'],['打打气','师傅有点累，打打气']]:
  [['招牌多少钱','招牌面多少钱'],['现在吃啥','推荐一碗不用等的面'],['讲个笑话','给我讲个笑话']]
 const trigger=document.createElement('div')
 trigger.className='bb-bar'
 trigger.innerHTML='<button class="bb-name" aria-controls="bb-panel" aria-expanded="false" aria-label="豚豚">'+face+'<b>豚豚</b><span class="bb-short">'+(chef?'问单量、查原料':'会点菜，也会讲笑话')+'</span>'+icon('chevron-down',16)+'</button><button type="button" class="bb-mic"></button>'
 host.prepend(trigger)
 const panel=document.createElement('section')
 panel.id='bb-panel';panel.className='bb-panel';panel.hidden=true;panel.setAttribute('aria-label','豚豚问答')
 after.after(panel)
 panel.innerHTML='<div class="bb-feedback"><div class="bb-copy"><div class="bb-source"></div><p class="bb-said" role="status" aria-live="polite"></p><small class="bb-note" hidden></small></div><div class="bb-next"><button class="bb-do" hidden></button><button class="bb-replay" hidden>'+icon('volume-2',17)+'再听</button></div></div>'+
  '<div class="bb-picks">'+options.map(([txt,q])=>'<button data-bb-q="'+esc(q)+'">'+txt+'</button>').join('')+'</div>'+
  (chef?'':'<small class="bb-privacy">Astra 会收到你的原话和本轮对话，请勿填写个人信息。</small>')+
  '<form class="bb-form"><input type="text" name="question" autocomplete="off" maxlength="'+(chef?150:960)+'" aria-label="问豚豚" placeholder="'+(chef?'比如，鱼籽酱还剩多少？':'想吃什么，跟我说说')+'"><button class="bb-submit" type="submit">问问</button></form>'+
  '<div class="bb-tools"><button class="bb-talk">'+icon('mic',15)+'点一下说</button><button class="bb-output"></button>'+(chef?'<button class="bb-boost"></button>':'<button class="bb-clear" hidden>清空对话</button>')+'<button class="bb-wardrobe" hidden>我的豚豚</button><button class="bb-fold">收起 '+icon('chevron-up',14)+'</button></div>'
 const dock=document.createElement('div')
 dock.className='bb-dock';dock.hidden=true
 dock.innerHTML='<button class="bb-jump">'+level+'<span>豚豚</span></button><button class="bb-off">关麦</button>'
 document.body.append(dock)
 const $=s=>panel.querySelector(s)
 const record=document.createElement('button')
 record.className='bb-file';record.type='button';record.textContent='录音提问';record.hidden=true
 $('.bb-next').append(record)
 const name=trigger.querySelector('.bb-name'),micButton=trigger.querySelector('.bb-mic')
 const status=trigger.querySelector('.bb-short'),field=$('.bb-form input')
 if(receiving){
  field.placeholder='比如，到了 500 斤猪肉'
  status.textContent=prep?'说一句记补料':'查单、查料、记补料'
  $('.bb-submit').textContent='发送'
  $('.bb-feedback').insertAdjacentHTML('afterend','<div class="bb-receipt" hidden><strong role="status"></strong><button type="button">撤销</button></div>')
  if(prep){$('.bb-picks').hidden=true;$('.bb-boost').hidden=true}
 }
 const defaultHint=status.textContent
 const ctl=new AbortController(),bind={signal:ctl.signal}
 let destroyed=false,open=false,active=false,loading=false,wake=false,chatting=false,busy=false,rang=calling(),offscreen=false
 let serial=0,controller,device,variant=-1,last=null,mode='pause',muted=!pref('sound'),cheer=pref('cheer')
 let resumeTimer,rushTimer,lastCount=0,rush=false,encouraged=0,positionFrame
 let turn,waitingStart=false,granted=false,progress='',settings=false,consent
 function clearThread(){
  if(chef)return
  const previous=turn
  turn=undefined;guestCare.check=false;variant=-1
  $('.bb-clear').hidden=true
  if(previous)sound.request('forget',{turn:previous},new AbortController().signal,5000).catch(()=>{})
 }
 if(!chef){
  guestCare.reset=clearThread
  $('.bb-clear').onclick=()=>{
   closeMic('');clearThread();field.value=''
   show('对话已清空','想吃什么？也可以听个笑话。')
   field.focus({preventScroll:true})
  }
 }
 const live=id=>id===serial&&!destroyed&&!document.hidden
 const windows=()=>[...document.querySelectorAll('dialog[open]:not([hidden]):not([aria-hidden="true"])')].filter(el=>el!==consent&&el.getClientRects().length)
 const isBusy=()=>rang||calling()||document.hidden||settings||windows().length>0
 function explain(msg=''){
  const e=$('.bb-note');e.hidden=!msg;e.textContent=msg
 }
 function show(label,text,card=null){
  last=card
  $('.bb-feedback').hidden=false
  record.hidden=true;panel.classList.remove('bb-retry')
  $('.bb-said').textContent=text
  $('.bb-source').textContent=label
  $('.bb-do').hidden=!card?.action
  $('.bb-do').textContent=card?.action?.title||''
  $('.bb-replay').hidden=!card?.id||!card.spoken
  explain()
 }
 function showReceipt(card){
  const row=$('.bb-receipt'),button=row.querySelector('button')
  last=card
  $('.bb-feedback').hidden=true
  row.hidden=false
  row.querySelector('strong').textContent=card.text
  button.hidden=!card.undo
  button.disabled=false
  onStock?.()
  button.onclick=async()=>{
   if(button.disabled||!card.undo)return
   cancel();controller=new AbortController()
   const id=serial
   busy=true;button.disabled=true;draw()
   try{
    const reversed=await sound.request('undo',{undo:card.undo},controller.signal)
    if(live(id))showReceipt(reversed)
   }catch(e){if(live(id))toast(e.message)}
   finally{
    button.disabled=false
    if(live(id)){busy=false;draw();resume()}
   }
  }
 }
 function expand(value){
  open=value;panel.hidden=!open;trigger.classList.toggle('bb-open',open)
  name.setAttribute('aria-expanded',String(open))
 }
 function draw(){
  const on=active||loading
  const hint=loading?(granted?'正在准备':'等授权'):on?(settings?'已暂停':rang?'新单播报':busy?'正在回答':mode==='chat'?'请接着说':mode==='tap'?'请说话':mode==='clip'?'听到了':mode==='wake'?'喊“豚豚”':'已暂停'):defaultHint
  status.textContent=hint
  $('.bb-state').hidden=!on
  $('.bb-state').textContent=hint
  trigger.classList.toggle('bb-on',on)
  trigger.classList.toggle('bb-heard',on&&['tap','chat','clip'].includes(mode))
  micButton.innerHTML=(active?level:icon(loading?'loader-circle':'mic',17))+(loading?'取消':active?'关麦':'开麦')
  micButton.setAttribute('aria-pressed',String(on))
  micButton.title=on?'点击关闭麦克风':'选择说话方式'
  dock.hidden=!on||!offscreen||document.hidden
  dock.querySelector('span:not(.bb-wave)').textContent=hint
  dock.querySelector('.bb-off').textContent=loading?'取消':'关麦'
  $('.bb-output').innerHTML=icon(muted?'volume-x':'volume-2',16)+(muted?'已静音':'朗读开')
  $('.bb-output').setAttribute('aria-pressed',String(!muted))
  $('.bb-talk').disabled=rang||loading&&!wake
  if(!chef||receiving){
   const waiting=busy&&!last
   for(const b of panel.querySelectorAll('.bb-submit,[data-bb-q]'))b.disabled=waiting
   $('.bb-talk').disabled=waiting||loading&&!wake||rang
   $('.bb-submit').textContent=waiting?'回答中':receiving?'发送':'问问'
  }
  if(chef){
   $('.bb-boost').innerHTML=icon('heart-handshake',15)+(cheer?'鼓劲开':'鼓劲关')
   $('.bb-boost').setAttribute('aria-pressed',String(cheer))
  }
 }
 function pause(){
  clearTimeout(resumeTimer);mode='pause';device?.listen(mode)
 }
 function idle(follow=false){
  pause()
  if(!active||!device||busy||isBusy()){draw();return}
  if(waitingStart){beginListening();return}
  if(!wake&&!follow){closeMic();return}
  mode=chatting?'chat':follow?'tap':'wake';device.listen(mode);draw()
 }
 function resume(follow=false){
  clearTimeout(resumeTimer)
  if(!active)return
  resumeTimer=setTimeout(()=>idle(follow),330)
 }
 function cancel(){
  serial++;controller?.abort();controller=null;sound.stop();pause();busy=false
 }
 function closeMic(reason=endMsg){
  cancel();clearTimeout(rushTimer)
  const starting=loading||waitingStart||active&&!last
  device?.close();device=null;loading=false;active=false;wake=false;chatting=false;waitingStart=false;granted=false;progress=''
  sound.close();draw()
  if(reason&&starting)show('豚豚',reason===endMsg?'已关麦，需要时可重新开麦。':reason)
  else if(reason)explain(reason)
 }
 function protect(){
  if(!active&&!loading&&!busy)return
  closeMic('')
  show('豚豚','已关麦，需要时可重新开麦。')
 }
 function closeHidden(){
  consent?.close()
  closeMic()
  if(chef){clarification=undefined;last=null;show('豚豚',prep?'到料了，直接告诉我。':'回来啦，重新问我就能查最新单量。');expand(false)}
 }
 async function speak(card,id,force=false){
  if(!live(id)||isBusy()||muted&&!force)return
  if(!card?.spoken){explain('暂时只显示文字');return}
  try{
   const ok=await sound.speak(card,controller.signal)
   if(live(id)&&!ok)explain('请点“再听”播放')
  }catch(e){
   if(!live(id))return
   if(e.status===409||e.status===404){show('已更新','店里的情况有变化，请重新问。');return}
   explain('暂时没声音，可点“再听”')
  }
 }
 // The model can finish after the number has been spoken. Keep listening while it thinks.
 // New questions, new orders or leaving the page always win over late conversation.
 async function conversation(pending,id,card,replace){
  if(active&&wake){busy=false;idle(true)}
  const extra=await pending
  if(!live(id)||mode==='clip'||isBusy()||!replace&&last!==card||!replace&&!extra?.assisted)return
  const choice=extra?.assisted?extra:card
  pause();busy=true;draw()
  if(replace)show(identify(choice),choice.text,choice)
  else show(card.label+' · '+identify(choice),card.text+choice.text,{...card,tail:choice})
  await speak(choice,id)
 }
 // 后厨和店主的鼓劲说笑由 Claude 生成（服务端标 Claude），顾客问答是 Astra（顾客 Claude 默认关闭，D-038；万一打开，服务端标 engine）。
 function identify(card){
  if(card.assisted)return card.label==='Claude'||card.engine==='claude'?'Claude':'Astra 高'
  const why={paused:'Astra 已暂停',limit:'Astra 额度或速率受限',offline:'Astra 未接通',rejected:'回答未通过核对'}
  return (why[card.source]||card.label)+' · 门店直答'
 }
 async function query(body,{audio=false,byVoice=false,auto=false}={}){
  if(destroyed||document.hidden)return
  if(loading){if(auto||byVoice)return;closeMic('');sound.unlock()}
  if(isBusy()&&!auto){if(!byVoice)toast('新单播报后再问');return}
  cancel();interrupt()
  const id=serial
  controller=new AbortController()
  const signal=controller.signal
  busy=true
  if(!auto||!open)expand(true)
  show('豚豚',audio?'听到了，正在查。':'我来看看。')
  draw()
  let follow=false
  try{
   const card=await sound.request(audio?'hear':'ask',{...body,variant,check:!chef&&guestCare.check,
    ...(!chef?{turn,bag:bag()}:receiving&&!body.mode?{key:makeKey(),clarification}:{})},signal,chef?45000:94500)
   if(!live(id))return
   if(!chef&&card.turn){turn=card.turn;$('.bb-clear').hidden=false}
   if(!chef&&card.check)guestCare.check=true
   if(card.stop){closeMic('');show('豚豚',card.text);return}
   if(!card.text){expand(false);return}
   if(card.label==='没听清'){show(card.label,card.text);return}
   if(Number.isInteger(card.variant))variant=card.variant
   if(receiving&&!body.mode&&card.label!=='我在')clarification=card.clarification
   follow=active&&wake&&!chatting
   if(audio&&!wake&&card.label==='我在'){
    show('豚豚','我在！点“点一下说”，直接问我吧。');return
   }
   if(card.received){
    showReceipt(card)
    await speak(card,id)
    return
   }
   const later=card.chat?sound.request('reply',{id:card.id},signal,80000).catch(()=>null):null
   if(card.replace){
    show('豚豚',card.label==='讲个笑话'?'让我想个有意思的。':'让我想想。')
    await conversation(later,id,card,true)
   }else{
    show(identify(card),card.text,card)
    await speak(card,id)
    if(!live(id))return
    if(later)await conversation(later,id,card,false)
   }
  }catch(e){if(live(id)){
   if(!chef&&e.status===409&&/对话已/.test(e.message))clearThread()
   show('请再试试',e.message)
  }}
  finally{
   if(live(id)){
    busy=false;draw()
    if(active&&chatting)explain('请接着说，不用喊名字')
    else if(follow&&!clarification)explain('请接着说，等你 10 秒')
    resume(follow)
   }
  }
 }
 async function replay(){
  if(!last||loading||isBusy())return
  sound.unlock();const card=last;cancel();interrupt();controller=new AbortController();const id=serial
  busy=true;draw();explain()
  await speak(card,id,true)
  if(card.tail&&live(id)&&last===card)await speak(card.tail,id,true)
  if(live(id)){busy=false;draw();resume()}
 }
 function onInput(msg){
  if(destroyed||document.hidden){msg.data?.fill(0);return}
  if(loading&&(msg.type==='granted'||msg.type==='progress')){
   if(msg.type==='granted')granted=true
   else progress=msg.done+'/'+msg.total
   preparation();return
  }
  if(msg.type==='lost'){closeMic('');failedMic('麦克风已断开，请重新开麦。');return}
  if(!active||destroyed||isBusy()||busy){msg.data?.fill(0);return}
  if(msg.type==='wake'||msg.type==='voice'){
   // A previous request may still be generating an optional second sentence.
   serial++;controller?.abort();controller=null
   mode='clip';draw();explain('我在听，你说');return
  }
  if(msg.type==='empty'){
   if(chatting){closeMic('');explain('一分钟没说话，已关麦');return}
   if(!wake){closeMic('');show('没听清','请点“点一下说”再试。');return}
   explain('没听清，再喊一声“豚豚”');idle();return
  }
  if(msg.type==='name')return query({question:'豚豚'},{byVoice:true})
  if(msg.type==='clip'){
   const audio=audioBody(msg.data)
   // A single question releases the actual microphone before transcription.
   // A clarification must never silently turn it into a second recording.
   if(!wake){device?.close();device=null;active=false;mode='pause'}
   query({audio,woken:msg.wake===true},{audio:true,byVoice:true})
  }
 }
 function preparation(){
  if(!loading)return
  const msg=!granted?'请允许使用麦克风。':wake&&!chatting?'加载唤醒包 '+(progress||'0/5')+'，也可点“点一下说”。':'正在接通话筒。'
  show('豚豚',msg);draw()
 }
 function beginListening(){
  if(!waitingStart||!active||destroyed||isBusy()){draw();return}
  waitingStart=false
  if(!wake){show('我在听','请说话，说完停一下。');idle(true);return}
  if(chef&&lastCount>=8){rush=true;encouraged=now()}
  show('我在听',chatting?'直接说就行，答完可以接着说。':'请直接提问，等你 10 秒。')
  idle(true)
 }
 function failedMic(message){
  expand(true)
  const pack=/唤醒/.test(message)
  show(pack?'唤醒未开启':'无法开麦',message)
  panel.classList.toggle('bb-retry',pack)
  record.hidden=pack||!canPick()||/门店语音|网络|未连上门店/.test(message)
 }
 const canPick=()=>window.OfflineAudioContext||window.webkitOfflineAudioContext
 const unavailable=()=>failedMic('微信内点右上角“…”用浏览器打开，允许使用麦克风。也可用键盘语音输入。')
 async function start(local){
  if(destroyed||loading||document.hidden)return
  if(active&&local){closeMic();return}
  const ac=sound.unlock()
  if(!ac||!supported()){unavailable();return}
  interrupt();cancel()
  const id=serial
  if(active&&!local){idle(true);explain('请说话，等你 10 秒');return}
  expand(true);loading=true;wake=!!local;chatting=local==='chat';preparation()
  try{
   controller=new AbortController()
   const capture=device=microphone(ac,local===true,onInput)
   const check=sound.request('state',null,controller.signal,12000).then(state=>{
    if(!state.voice)throw Error('门店语音暂时不可用，请用文字提问。')
    if(local===true&&!state.wake)throw Error('唤醒包暂不可用，请选择“连续聊”。')
   })
   // Make the microphone request in this click, while the voice service is being checked.
   await Promise.all([capture.start(),check])
   if(!live(id)||device!==capture){capture.close();return}
   active=true;loading=false;waitingStart=true
   if(isBusy())show('豚豚','已准备好，等新单提醒结束。')
   beginListening()
  }catch(e){
   if(!live(id))return
   closeMic('');failedMic(e.message||'请用文字提问。')
  }
 }
 const arrivalNotice=receiving?'报到货会直接入库，报金额会同时记支出。':''
 const audioNotice=chef?'原声不会发给 Astra。':'Astra 会收到转写文字和本轮对话。请勿提供个人信息。'
 function permission(local){
  if(loading){
   closeMic()
   if(local)return
  }
  if(active){if(local)closeMic();else start(false);return}
  if(!supported()){unavailable();return}
  const title=local?'开启豚豚':'只问一句'
  const msg=local?'选“连续聊”后不用喊名字，每句短语音交给门店识别，答完接着听；一分钟没说话自动关麦。选“喊名唤醒”则喊豚豚开始，答完可接着问十秒。切到后台会关麦。':'短语音交给门店识别，说完立即关麦。'
  const example=prep?'鱼籽酱还剩多少？':chef?'还有多少单？':'招牌面多少钱？'
  const once=local?'<button class="btn alt bb-once">只问一句</button>'+(supported(true)?'<button class="btn alt bb-wake">喊名唤醒</button>':''):''
  const d=modal(title,'<div class="bb-consent">'+face+'<b>“'+example+'”</b><p>'+msg+'不保存录音。'+audioNotice+'</p>'+(arrivalNotice?'<strong class="bb-alert">'+arrivalNotice+'</strong>':'')+'<div class="bb-choices"><button class="btn bb-agree">'+icon('mic',18)+(local?'连续聊':'开始说话')+'</button>'+once+'</div></div>')
  consent=d.el
  d.el.addEventListener('close',()=>{if(consent===d.el)consent=null},{once:true})
  if(local)d.el.querySelector('.bb-once').onclick=()=>{d.close();start(false)}
  const wakeButton=d.el.querySelector('.bb-wake')
  if(wakeButton)wakeButton.onclick=()=>{d.close();start(true)}
  d.el.querySelector('.bb-agree').onclick=()=>{d.close();start(local?'chat':false)}
 }
 // Some embedded browsers provide a system recorder but no live microphone.
 // Selecting a clip never sends it. Ask again once the user has returned.
 record.onclick=()=>{
  if(!canPick()||destroyed||active||loading||isBusy())return
  const pick=document.createElement('input')
  pick.type='file';pick.accept='audio/*';pick.setAttribute('capture','user')
  pick.onchange=()=>{
   const file=pick.files?.[0]
   pick.value=''
   if(!file||destroyed||active||loading||busy)return
   const confirm=()=>{
    if(destroyed||isBusy()||active||loading||busy)return
    const d=modal('录音提问','<div class="bb-consent"><b>用这段录音提问？</b><p>请选择 12 秒内的语音。门店识别后不保存录音。'+audioNotice+'</p>'+(arrivalNotice?'<strong class="bb-alert">'+arrivalNotice+'</strong>':'')+'<button class="btn bb-send">确认提问</button></div>')
    consent=d.el
    d.el.addEventListener('close',()=>{if(consent===d.el)consent=null},{once:true})
    d.el.querySelector('.bb-send').onclick=async()=>{
     d.close();cancel();sound.unlock()
     const id=serial
     show('豚豚','正在读取录音。')
     try{
      if(file.size>4*1024*1024)throw Error('请选择 4 MB 以内的短录音。')
      const {decodeClip}=await import('./ledger-audio.js')
      const audio=await decodeClip(file)
      if(audio.length>512000)throw Error('请选择 12 秒内的短录音。')
      if(live(id)&&!isBusy())query({audio},{audio:true,byVoice:true})
     }catch(e){if(live(id))failedMic(/45 秒/.test(e.message)?'请选择 12 秒内的短录音。':e.message||'录音无法读取，请重试。')}
    }
   }
   if(document.hidden)document.addEventListener('visibilitychange',confirm,{...bind,once:true})
   else confirm()
  }
  pick.click()
 }
 function rushCheck(){
  clearTimeout(rushTimer)
  if(destroyed||!chef||!active||!wake||!cheer||lastCount<8||rush)return
  if(now()-encouraged<cool)return
  if(isBusy()||busy||mode!=='wake'){rushTimer=setTimeout(rushCheck,1800);return}
  rush=true;encouraged=now()
  query({mode:'rush'},{auto:true})
 }
 function update(p){
  const before=lastCount;lastCount=p?.count||0
  if(lastCount<6)rush=false
  if(before!==lastCount&&last&&open&&['查单量','查这批面','先做哪单','查库存','查打包'].includes(last.label))explain('订单有变化，请重新问')
  if(lastCount>=8&&before<8&&active){clearTimeout(rushTimer);rushTimer=setTimeout(rushCheck,2200)}
 }
 const stateLabel=document.createElement('span')
 stateLabel.className='bb-state';stateLabel.hidden=true
 $('.bb-source').after(stateLabel)
 name.onclick=()=>expand(!open)
 micButton.onclick=()=>permission(true)
 dock.querySelector('.bb-off').onclick=()=>closeMic()
 dock.querySelector('.bb-jump').onclick=()=>{expand(true);trigger.scrollIntoView({block:'center',behavior:'smooth'})}
 $('.bb-talk').onclick=()=>permission(false)
 $('.bb-fold').onclick=()=>{expand(false);name.focus({preventScroll:true})}
 $('.bb-output').onclick=()=>{
  muted=!muted;setPref('sound',!muted)
  if(muted)sound.stop();else sound.unlock()
  draw()
 }
 if(chef)$('.bb-boost').onclick=()=>{cheer=!cheer;setPref('cheer',cheer);draw()}
 $('.bb-replay').onclick=replay
 $('.bb-do').onclick=()=>{if(last?.action){const card=last;cancel();expand(false);action?.(card.action,card.menuQuestion);resume()}}
 $('.bb-form').onsubmit=e=>{
  e.preventDefault()
  const question=field.value
  if(!question.trim()||(!chef||receiving)&&busy&&!last)return
  field.value='';sound.unlock();query({question})
 }
 for(const button of panel.querySelectorAll('[data-bb-q]'))button.onclick=()=>{sound.unlock();query({question:button.dataset.bbQ})}
 window.addEventListener('kitchen-sound',e=>{
  rang=!!e.detail
  if(rang){if(!loading)cancel();if(active)explain('先听新单，稍后可再问')}
  else{resume();rushCheck()}
  draw()
 },bind)
 window.addEventListener('session-ended',closeHidden,bind)
 window.addEventListener('pagehide',closeHidden,bind)
 if(!chef)window.addEventListener('pagehide',()=>{clearThread();field.value='';show('豚豚','想吃什么？也可以听个笑话。')},bind)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)closeHidden()},bind)
 function position(){
  if(positionFrame)return
  positionFrame=requestAnimationFrame(()=>{
   positionFrame=null
   if(destroyed)return
   const r=trigger.getBoundingClientRect()
   const next=r.bottom<60||r.top>innerHeight-65
   if(next!==offscreen){offscreen=next;draw()}
  })
 }
 document.addEventListener('scroll',position,{...bind,capture:true,passive:true})
 window.addEventListener('resize',position,bind);position()
 window.addEventListener('bb-private-open',protect,bind)
 const releasePortrait=bindCompanion(trigger,$('.bb-wardrobe'),protect)
 const dialogs=new MutationObserver(()=>{
  const opened=windows()
  if(opened.some(el=>el.dataset.bbPause!=='orders')){settings=false;protect();return}
  const paused=opened.length>0
  if(paused===settings)return
  settings=paused
  if(!active&&!loading&&!busy)return
  if(settings){
   // The order reminder is part of the kitchen. Keep loading, but never record its preview.
   if(active&&!wake){protect();return}
   if(!loading){cancel();if(active)show('豚豚','已暂停收音，关掉提醒设置就能继续。')}
   draw();return
  }
  if(active&&!waitingStart&&!rang)show('豚豚',chatting?'请接着说，不用喊名字。':'开麦了，喊“豚豚”再问。')
  if(loading)preparation()
  resume()
 })
 dialogs.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open','hidden','aria-hidden'],childList:true})
 function destroy(){
  if(destroyed)return
  destroyed=true;ctl.abort();dialogs.disconnect();cancelAnimationFrame(positionFrame);closeMic('')
  consent?.close();releasePortrait()
  dock.remove();trigger.remove();panel.remove()
 }
 signal?.addEventListener('abort',destroy,{once:true})
 show('豚豚',prep?'到料了，直接告诉我。':chef?'师傅辛苦了。今天想先查什么？':'想吃什么？也可以听个笑话。')
 if(prep)expand(true)
 draw()
 return {update,destroy,off:closeMic}
}
