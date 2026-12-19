import {api,icon,esc,time,cost,money,modal,toast,busy,confirmBox,label,field} from './shared.js'
import {attachSound,isCalling} from './announcer.js'
import {actionMark} from './action-marks.js'
import {attachBuddy} from './buddy.js'
import {kitchenHead,frontHead,related,ticketNote,consultHere,swapOffer} from './shift.js'
const btn=(key,txt,cl='ghost',ic='')=>'<button data-act="'+key+'" class="btn '+cl+'">'+(actionMark(key)||(ic?icon(ic,16):''))+txt+'</button>'
import {lineReward} from './member-pocket.js'
const items=(o,kitchen=false)=>o.items.map(i=>'<div class="o-line"><div class="grow"><b>'+esc(i.name)+'</b>'+(i.opts.length?'<small>'+esc(i.opts.join('、'))+'</small>':'')+'</div><span class="qty-val">× '+i.qty+'</span>'+(!kitchen?'<span>'+money(i.qty*i.price)+'</span>':'')+'</div>').join('')+(kitchen?'':lineReward(o))
const title=o=>esc(o.code.split('-')[1])+'　'+(o.kind==='pack'?'打包':esc(o.seat)+' 桌')
export async function mount(el,ctx){
 const kitchen=ctx.page==='kitchen'
 const owner=ctx.user.role==='owner'
 let filter=ctx.from?.prep||'',group=ctx.from?.dish||0,prep
 let focus=ctx.takeJump?.(),lastFocus=0,highlightUntil=0
 let active=true,stage='all',q='',day='',seq=0,offset=0,list=[],pageSize=60,queued,modifying=false,showTips=true,seenBusy=false,signature=''
 el.innerHTML='<div class="workboard"><div class="board-top"><button class="btn alt sm" id="call-settings">新单提醒</button><button class="btn ghost sm" id="latest-order">'+icon('arrow-up',16)+'看新单</button></div><div id="k-tips"></div><div class="work-tools"><div class="seg" id="filters">'+(kitchen?[['all','全部'],['new','待接单'],['cooking','制作中'],['ready','待取餐']]:[['all','进行中'],['unpaid','待收款'],['ready','待取餐'],['history','所有订单']]).map(([key,text])=>'<button class="'+(key==='all'?'selected':'')+'" data-filter="'+key+'">'+text+'</button>').join('')+'</div><input aria-label="搜索订单" type="search" id="search-o" placeholder="单号、桌号或菜名">'+(!kitchen?'<input aria-label="按日期筛选" type="date" id="day-o">':'')+'<button class="btn ghost" id="refresh-o" aria-label="刷新订单">'+icon('refresh-cw',17)+'</button></div><div id="order-head" class="between"></div><div id="order-grid" class="order-grid"></div><div id="o-pagination" class="row"></div></div>'
 const find=s=>el.querySelector(s)
 find('#k-tips').insertAdjacentHTML('beforebegin','<div id="sh-top"></div>')
 find('#order-head').insertAdjacentHTML('beforebegin','<div id="sh-filter"></div>')
 const top=find('.board-top')
 const buddy=kitchen?attachBuddy({host:top,after:top,chef:true,owner,signal:ctx.signal,calling:isCalling,action:async a=>{
  if(['new','cooking','ready'].includes(a.key)){find('[data-filter="'+a.key+'"]')?.click();find('#filters')?.scrollIntoView({block:'center'});return}
  try{await shift({dataset:{shift:a.key,dish:a.id,bin:a.id}})}catch(e){toast(e.message)}
 }}):null
 function card(o,labels){
  let action=''
  const due=!o.paid&&o.stage!=='cancelled'&&o.stage!=='done',open=['new','cooking'].includes(o.stage)
  if(kitchen){
   if(o.stage==='new')action=btn('accept','接单制作','main-act','chef-hat')
   if(o.stage==='cooking')action=btn('ready','确认出餐','main-act','check')
   if(o.wait)action=owner?btn('supply','去补料','warn','package-plus'):'<span class="pill amber">等待补料</span>'
   if(o.stage==='ready')action='<span class="note">等待前台取餐</span>'
  }else{
   if(o.swap)action+=btn('swap','商量换菜','alt','repeat-2')
   if(due)action+=btn('paid','确认收款 '+money(o.total),'main-act','check')
   if(o.paid&&o.stage==='ready')action+=btn('collect','确认取餐','main-act','package-check')
   if(o.stage==='new'&&!o.paid)action+=btn('edit','改单')
   if(open)action+=btn('remind','催单','alt')+btn('cancel','取消单','warn')
   if(o.paid&&o.total>o.refunded)action+=btn('refund','退款','warn')
   action+=btn('events','记录')+btn('print','补打','ghost','printer')
  }
  return '<article class="panel o-card '+o.stage+(kitchen?' kitchen':'')+'" data-order="'+o.id+'"><div class="between o-head"><strong>'+title(o)+'</strong><span class="pill '+({new:'red',cooking:'amber',cancelled:'gray',done:'gray'}[o.stage]||'')+'">'+labels[o.stage]+'</span></div>'+
  '<div class="between"><small>'+time(o.created,true)+' 下单</small><small>'+(o.seen?'后厨收到 · '+time(o.seen):open?'待后厨查看':'')+'</small></div>'+
  (o.reminded?'<div class="o-note" role="status">'+icon('bell-ring',18)+' <b>前台催单</b> · '+time(o.reminded,true)+'</div>':'')+
  (kitchen&&o.packing?.length?'<div class="o-note"><b>打包检查</b>'+o.packing.map(rule=>'<div>'+esc(rule)+'</div>').join('')+'</div>':'')+
  '<div class="o-items">'+items(o,kitchen)+'</div>'+ticketNote(o,kitchen)+(o.note?'<p class="o-note">'+esc(o.note)+'</p>':'')+
  (!kitchen?'<div class="between"><span class="note">'+(o.paid?'已结清':'未结账')+(o.refunded?' · 已退 '+money(o.refunded):'')+'</span><b class="order-total">'+money(o.total-o.refunded)+'</b></div>':'')+
  '<div class="o-actions">'+action+'</div></article>'
 }
 async function load(force=false){
  const serial=++seq
  const params=new URLSearchParams({active:active?'1':'0',q,day,stage,offset:String(offset),size:String(pageSize),kitchen:kitchen?'1':'0'})
  if(filter){params.set('prep',filter);if(group)params.set('dish',String(group))}
  const [r,tips]=await Promise.all([api('/api/orders?'+params),kitchen?api('/api/summary'):null])
  if(ctx.signal.aborted||serial!==seq)return
  list=r.list;prep=r.prep
  buddy?.update(prep)
  if(!list.length&&offset>0){offset=Math.max(0,offset-pageSize);return load(true)}
  const hash=JSON.stringify([r,tips?.alerts,stage,active,offset,filter,group])
  if(force||hash!==signature){
   signature=hash
   const label={ok:'可以做',wait:'等补料',check:'核对用量',single:'单点'}[filter]
   const dishName=group?prep?.singles?.find(x=>x.id===group)?.name:''
   find('#sh-filter').innerHTML=filter?'<div class="between sh-filter"><b>'+esc(dishName?dishName+' · ':'')+label+' · 先到先做</b><button class="btn ghost sm" data-shift="clear">看全部 '+icon('x',15)+'</button></div>':''
   find('#sh-top').innerHTML=kitchen?kitchenHead(prep,owner)+(owner?related(prep):''):frontHead(prep)
   if(kitchen){
    find('#k-tips').innerHTML=(tips?.alerts||[]).map(it=>'<div class="between action-alert"><span>'+icon('triangle-alert',18)+' <b>检查提醒</b> · '+esc(it.text)+'</span>'+btn('tip-'+it.id,'检查完成','sm')+'</div>').join('')
   }
   const shown=list.filter(o=>stage==='all'||stage==='history'||(stage==='unpaid'&&!o.paid)||stage===o.stage)
   find('#order-head').innerHTML='<b>'+(active?(kitchen?'待接 '+tips.fresh+' · 制作 '+tips.cooking+' · 待取 '+tips.ready:'本页 '+shown.length+' 单'):'第 '+(offset/pageSize+1)+' 页')+'</b><span class="note">'+(filter?'本页 '+shown.length+' 单':r.priority?'等料单靠后':kitchen?'新单在前':'现场收款后再确认')+(ctx.demo?' · 演练记录':'')+'</span>'
   find('#order-grid').innerHTML=shown.length?shown.map(o=>card(o,r.labels)).join(''):'<section class="panel empty span2">'+icon(kitchen?'chef-hat':'receipt-text',42)+'<h3>'+(active?'暂无待办订单':'没有找到订单')+'</h3><p class="note">'+(q||day?'试试其他条件':'新单会自动出现')+'</p></section>'
   find('#o-pagination').innerHTML=(offset?btn('prev','上一页'):'')+(r.more?btn('next','下一页'):'')
   if(lastFocus&&Date.now()<highlightUntil)find('[data-order="'+lastFocus+'"]')?.classList.add('located')
   if(focus){
    const target=focus.id?find('[data-order="'+focus.id+'"]'):find('.o-card.new')
    if(target){
     lastFocus=+target.dataset.order;highlightUntil=Date.now()+4500
     target.classList.add('located');target.scrollIntoView({block:'center',behavior:'smooth'})
    }else if(focus.id&&!q&&focus.number){
     q=focus.number;find('#search-o').value=q;schedule();return
    }else toast(focus.id?'该单已处理，请查看历史订单':'暂无待接订单')
    focus=null
   }
  }
  if(kitchen&&!seenBusy){
   const ids=list.filter(o=>!o.seen&&o.stage==='new').map(o=>o.id)
   if(ids.length){
    seenBusy=true
    try{await api('/api/seen',{ids})}finally{seenBusy=false}
   }
  }
 }
 function schedule(){clearTimeout(queued);queued=setTimeout(()=>{if(!ctx.signal.aborted)load().catch(e=>toast(e.message))},70)}
 async function perform(o,action,data={}){
  if(modifying)return
  modifying=true
  try{
   const val=await api('/api/orders/'+o.id,{revision:o.revision,action,...data})
   await load();return val
  }finally{modifying=false}
 }
 function moneyForm(o,action){
  const refund=action==='refund',already=o.paid&&action==='cancel'
  const d=modal((refund?'登记退款':'取消订单')+' · '+o.code.split('-')[1],
   '<form class="stack"><p>'+(refund?'最多可退 '+money(o.total-o.refunded):already?'取消后将登记退回 '+money(o.total-o.refunded):'取消后停止制作，归还预留份数。')+'</p>'+
   (refund?label('退款金额（元）',field('amount',((o.total-o.refunded)/100).toFixed(2),'type="number" inputmode="decimal" min=".01" step=".01" required max="'+(o.total-o.refunded)/100+'"')):'')+
   label('原因',field('reason','','maxlength="60" placeholder="顾客取消或其他原因" required'))+
   (refund||already?'<label class="switchline"><input type="checkbox" required>'+(ctx.demo?'演练退款，不扣款':'已在收款渠道退款')+'</label>':'')+'<button class="btn danger" type="submit">'+(refund?'登记退款':'确认取消')+'</button></form>')
  d.el.querySelector('form').onsubmit=e=>{
   e.preventDefault()
   const vals=Object.fromEntries(new FormData(e.target));if(refund)vals.cents=Math.round(Number(vals.amount)*100)
   busy(e.target.querySelector('button'),async()=>{await perform(o,action,vals);d.close();toast('已更新')})
  }
 }
 async function edit(o){
  const {menu,store}=await ctx.refresh()
  let rows=structuredClone(o.items),sum=o.total
  const d=modal('修改订单','<form class="stack"><div id="edit-items" class="stack"></div><div class="row"><select aria-label="加菜" class="grow" id="append">'+menu.filter(m=>m.active&&!m.soldout).map(m=>'<option value="'+m.id+'">'+esc(m.name)+' · '+cost(m.price)+'</option>').join('')+'</select><button class="btn alt" id="add-item" type="button">加菜</button></div>'+
  label('桌号或打包','<select name="seat"><option value="">打包</option>'+store.tables.map(s=>'<option '+(s===o.seat?'selected':'')+' value="'+esc(s)+'">'+esc(s)+' 桌</option>').join('')+'</select>')+
  label('口味备注',field('note',o.note,'maxlength="60"'))+label('修改原因',field('reason','','required maxlength="60"'))+'<p class="note">按当前菜单重新计价，请先和顾客核对。</p><button id="save-edit" type="submit" class="btn"></button></form>')
  const g=s=>d.el.querySelector(s)
  function draw(){
   sum=0;let stale=false
   g('#edit-items').innerHTML=rows.map((i,n)=>{
    const m=menu.find(x=>x.id===i.id&&x.active&&!x.offsale)
    const opts=i.opts.map(name=>m?.opts.find(x=>x.name===name))
    const bad=!m||opts.some(x=>!x)
    stale||=bad
    if(!bad){i.name=m.name;i.version=m.version;i.price=m.price+opts.reduce((s,v)=>s+v.price,0);sum+=i.price*i.qty}
    return '<div class="between"><div class="grow">'+esc(i.name)+' · '+cost(i.price)+'<small class="ellip">'+esc(i.opts.join('、'))+(bad?' 已下架，需移除':'')+'</small></div><div class="edit-quantity"><button class="icon-btn" type="button" data-sub="'+n+'">'+icon('minus',17)+'</button>'+i.qty+'<button type="button" class="icon-btn" data-inc="'+n+'">'+icon('plus',17)+'</button></div></div>'
   }).join('')
   const min=o.loyalty?.offer==='birthday'?1500:o.loyalty?.offer==='points'?1000:0
   const short=sum<min
   sum-=o.loyalty?.value||0
   g('#save-edit').textContent=short?'用券需满 '+cost(min):'确认修改 '+money(sum)+(min?' · 已减 '+cost(o.loyalty.value):'')
   g('#save-edit').disabled=short||stale||!rows.length
  }
  d.el.addEventListener('click',e=>{
   const t=e.target.closest('button')
   if(!t)return
   if(t.id==='add-item'){
    const m=menu.find(m=>m.id===+g('#append').value)
    if(m)rows.push({id:m.id,name:m.name,qty:1,opts:[],version:m.version,price:m.price});draw()
   }
   if(t.dataset.inc!==undefined){rows[+t.dataset.inc].qty++;draw()}
   if(t.dataset.sub!==undefined){const idx=+t.dataset.sub;if(--rows[idx].qty===0)rows.splice(idx,1);draw()}
  })
  g('form').onsubmit=e=>{
   e.preventDefault();const data=Object.fromEntries(new FormData(e.target))
   busy(g('#save-edit'),async()=>{await perform(o,'edit',{...data,kind:data.seat?'dine':'pack',total:sum,items:rows});d.close();toast('已通知后厨')})
  }
  draw()
 }
 async function handle(t){
  const action=t.dataset.act
  if(action==='prev'||action==='next'){offset+=action==='prev'?-pageSize:pageSize;await load();window.scrollTo(0,0);return}
  if(action.startsWith('tip-')){await api('/api/reviews/tasks/'+action.slice(4)+'/done',{});await load();return toast('已请店主复查')}
  const o=list.find(i=>i.id===+t.closest('[data-order]')?.dataset.order)
  if(!o)return
  if(action==='supply')return ctx.go('ledger',{stock:o.prep.short[0]?.id})
  if(action==='swap')return swapOffer(o,perform)
  if(action==='cancel'||action==='refund'){moneyForm(o,action);return}
  if(action==='edit')return edit(o)
  if(action==='events'){
   const a=await api('/api/orders/'+o.id+'/events')
   return modal('订单记录','<div class="stack"><b>'+esc(o.code)+'</b><ul class="ticket-steps">'+a.list.map(l=>'<li><small>'+time(l.at,true)+'</small><b>'+esc(l.action)+'</b><span>'+esc(l.name||'顾客')+'</span><small>'+esc(l.detail)+'</small></li>').join('')+'</ul></div>')
  }
  if(action==='print'){
   const d=modal('打印小票','<div class="stack"><h2>'+esc(ctx.store.name)+'</h2><b>'+title(o)+'</b><small>'+time(o.created,true)+'</small>'+items(o)+'<p>'+esc(o.note)+'</p><b>'+money(o.total)+'　'+(o.paid?'已结清':'待付款')+'</b>'+(o.refunded?'<p>已登记退款 '+money(o.refunded)+'</p>':'')+(o.stage==='cancelled'?'<b>已取消</b>':'')+'<button class="btn no-print">打印</button></div>')
   d.el.querySelector('.no-print').onclick=async()=>{document.body.classList.add('ticket-only');try{window.print()}finally{document.body.classList.remove('ticket-only')}d.close();await perform(o,'printed').catch(e=>toast(e.message))}
   return
  }
  if(action==='paid'&&!await confirmBox((o.wait?'还在等料，请先和顾客确认。':'')+(ctx.demo?'演练登记，不发起支付。':'请核对实际收款。')+o.code.split('-')[1]+' 已收 '+money(o.total)+' 吗？','已收款'))return
  if(['accept','ready'].includes(action)&&o.prep?.unchecked?.length&&!await confirmBox(o.prep.unchecked.map(v=>v.option||v.name).join('、')+' 未填用量，系统无法核算这部分。实物已核对吗？','已核对'))return
  await perform(o,action,{total:o.total,checked:!!o.prep?.unchecked?.length})
  toast(({accept:'已接单',ready:'已通知取餐',collect:'已完成',paid:'已入账',remind:'催单已发出'})[action]||'已更新')
 }
 async function shift(t){
  const k=t.dataset.shift
  if(k==='request'){
   const gap=prep.missing.find(s=>s.id===Number(t.dataset.bin))
   if(!gap)return load(true)
   await api('/api/supply/request',{id:gap.id,stamp:gap.stamp})
   toast('已记到店主的备料单')
   return load(true)
  }
  if(k==='advice')return consultHere(ctx)
  if(k==='supply')return ctx.go('ledger',{stock:Number(t.dataset.bin)||prep.missing[0]?.id})
  if(k==='counter')return ctx.go('orders',{prep:'wait'})
  if(k==='review')return ctx.go('reviews',{review:prep.follow?.id})
  if(k==='poster')return ctx.go('studio',{paused:prep.paused[0]?.id})
  if(k==='member')return ctx.go('members',{watch:true})
  filter=k==='clear'?'':k
  group=Number(t.dataset.dish)||0
  stage='all';active=true;offset=0;q='';day=''
  find('#search-o').value=''
  if(find('#day-o'))find('#day-o').value=''
  el.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('selected',x.dataset.filter==='all'))
  await load(true)
  if(!ctx.signal.aborted)find('#sh-filter').scrollIntoView({block:'start',behavior:'smooth'})
 }
 el.onclick=e=>{
  const t=e.target.closest('button')
  if(!t)return
  if(t.dataset.shift)return busy(t,()=>shift(t))
  if(t.dataset.filter){
   filter='';group=0
   stage=t.dataset.filter;active=stage!=='history';offset=0
   el.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('selected',x===t))
   if(active){day='';if(find('#day-o'))find('#day-o').value=''}
   schedule()
  }else if(t.id==='refresh-o')busy(t,()=>load(true))
  else if(t.dataset.act)busy(t,async()=>{try{await handle(t)}finally{schedule()}})
 }
 function jumpTo(o){
  focus=o||{};stage='all';active=true;offset=0;q='';day='';signature='';group=0;filter=''
  find('#search-o').value=''
  if(find('#day-o'))find('#day-o').value=''
  el.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('selected',x.dataset.filter==='all'))
  schedule()
 }
 attachSound(el)
 find('#latest-order').onclick=async()=>{
  try{
   const r=await api('/api/summary')
   if(!ctx.signal.aborted)jumpTo(r.incoming?.[0])
  }catch(e){toast(e.message)}
 }
 window.addEventListener('locate-order',e=>jumpTo(ctx.takeJump?.()||e.detail),{signal:ctx.signal})
 find('#search-o').oninput=e=>{q=e.target.value.trim();offset=0;schedule()}
 if(!kitchen)find('#day-o').onchange=e=>{day=e.target.value;offset=0;if(day)find('[data-filter=history]').click();schedule()}
 for(const t of ['change:orders','change:kitchen','change:supply','change:members','change:reviews','connected'])window.addEventListener(t,schedule,{signal:ctx.signal})
 await load()
 const poll=setInterval(()=>{if(!document.hidden)schedule()},5000)
 return ()=>{clearTimeout(queued);clearInterval(poll)}
}
