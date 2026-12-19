import {api,url,esc,cost,money,time,modal,toast,icon,busy,makeKey,confirmBox,events,picture} from './shared.js'
import {pocket,lineReward} from './member-pocket.js'
import {canRecord,decodeClip,openRecorder} from './ledger-audio.js'
import {attachBuddy,guestCare} from './buddy.js'
const $=s=>document.querySelector(s)
const prefix='j17:'+location.pathname
function read(k,def){try{return JSON.parse(localStorage.getItem(prefix+k))??def}catch{return def}}
function write(k,v){try{localStorage.setItem(prefix+k,JSON.stringify(v))}catch{}}
let site,cat=0,query='',quantity=0,activeDialog=null,topOrder=null,updateSeq=0,pending=false
let first=true,cart=read('cart',[]),receipts=read('receipts',[]).slice(0,12),note=read('note','')
// 只从此次扫码入口认桌。刷新只恢复同一入口的打包选择。
const params=new URL(location.href).searchParams
const spot=params.has('spot')?(params.getAll('spot').length===1&&!params.has('seat')?params.get('spot'):''):null
const preset=spot!==null?'spot:'+spot:params.getAll('seat').length===1?params.get('seat'):''
const reload=performance.getEntriesByType?.('navigation')?.[0]?.type==='reload'
let locationChoice
try{locationChoice=JSON.parse(sessionStorage.getItem(prefix+'place')||'null')}catch{}
let kind=reload&&cart.length&&locationChoice?.origin===preset&&locationChoice.kind==='pack'?'pack':'dine'
let seat='',binding
const unbound=()=>kind==='dine'&&!(spot!==null?binding&&site.binding===binding:seat)
const scanHint=()=>preset?'请重新扫桌码':'堂食请扫桌码'
const dish=id=>site.menu.find(d=>d.id===id)
const subtotal=()=>cart.reduce((s,i)=>s+i.qty*i.price,0)
const mc=pocket({dialog:changeDialog,shop:()=>site,total:subtotal,cart:openCart,add:addPlan,ask,changed:()=>{if(site&&!pending)renderCart()}})
const count=id=>cart.filter(i=>!id||i.id===id).reduce((s,i)=>s+i.qty,0)
const sku=i=>JSON.stringify([i.id,i.opts])
const sortLine=i=>i.opts?.slice().sort()||[]
function latest(i){
 const d=dish(i.id)
 if(!d||d.soldout||d.stock>=0&&count(d.id)>d.stock)return null
 const extras=i.opts.map(n=>d.opts.find(x=>x.name===n))
 if(extras.some(e=>!e))return null
 return {...i,price:d.price+extras.reduce((s,x)=>s+x.price,0),name:d.name,version:d.version}
}
function issue(i){
 const d=dish(i.id),n=latest(i)
 if(!d||d.soldout)return '暂停供应'
 if(!n)return d.stock>=0&&count(i.id)>d.stock?'只剩 '+d.stock+' 份':'选项已变化'
 if(n.price!==i.price)return '现价 '+cost(n.price)
 if(n.version!==i.version)return '菜品已更新'
 return ''
}
let voiceSeq=0,readingNow,leadTimer
function stopReading(){
 voiceSeq++;clearTimeout(leadTimer)
 try{window.speechSynthesis?.cancel()}catch{}
 if(readingNow){readingNow.pause();readingNow.removeAttribute('src');readingNow.load();readingNow=null}
}
function speak(s,ref){
 stopReading()
 const id=voiceSeq
 let used=false,started=false
 function alt(){
  if(used||id!==voiceSeq)return
  used=true
  clearTimeout(leadTimer)
  try{window.speechSynthesis?.cancel()}catch{}
  if(!ref){toast('请查看文字推荐');return}
  const sound=readingNow=new Audio(url('api/reading/'+ref))
  const wait=setTimeout(()=>{if(voiceSeq===id&&sound.paused===false&&sound.currentTime===0)toast('正在准备朗读…')},800)
  const error=e=>{clearTimeout(wait);if(voiceSeq===id)toast(e.name==='NotAllowedError'?'请再点一次朗读':'暂时读不了，请查看文字')}
  sound.play().then(()=>clearTimeout(wait)).catch(error)
 }
 try{
  const engine=window.speechSynthesis
  if(!engine||!window.SpeechSynthesisUtterance||ref&&/MicroMessenger|QQBrowser/i.test(navigator.userAgent))return alt()
  const utter=new SpeechSynthesisUtterance(s);utter.lang='zh-CN';utter.rate=.94
  utter.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))alt()}
  utter.onstart=utter.onend=()=>{if(id===voiceSeq){started=true;clearTimeout(leadTimer)}}
  engine.speak(utter)
  if(ref&&!started)leadTimer=setTimeout(()=>{if(id===voiceSeq&&!started&&!engine.speaking)alt()},1900)
 }catch{alt()}
}
window.addEventListener('pagehide',stopReading)
function changeDialog(title,html,mode){
 stopReading()
 if(activeDialog?.el?.open)activeDialog.close()
 const d=modal(title,html);activeDialog=d;d.mode=mode
 d.el.addEventListener('close',()=>{if(d===activeDialog){stopReading();activeDialog=null}})
 return d
}
// 招牌上挑起的面条，缩成小图时仍保留碗沿、筷子和热气。
const bowlMark=`<svg class="bowl-mark" viewBox="0 0 52 50" fill="none" stroke="#183e30" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <g class="steam" stroke-width="2"><path d="M10 20c-5-5 5-6 1-12m6 11c-4-4 5-6 2-11"/></g>
 <path d="M25 13 48 3M25 16l25-7" stroke-width="2.8"/>
 <path d="M25 14c-5 5 1 7-5 14m10-15c-5 8 1 8-5 15m10-17c-4 5-1 11-5 17"/>
 <path d="M16 40v5q9 3 18 0v-5" fill="#fff3cd"/>
 <path d="M3 26q3 17 22 17t22-17" fill="#fff8db"/>
 <path d="M5 31q19 7 40 0" stroke="#ab421d" stroke-width="3"/>
 <path d="M3 26q1-3 15-3m18 0q11 1 11 3c0 4-44 4-44 0Z" fill="#fff2b0"/>
 <path d="M10 26q4-5 8 0m16 0q3-5 6 0" stroke="#af4019"/>
</svg>`
const ticketMark=`<svg class="ticket-mark" viewBox="0 0 40 40" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="2" aria-hidden="true">
 <path d="M10 8l23-4 4 25-22 4z" fill="#ebaf47" stroke="#ffda83"/>
 <path d="M4 5h24v30l-4-3-4 3-4-3-4 3-4-3-4 3z" fill="#fff1cd" stroke="#fff1cd"/>
 <path d="M8 16h16q-1 6-8 6t-8-6Zm6-6q2 1 0 3m5-3q2 1 0 3M9 27h14" stroke="#124636"/>
</svg>`
function renderHeader(){
 const s=site.store, featured=site.menu.find(i=>i.id===site.feature),primary=featured||site.menu[0]
 const fallback=primary&&primary.name!==s.sub
 const photo=fallback?primary.image:s.banner,ai=fallback?primary.ai:s.bannerAi
 document.title=s.name+' · 扫码点餐'
 $('#identity').innerHTML=(s.logo?picture(s.logo,'店标',s.logoAi):'<span class="tea-seal">'+bowlMark+'</span>')+'<span class="tea-name">'+esc(s.name)+'</span>'
 $('#feature').innerHTML=picture(photo,'门店招牌',ai,'',true)+'<div class="feature-copy"><div class="overline">'+esc(s.city)+' · '+(!s.open?'休息中':featured?'今日招牌':'暂无供应')+'</div><h1>'+esc(primary?.name||s.name)+'</h1>'+(s.open&&featured?'<button class="btn sun enamel-sign" data-action="details" data-id="'+featured.id+'">'+bowlMark+'<span class="sign-price">'+cost(featured.price)+'</span><span class="sign-pick">'+(/面|汤|粥|米线|饭/.test(featured.name)?'选这碗':'选这份')+'</span><svg class="sign-tip" viewBox="0 0 15 18" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><path d="m2 3 5 6-5 6m6-12 5 6-5 6"/></svg></button>':'')+'</div>'
 $('#info').innerHTML='<span class="pill '+(s.open?'':'red')+'"><i class="dot"></i>'+(s.open?'营业中':'暂停接单')+'</span><span>'+esc(s.hours)+'</span>'+(site.demo?'<span class="demo">演练店 · 不扣款</span>':'<span class="demo">到店结账</span>')
 $('#ask-start').innerHTML='<span class="cup">'+icon('audio-lines',21)+'</span><b>问问店家</b><span>口味、预算、怎么搭配</span>'+icon('chevron-right',18)
 $('#search-btn').innerHTML=icon('search',19)
 $('#closing').textContent=site.demo?'演练菜单 · 请勿填写个人信息':'过敏及忌口请先咨询店员'
 $('#receipts').innerHTML=icon('receipt-text',17)+'我的订单'
 if(cat&&!site.menu.some(i=>i.cat===cat))cat=0
 $('#cats').innerHTML=[{id:0,name:'全部'},...site.categories.filter(c=>site.menu.some(i=>i.cat===c.id))].map(c=>'<button data-action="cat" data-id="'+c.id+'" class="'+(cat===c.id?'current':'')+'">'+esc(c.name)+'</button>').join('')
}
function outOfStock(food){
 const current=site.paused?.find(x=>x.id===food.id)
 if(!current)return ''
 const alt=current.alternative
 return '<div class="wait-dish"><b>'+icon('utensils',16)+' 点单员 · 这道要等补料</b><p>'+
  (alt?'现在可做 '+esc(alt.name)+'，每份 '+cost(alt.price)+'。':'暂时无法确定出餐时间。')+'</p>'+
  '<div class="row">'+(alt?'<button class="btn sm alt" data-action="details" data-id="'+alt.id+'">看看'+esc(alt.name)+'</button>':'')+
  '<button class="btn sm ghost" data-action="watch" data-id="'+food.id+'">开卖提醒</button></div></div>'
}
// Quick picks are a preview only. The existing detail dialog still checks options and quantity.
const picked=new Set()
const extrasFor=i=>i.opts.filter(o=>o.group!=='size')
function featureExtras(i){
 const options=extrasFor(i)
 if(!options.length||i.soldout||!site.store.open)return ''
 return '<div class="meal-extras"><span>可选加料（可多选）</span><div>'+options.map((o,k)=>
  '<button type="button" data-action="pick-extra" data-id="'+i.id+'" data-index="'+k+'" aria-pressed="'+picked.has(o.name)+'">'+
   icon('check',14)+esc(o.name)+(o.price?' +'+cost(o.price):'')+'</button>').join('')+'</div></div>'
}
function featureCost(i){
 const extra=extrasFor(i).filter(o=>picked.has(o.name)).reduce((sum,o)=>sum+o.price,0)
 return cost(i.price+extra)+(extra?' <small>含加料</small>':'')
}
function renderMenu(){
 $('#food').innerHTML=site.categories.filter(c=>!cat||cat===c.id).map(c=>{
  const arr=site.menu.filter(i=>i.cat===c.id&&(!query||(i.name+i.desc+i.category).includes(query)))
  if(!arr.length)return ''
  return '<section class="food-section"><h2>'+esc(c.name)+'<span>'+arr.length+' 款</span></h2><div class="food-grid">'+arr.map(i=>{
   const n=count(i.id),featured=i.id===site.feature
   const choose=i.soldout?'<span class="pill gray">已售罄</span>':site.store.open?
    '<button class="plus" '+(n?'data-n="'+n+'"':'')+' data-action="add" aria-label="选购'+esc(i.name)+'" data-id="'+i.id+'">'+icon('plus',featured?16:20)+(featured?'加入餐袋':'')+'</button>':''
   return '<article class="meal '+(i.soldout?'sold ':'')+(featured?'signature':'')+'" data-id="'+i.id+'" data-action="details">'+picture(i.image,i.name,i.ai)+
    '<div class="meal-main"><div class="meal-label"><button class="meal-title" data-action="details" data-id="'+i.id+'">'+esc(i.name)+'</button>'+(featured?'<span>招牌</span>':'')+'</div>'+
    (i.wait?'<div class="meal-wait">'+icon('timer',14)+' 等补料</div>':'')+'<p>'+esc(i.desc)+'</p><div class="meal-end"><span class="price">'+
    (featured?featureCost(i):cost(i.price))+'</span>'+choose+'</div></div>'+(featured?featureExtras(i):'')+'</article>'
  }).join('')+'</div></section>'
 }).join('')||'<div class="empty">'+icon('utensils',42)+(query?'换个词试试':'暂时没有在售菜品')+'</div>'
}
const stepper=(q,idx='d')=>'<span class="qty"><button type="button" class="minus" aria-label="减一份" data-action="minus" data-index="'+idx+'">'+icon('minus',17)+'</button><span>'+q+'</span><button type="button" data-action="more" data-index="'+idx+'" aria-label="加一份">'+icon('plus',17)+'</button></span>'
function detail(id){
 const food=dish(id)
 if(!food)return toast('这道菜已下架')
 let q=1
 const extra=food.opts.filter(x=>x.group!=='size'),sizes=food.opts.filter(x=>x.group==='size')
 const option=(m,type)=>'<label><input type="'+type+'" name="'+type+'" value="'+esc(m.name)+'" '+(!m.name?'checked':'')+'><span>'+esc(m.name||'标准份')+(m.price?' +'+cost(m.price):'')+'</span></label>'
 const d=changeDialog(food.name,'<div class="stack">'+picture(food.image,food.name,food.ai,'details-photo',true)+'<div class="between"><b class="price">'+cost(food.price)+'</b><button class="btn alt sm" id="read">'+icon('volume-2',16)+'听介绍</button></div><p>'+esc(food.desc)+'</p>'+(sizes.length?'<b>选规格</b><div class="add-opt">'+[{name:'',price:0},...sizes].map(m=>option(m,'radio')).join('')+'</div>':'')+(extra.length?'<b>加点料</b><div class="add-opt">'+extra.map(m=>option(m,'checkbox')).join('')+'</div>':'')+'<div class="between"><span id="qty-line">'+stepper(q)+'</span><button class="btn big" id="put"></button></div></div>','detail')
 if(id===site.feature)for(const input of d.el.querySelectorAll('input[type=checkbox]'))input.checked=picked.has(input.value)
 if(food.wait)d.el.querySelector('.modal-body .stack').insertAdjacentHTML('afterbegin',outOfStock(food))
 const chosen=()=>[...d.el.querySelectorAll('input:checked')].map(x=>x.value).filter(Boolean)
 const price=()=>food.price+food.opts.filter(x=>chosen().includes(x.name)).reduce((s,x)=>s+x.price,0)
 function update(){
  const b=d.el.querySelector('#put')
  b.disabled=food.soldout||!site.store.open
  b.textContent=food.soldout?'已售罄':site.store.open?cost(q*price())+' 加入餐袋':'暂停接单'
  const active=d.el.querySelector('#qty-line button:focus-visible')?.dataset.action
  d.el.querySelector('#qty-line').innerHTML=stepper(q)
  if(active)d.el.querySelector('#qty-line [data-action="'+active+'"]')?.focus({preventScroll:true})
 }
 d.adjust=v=>{q=Math.min(99,Math.max(1,q+v));update()}
 d.el.onchange=update
 d.el.querySelector('#put').onclick=()=>{
  if(food.version!==dish(id)?.version){detail(id);toast('菜品已更新，请重新确认');return}
  if(put({id,name:food.name,qty:q,price:price(),opts:chosen().sort(),version:food.version})){
   if(id===site.feature&&picked.size){picked.clear();renderMenu()}
   d.close();toast('已加入餐袋',1400)
  }
 }
 d.el.querySelector('#read').onclick=()=>speak(food.name+'，'+(food.wait?'需要等补料，':'')+(food.soldout?'已售罄':'每份'+food.price/100+'元')+'。'+food.desc,'dish-'+food.id+'-'+site.ver)
 update()
}
function put(i){
 if(pending)return false
 const d=dish(i.id)
 if(!site.store.open||!d||d.soldout||d.stock>=0&&count(i.id)+i.qty>d.stock){toast(!d||d.soldout?'已售罄':'库存不足或暂停接单');return false}
 const old=cart.find(it=>sku(i)===sku(it))
 if(old&&issue(old)){openCart();return false}
 if(count()+i.qty>150||(old?.qty||0)+i.qty>99){toast('数量太多，请联系店员');return false}
 if(old)old.qty+=i.qty;else cart.push(i)
 syncCart();return true
}
function syncCart(){
 write('cart',cart)
 try{sessionStorage.setItem(prefix+'place',JSON.stringify({kind,origin:preset}))}catch{}
 renderCart();updateCounts()
}
function updateCounts(){
 document.querySelectorAll('.plus[data-id]').forEach(b=>{const n=count(+b.dataset.id);if(n)b.dataset.n=n;else delete b.dataset.n})
}
function seatHtml(){
 const pick=(key,ic,label)=>'<button data-action="'+key+'" class="'+(kind===key?'selected':'')+'" aria-pressed="'+(kind===key)+'">'+icon(ic,17)+label+'</button>'
 return '<div class="seg" role="group" aria-label="用餐方式">'+pick('dine','utensils','堂食')+pick('pack','shopping-bag','打包自取')+'</div>'+(unbound()?'<div class="scan-hint">'+icon('qr-code',17)+scanHint()+'</div>':'')
}
function placeStrip(){
 $('#place-strip').innerHTML='<div class="between"><span id="seat-mode">'+icon(unbound()?'qr-code':kind==='pack'?'shopping-bag':'utensils',19)+'<b>'+(unbound()?scanHint():kind==='pack'?'打包自取':'堂食')+'</b></span><div class="mode-picks">'+(kind==='pack'?'<button data-action="dine">改堂食</button>':'<button data-action="pack">打包自取</button>')+'</div></div>'
}
function rows(){
 return cart.map((i,index)=>{
  const warn=issue(i)
  const delay=dish(i.id)?.wait
  return '<div class="mini-row"><div class="between"><b>'+esc(i.name)+(delay?' <span class="meal-wait">等补料</span>':'')+'</b><b>'+cost(i.price*i.qty)+'</b></div><div class="between"><span class="item-note">'+esc(i.opts.join('、')||'标准份')+'</span>'+stepper(i.qty,index)+'</div>'+(warn?'<div class="between stale"><span>'+esc(warn)+'</span><button class="btn sm warn" data-action="update" data-index="'+index+'">'+(latest(i)?'确认变更':'移除')+'</button></div>':'')+'</div>'
 }).join('')
}
function receiptCall(mobile){
 if(!topOrder||['done','cancelled'].includes(topOrder.stage))return ''
 return '<button class="'+(mobile?'cart-active':'receipt-call')+'" data-action="current">'+icon('receipt',20)+' '+esc(topOrder.code.split('-')[1])+' · '+labelState(topOrder)+'　查看进度 '+icon('arrow-right',16)+'</button>'
}
function renderCart(){
 quantity=count()
 placeStrip()
 if(activeDialog?.mode==='cart')stopReading()
 const invalid=cart.some(i=>issue(i)),pick=quantity?money(mc.payable()):'还没选菜'
 $('#cart-side').innerHTML='<section class="panel"><div class="between identity"><b>我的餐袋</b>'+(quantity?'<button class="muted" data-action="clear">清空</button>':'')+'</div>'+seatHtml()+'<div class="mini">'+(quantity?rows():'<div class="empty">'+icon('shopping-bag',42)+'点几样喜欢的吧</div>')+'</div><div class="sum-line"><span>共 '+quantity+' 份</span><strong class="accent">'+money(mc.payable())+'</strong></div><button class="btn full big" data-action="cart" '+(!quantity?'disabled':'')+'>'+(invalid?'核对变更':'去下单')+icon('arrow-right',18)+'</button></section>'+receiptCall(false)
 $('.bar-wrap').innerHTML=receiptCall(true)+'<div class="cart-bar" id="cart-bar"><button class="grow" data-action="cart"><span class="bag">'+ticketMark+(quantity?'<b>'+quantity+'</b>':'')+'</span><span>'+(quantity?'<strong>'+pick+'</strong>':'选几样喜欢的吧')+'</span></button><button class="btn sun" data-action="'+(quantity?'cart':'ask')+'">'+(quantity?(invalid?'核对变更':'去下单'):'听推荐')+icon('chevron-right',18)+'</button></div>'
 if(activeDialog?.mode==='cart'&&!pending){
  $('#confirm-items').innerHTML=rows()||'<div class="empty">餐袋已清空</div>'
  $('#seat-confirm').innerHTML=seatHtml()
  $('#mc-bag').innerHTML=mc.choose()
  const submit=$('#submit')
  submit.disabled=!quantity||invalid||!site.store.open||unbound()
  submit.textContent=!site.store.open?'暂停接单':invalid?'请先核对变更':unbound()?scanHint():(quantity?money(mc.payable())+'　确认下单':'请选择菜品')
 }
}
function openCart(){
 if(!quantity)return toast('还没选菜')
 const d=changeDialog('核对订单','<div class="stack"><div class="stack" id="seat-confirm"></div><div class="between"><b>已选菜品</b><button class="btn sm alt" id="read-bag">'+icon('volume-2',17)+'听订单</button></div><div id="confirm-items"></div><div id="mc-bag"></div><textarea maxlength="60" id="guest-note" aria-label="口味备注" rows="2" placeholder="口味备注，如少葱、酱料分装">'+esc(note)+'</textarea><div class="note">'+(site.demo?'演练店，不扣款。':'在店内结账。')+'仅写口味，请勿填写个人信息。</div><button id="submit" class="btn full big">确认下单</button></div>','cart')
 $('#mc-bag').onclick=mc.bagClick
 mc.refresh().catch(()=>{})
 $('#guest-note').oninput=e=>{note=e.target.value;write('note',note)}
 $('#read-bag').onclick=e=>busy(e.currentTarget,async()=>{
  if(!cart.length||cart.some(i=>issue(i)))return toast('请先核对餐袋')
  stopReading()
  const version=JSON.stringify(cart),reply=await api('/api/bag-reading',{items:cart,...mc.membership()})
  if(d.el.open&&version===JSON.stringify(cart)&&!pending&&reply.total===mc.payable())speak(reply.speech,reply.reading)
 })
 $('#submit').onclick=()=>sendOrder(d)
 renderCart()
}
async function sendOrder(d,wait=false){
 if(pending)return
 if(unbound())return toast(scanHint())
 if(cart.some(i=>issue(i)))return renderCart()
 if(!wait&&cart.some(i=>dish(i.id)?.wait)){
  if(!await confirmBox('餐袋里有菜在等补料，暂时无法确定出餐时间。愿意等再下单。','愿意等，下单')||!d.el.open)return
  wait=true
 }
 stopReading();pending=true
 const payload={kind,seat:kind==='pack'?'':seat,note,items:cart,total:mc.payable(),...mc.membership()}
 if(kind==='dine'&&spot!==null)Object.assign(payload,{spot,binding})
 const key=read('pendingKey',null)||makeKey()
 write('pendingKey',key)
 d.el.querySelector('#submit').disabled=true; d.el.querySelector('#submit').textContent='正在下单…'
 try{
  const {order}=await api('/api/orders',{...payload,key,wait})
  complete(order,key,d)
 }catch(e){
  let saved
  try{saved=await api('/api/track',{key})}catch{}
  if(saved){complete(saved.order,key,d);return}
  if(e.status)write('pendingKey',null)
  if(!wait&&e.status===409&&e.message.startsWith('需要等补料')){
   if(await confirmBox('这单的菜或加料需要等，暂时无法确定出餐时间。','愿意等，下单')&&d.el.open){
    pending=false
    return await sendOrder(d,true)
   }
   return
  }
  await refresh();await mc.refresh().catch(()=>{});toast(e.message)
 }finally{pending=false;renderCart()}
}
function complete(order,key,d){
 receipts=[{code:order.code,key,created:order.created},...receipts.filter(x=>x.key!==key)].slice(0,12)
 write('receipts',receipts);write('pendingKey',null);cart=[];note='';write('note','');topOrder=order;d?.close();mc.clear();syncCart();track(key,order)
}
function labelState(o){return o.wait?'正在等补料':({new:o.seen?'后厨已收单':'等待后厨',cooking:'正在制作',ready:'可以取餐',done:'已取餐',cancelled:'已取消'})[o.stage]}
function tracking(o){
 const steps=['new','cooking','ready','done'],step=steps.indexOf(o.stage)
 return '<div class="stack"><div class="track-header"><b>'+labelState(o)+'</b><strong>'+esc(o.code.split('-')[1])+'</strong><span>'+(o.kind==='pack'?'打包自取':'堂食')+'</span></div>'+(step>=0?'<div class="track-list">'+['下单','制作','出餐','取餐'].map((label,i)=>'<div class="'+(i<step?'done':i===step?'current':'')+'">'+icon(['receipt','chef-hat','bell','check'][i],34)+label+'</div>').join('')+'</div>':'')+
  (o.wait?'<div class="wait-dish"><b>已为你保留顺序</b><p>补好后这里会自动更新。想换菜，请把取餐号给前台看。</p></div>':'')+
  '<div class="between note"><span>'+time(o.created,true)+' 下单</span><span>'+(o.seen?time(o.seen)+' 后厨收单':o.stage==='cancelled'?'订单关闭':'等待后厨查看')+'</span></div>'+
  o.items.map(i=>'<div class="between"><span>'+esc(i.name)+' × '+i.qty+'<small>'+esc(i.opts.join('、'))+'</small></span><b>'+money(i.price*i.qty)+'</b></div>').join('')+(o.note?'<p class="note">备注　'+esc(o.note)+'</p>':'')+lineReward(o)+'<div class="between check-summary"><span>'+(o.stage==='cancelled'?'已取消':o.paid?'已结清':'到店结账')+'</span><strong>'+money(o.total)+'</strong></div>'+(o.refunded?'<p>已登记退款 '+money(o.refunded)+'</p>':'')+(o.loyalty?'<button class="btn" data-action="card">我的面卡</button>':'')+'<button class="btn alt" data-action="back">返回菜单</button></div>'
}
function track(key,o){
 const d=changeDialog('取餐进度',o?tracking(o):'正在查询…','track')
 let sig=''
 const fetchData=async()=>{
  if(!d.el.open)return
  try{
   const {order}=await api('/api/track',{key})
   if(!d.el.open)return
   const cur=JSON.stringify(order)
   if(sig!==cur){sig=cur;d.el.querySelector('.modal-body').innerHTML=tracking(order)}
   if(key===receipts[0]?.key){topOrder=order;renderCart()}
   if(!['done','cancelled'].includes(order.stage))setTimeout(fetchData,2000)
  }catch(e){if(e.status===404)d.el.querySelector('.modal-body').textContent=e.message;else setTimeout(fetchData,4500)}
 }
 fetchData()
}
async function latestOrder(){
 const key=read('pendingKey',null)
 if(key&&site&&!pending&&!activeDialog?.el?.open&&!document.hidden){
  try{
   const result=await api('/api/track',{key})
   if(!pending&&key===read('pendingKey',null)&&!activeDialog?.el?.open){complete(result.order,key,null);return}
  }catch{}
 }
 if(!receipts.length||activeDialog?.mode==='track'||document.hidden)return
 try{const r=await api('/api/track',{key:receipts[0].key});topOrder=r.order;if(site)renderCart()}catch{}
}
function history(){
 const d=changeDialog('我的订单','<div class="stack">'+(receipts.length?receipts.map((item,i)=>'<button class="between check-summary" data-action="track" data-index="'+i+'"><b>'+esc(item.code)+'</b><span class="muted">'+time(item.created,true)+' '+icon('chevron-right')+'</span></button>').join(''):'<div class="empty">'+icon('receipt',37)+'这台设备还没有订单</div>')+'</div>','history')
}
async function addPlan(plan,d){
 if(pending||!d.el.open||!site.store.open)return toast('暂停接单')
 if(plan.alternate&&!await confirmBox('点名的菜暂时配不齐。确认选用上面的替代搭配吗？','选这套'))return
 if(cart.length&&!await confirmBox('餐袋已有 '+cost(subtotal())+'，再加这套共 '+cost(subtotal()+plan.total)+'。保留原菜品并加入吗？','一起加入'))return
 if(!d.el.open||pending)return
 if(cart.some(i=>issue(i)))return openCart()
 const source=cart.slice(),draft=cart.map(it=>({...it}))
 for(const line of plan.lines){
  const m=dish(line.id)
  const opts=(line.opts||[]).slice().sort(),extras=opts.map(n=>m?.opts.find(x=>x.name===n))
  if(!m||m.version!==line.version||m.soldout||extras.some(x=>!x)||m.price+extras.reduce((v,o)=>v+o.price,0)!==line.price)return toast('菜单有变，请重新搭配')
  const fresh={id:m.id,name:m.name,qty:line.qty,price:line.price,version:m.version,opts}
  const old=draft.find(it=>sku(it)===sku(fresh))
  if(old)old.qty+=line.qty
  else draft.push(fresh)
  const sum=draft.filter(it=>it.id===line.id).reduce((a,r)=>a+r.qty,0)
  if(m.stock>=0&&sum>m.stock)return toast(m.name+' 库存不足')
 }
 if(draft.some(i=>i.qty>99)||draft.length>60||draft.reduce((a,r)=>a+r.qty,0)>150)return toast('数量较多，请联系店员')
 const amount=rows=>rows.reduce((sum,r)=>sum+r.price*r.qty,0)
 if(amount(draft)!==amount(source)+plan.total)return toast('请重新搭配')
 cart=draft;syncCart();openCart()
}
function ask(start=false,initial=''){
 const options=['招牌面多少钱','不辣的面','20 元以内搭配','喝点什么','整桌花 100 元','10 人每人一碗炸酱面']
 const d=changeDialog('问问店家','<div class="stack ask-stack"><p class="word">几位吃，想花多少钱？</p><div class="row">'+options.map(t=>'<button class="ask-choice">'+t+'</button>').join('')+'</div><form class="ask-form"><input maxlength="960" required placeholder="比如，4 个人一共 100 元" aria-label="想吃什么"><button class="btn" type="submit">问问</button></form><div class="between ask-voice"><button class="btn alt sm" id="talk-menu">'+icon('audio-lines',18)+'语音问</button><button class="muted" id="pick-audio">选录音</button><input hidden type="file" id="ask-audio" accept="audio/*,.m4a,.wav"></div><div class="stack" id="answer" aria-live="polite"></div></div>','ask')
 const get=s=>d.el.querySelector(s)
 const field=get('.ask-form input'),answer=get('#answer'),voice=get('#talk-menu'),file=get('#ask-audio')
 let recording=null,waiting=false,context=null
 function lock(on,mic=false){
  waiting=on
  d.el.querySelectorAll('.ask-stack button, .ask-stack input').forEach(b=>b.disabled=on&&!(mic&&b===voice))
  if(!on){voice.innerHTML=icon('audio-lines',18)+'语音问';voice.classList.remove('listening')}
 }
 function err(e){
  if(!d.el.open)return
  recording?.stop(true);recording=null;lock(false)
  answer.textContent=e.message.replace('改用文字记账','直接输入问题')
 }
 async function search(text,audio=false,people){
  const v=text.trim()
  if(!v||waiting||!d.el.open)return
  stopReading();field.value=v;lock(true)
  answer.textContent='正在按你的口味搭配…'
  try{
   const r=await api('/api/ask',{question:v,people,context:guestCare.check?{check:true}:context})
   if(r.context?.check)guestCare.check=true
   if(!d.el.open)return
   const plan=r.plan
   context=r.context
   const cards=r.items.map(i=>{
    const row=plan?.lines.find(it=>it.id===i.id)
    const label=row?' × '+row.qty+row.unit+(row.opts?.length?' · '+row.opts.join('、'):''):''
    return '<button class="suggestion" data-action="details" data-id="'+i.id+'">'+picture(i.image,i.name,i.ai)+'<span class="grow"><strong>'+esc(i.name+label)+'</strong><span class="note">'+esc(row?'每'+row.unit+' '+cost(row.price):i.desc)+'</span><b class="price">'+cost((row?.price||i.price)*(row?.qty||1))+'</b></span>'+icon('chevron-right')+'</button>'
   }).join('')
   const qty=plan?.people?'<form class="recount"><label for="party-size">用餐人数</label><input id="party-size" inputmode="numeric" type="number" step="1" min="1" max="99" required value="'+plan.people+'"><button class="btn alt sm">重算</button></form>':''
   const sum=plan?'<div class="between plan-confirm"><b>合计 '+cost(plan.total)+'</b>'+(site.store.open?'<button class="btn" id="add-plan">'+(plan.alternate?'选替代餐':'整套加入')+'</button>':'<b>暂停接单</b>')+'</div>':''
   const source=r.assisted?(r.engine==='claude'?'Claude · 门店核价':'Astra 高档 · 门店核价'):({disconnected:'未连接 Astra · 门店直答',paused:'Astra 已暂停 · 门店直答',unavailable:'Astra 暂不可用 · 门店直答',rejected:'推荐未通过核对 · 门店直答'})[r.source]||'门店直答'
   answer.innerHTML='<div class="between ask-source"><small>'+source+'</small>'+(context?'<button class="btn ghost sm" id="start-over">重新问</button>':'')+'</div><div class="between ask-report"><b>'+esc(r.message)+'</b><button class="btn sm alt" id="read-answer">'+icon('volume-2',17)+'朗读</button></div>'+qty+cards+sum
   if(context)get('#start-over').onclick=()=>{guestCare.reset?.();context=null;stopReading();field.value='';answer.textContent='';field.focus()}
   get('#read-answer').onclick=()=>speak(r.speech,r.reading)
   if(qty)get('.recount').onsubmit=e=>{e.preventDefault();search(v,false,+get('#party-size').value)}
   if(get('#add-plan'))get('#add-plan').onclick=e=>busy(e.currentTarget,()=>addPlan(plan,d))
   if(audio)speak(r.speech,r.reading)
   if(answer.getBoundingClientRect().top>innerHeight*.72)answer.scrollIntoView({block:'start'})
  }catch(e){err(e)}
  finally{lock(false)}
 }
 async function transcribe(blob){
  if(!d.el.open)return
  recording=null;lock(true);voice.textContent='正在识别'
  answer.textContent='正在听你说…'
  try{
   const audio=await decodeClip(blob)
   if(!d.el.open)return
   if(audio.length>860000)throw Error('请用 20 秒以内的录音')
   const res=await api('/api/menu-voice',{audio})
   if(!d.el.open)return
   lock(false);await search(res.text,true)
  }catch(e){err(e)}
 }
 function end(){recording?.stop();recording=null;voice.disabled=true}
 function cancel(){recording?.stop(true);recording=null}
 d.el.addEventListener('close',cancel,{once:true})
 const onHide=()=>{if(document.hidden&&recording)err(Error('已停止录音'))}
 document.addEventListener('visibilitychange',onHide)
 d.el.addEventListener('close',()=>document.removeEventListener('visibilitychange',onHide),{once:true})
 voice.onclick=async()=>{
  if(recording)return end()
  if(waiting)return
  if(!canRecord()){file.click();return}
  stopReading();lock(true);answer.textContent='请只讲人数、口味和预算。'
  try{
   recording=await openRecorder(transcribe,n=>{if(n>=19)return end();voice.textContent='说好了 · '+n+' 秒'},err)
   if(!d.el.open||document.hidden){cancel();lock(false);return}
   lock(true,true);voice.textContent='说好了';voice.classList.add('listening')
  }catch(e){err(e)}
 }
 get('#pick-audio').onclick=()=>file.click()
 file.onchange=()=>{const blob=file.files[0];file.value='';if(blob&&!waiting){stopReading();transcribe(blob)}}
 get('.ask-form').onsubmit=e=>{e.preventDefault();search(field.value)}
 d.el.querySelectorAll('.ask-choice').forEach(b=>b.onclick=()=>{context=null;search(b.textContent)})
 if(initial)search(initial)
 else if(start)search('今天有什么推荐',true)
}
function big(){
 document.body.classList.toggle('bigtype',read('big',false))
 const on=document.body.classList.contains('bigtype')
 $('#big').setAttribute('aria-pressed',String(on));$('#big').innerHTML=icon('type',17)+(on?'标准字':'大字')
}
$('#big').onclick=()=>{write('big',!read('big',false));big()}
$('#search-btn').onclick=()=>{const area=$('#search-area');area.hidden=!area.hidden;if(!area.hidden)area.firstElementChild.focus();else{query='';area.firstElementChild.value='';renderMenu()}}
$('#search-area input').oninput=e=>{query=e.target.value.trim();cat=0;renderHeader();renderMenu()}
$('#receipts').onclick=history
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-action]')
 if(!btn||!site||pending)return
 const {action,id,index}=btn.dataset,i=+index
 switch(action){
  case 'cat':cat=+id;$('#cats').querySelectorAll('button').forEach(b=>b.classList.toggle('current',b===btn));renderMenu();if(window.scrollY>$('.menu-nav').offsetTop)window.scrollTo(0,$('.menu-nav').offsetTop);break
  case 'ask':ask(btn.closest('#cart-bar')!==null);break
  case 'dine':case 'pack':kind=action;syncCart();break
  case 'pick-extra':{
   const item=dish(+id)
   if(!item||item.id!==site.feature)break
   const opt=extrasFor(item)[i]
   if(!opt)break
   if(picked.has(opt.name))picked.delete(opt.name);else picked.add(opt.name)
   btn.setAttribute('aria-pressed',String(picked.has(opt.name)))
   btn.closest('.meal').querySelector('.price').innerHTML=featureCost(item)
   break
  }
  case 'add':case 'details':detail(+id);break
  case 'more':case 'minus':
   if(index==='d'){activeDialog.adjust(action==='more'?1:-1);break}
   if(!cart[i])break
   if(action==='more'){
    if(issue(cart[i]))return toast('请先核对变更')
    put({...cart[i],qty:1})
   }else{if(!--cart[i].qty)cart.splice(i,1);syncCart()}
   break
  case 'update':{const n=latest(cart[i]);if(n)cart[i]=n;else cart.splice(i,1);syncCart();break}
  case 'cart':openCart();break
  case 'clear':if(await confirmBox('清空餐袋里的菜品吗？')){cart=[];syncCart()}break
  case 'current':track(receipts[0].key,topOrder);break
  case 'track':track(receipts[i].key);break
  case 'card':mc.open();break
  case 'watch':mc.open(false,+id);break
  case 'back':activeDialog?.close();break
 }
})
async function refresh(){
 const seq=++updateSeq
 try{
  const data=await api('/api/menu'+(spot===null?'':'?spot='+encodeURIComponent(spot)))
  if(seq!==updateSeq||site&&data.ver===site.ver&&JSON.stringify(data.paused)===JSON.stringify(site.paused))return
  picked.clear()
  site=data
  if(first)binding=site.binding
  seat=spot===null&&site.store.tables.includes(preset)?preset:''
  if(first){first=false;big()}
  else{
   if(activeDialog?.mode==='detail')activeDialog.close()
   if(activeDialog?.mode==='ask')activeDialog.close()
   if(cart.some(i=>issue(i)))toast('菜单已更新，请核对餐袋')
  }
  renderHeader();renderMenu();renderCart()
 }catch(e){if(!site)$('#info').innerHTML='<button class="btn" id="retry">重新连接</button>';if($('#retry'))$('#retry').onclick=refresh}
}
await refresh()
const guestBar=document.createElement('div')
guestBar.className='bb-guest-wrap'
$('.ask-band').after(guestBar)
attachBuddy({host:guestBar,after:guestBar,interrupt:stopReading,
 bag:()=>cart.map(({id,qty,opts})=>({id,qty,opts})),action:(a,q)=>{
 if(a.key==='restart'){guestCare.reset?.();ask();return}
 if(a.key==='orders')history()
 if(a.key==='dish'&&site&&dish(a.id))detail(a.id)
 if(a.key==='ask'&&site&&q)ask(false,q)
}})
mc.refresh().catch(()=>{})
if(site&&new URL(location.href).searchParams.get('member')==='1')mc.open()
await latestOrder()
const ev=events()
window.addEventListener('change:availability',async()=>{await refresh();await mc.refresh(true).catch(()=>{})})
window.addEventListener('change:catalog',refresh);window.addEventListener('connected',()=>{refresh();if(read('pendingKey',null))latestOrder()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();latestOrder()}})
setInterval(()=>{if(!document.hidden){refresh();if(topOrder&&!['cancelled','done'].includes(topOrder.stage))latestOrder()}},12000)
