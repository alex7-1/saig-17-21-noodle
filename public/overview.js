import {icon,esc,money,picture,time} from './shared.js'
import {actionMark} from './action-marks.js'

const qty=(n,u)=>Number(n).toLocaleString('zh-CN',{maximumFractionDigits:3})+' '+esc(u)
const stat=(key,n,label)=>'<button class="stat-item" data-plan="'+key+'"><span class="stat-val is-'+key+'">'+n+'</span><span class="stat-lbl">'+label+'</span></button>'
const tools=[['orders','receipt-text','收银'],['kitchen','chef-hat','后厨'],['ledger','notebook-pen','记账'],['reviews','messages-square','评价'],['studio','palette','宣传'],['members','ticket','复购']]
const heading=(label,action)=>'<div class="section-head"><h2 class="section-title">'+label+'</h2>'+action+'</div>'
const headLink=(to,text)=>'<a class="section-link" href="#'+to+'">'+text+icon('chevron-right',14)+'</a>'
const steam=`<div class="steam-layer" aria-hidden="true">
      <svg class="steam-wisp" viewBox="0 0 40 100" fill="none">
        <path d="M20 96 C8 72, 32 52, 18 28 C12 16, 22 8, 20 2" stroke="rgba(255,255,255,0.85)" stroke-width="5" stroke-linecap="round"/>
      </svg>
      <svg class="steam-wisp" viewBox="0 0 40 100" fill="none">
        <path d="M20 96 C32 70, 8 48, 22 24 C28 14, 16 6, 20 2" stroke="rgba(255,255,255,0.85)" stroke-width="5" stroke-linecap="round"/>
      </svg>
      <svg class="steam-wisp" viewBox="0 0 40 100" fill="none">
        <path d="M20 96 C10 74, 30 50, 16 26 C10 14, 24 8, 20 2" stroke="rgba(255,255,255,0.85)" stroke-width="4" stroke-linecap="round"/>
      </svg>
    </div>`
function banner(store,demo,today){
 const hour=(new Date().getUTCHours()+8)%24
 const greet=hour<5?'夜深了':hour<11?'早安':hour<14?'中午好':hour<18?'下午好':'晚上好'
 const date=Number(today.slice(5,7))+'月'+Number(today.slice(-2))+'日'
 return '<header class="hero"><img class="hero-img" src="./counter-bowl.jpg" alt="面馆插图"><div class="hero-scrim"></div>'+steam+
  '<div class="hero-top"><span class="store-status"><span class="status-dot"></span>'+(store.open?'营业中':'暂停接单')+'</span>'+
  '<h2 class="wordmark-pill">'+esc(store.name)+'</h2><span class="demo-pill-top">'+(demo?'演练店':date)+'</span></div>'+
  '<div class="hero-caption"><div><div class="hero-location">'+esc(store.city)+' · '+(demo?date+' · ':'')+esc(store.hours)+'</div><div class="hero-greeting">'+greet+'，掌柜</div></div><span class="ai-tag">图片为 AI 生成</span></div></header>'+
  '<div class="sauce-ribbon-wrap" aria-hidden="true"><img src="./counter-ribbon.webp" alt="" class="sauce-ribbon-img"></div>'
}
function income(s,p){
 const amount=(s.ledger.income/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
 return '<section class="earnings-card" aria-label="今日经营概览"><a href="#ledger"><div class="earnings-label">今日实收</div>'+
  '<div class="earnings-amount"><span class="earnings-yen">¥</span><strong class="earnings-num'+(amount.length>8?' large-sum':'')+'">'+amount+'</strong></div></a>'+
  '<div class="earnings-stats">'+stat('ok',p.can,'单可做')+stat('wait',p.waiting,'单等料')+(p.checks?stat('check',p.checks,'单核对'):'')+'</div></section>'
}
function priority(p,s){
 const gap=p.missing[0],group=p.singles.find(g=>g.count===p.count)
 const title=(group?esc(group.name)+' · ':'')+p.count+' 单待做'
 const stats=p.can+' 单可做'+(p.waiting?' · '+p.waiting+' 单等料':'')+(p.checks?' · '+p.checks+' 单核对':'')
 let main,sub,button
 if(gap){
  main=esc(gap.name)+'缺 '+qty(gap.short,gap.unit)
  sub='现存 '+qty(gap.balance,gap.unit)+' · 待做需 '+qty(gap.required,gap.unit)+(p.missing.length>1?' · 另缺 '+(p.missing.length-1)+' 项':'')
  button='<button class="btn-restock-primary" data-bin="'+gap.id+'">'+actionMark('supply')+'去补料</button>'
 }else if(p.checks){
  main='核对用量';sub='部分用量未填，先核对实物'
  button='<button class="btn-restock-primary" data-plan="check">去核对</button>'
 }else if(p.count){
  main='原料已留';sub=s.cooking+' 单制作中 · '+s.fresh+' 单待接'
  button='<a class="btn-restock-primary" href="#kitchen">看后厨</a>'
 }else if(s.ready||s.unpaid){
  main=s.ready?s.ready+' 单待取餐':s.unpaid+' 单待结账';sub=s.ready?'请核对取餐号':'请核对现场收款'
  button='<a class="btn-restock-primary" href="#orders">看订单</a>'
 }else if(s.ledger.low.length){
  main=s.ledger.low.length+' 项库存偏低';sub=s.ledger.low.map(esc).join('、')
  button='<button class="btn-restock-primary" data-inventory>看库存</button>'
 }else{
  main='暂无待做订单';sub='新单会显示在这里'
  button='<a class="btn-restock-primary" href="#kitchen">看后厨</a>'
 }
 return '<section class="priority-card" aria-label="当班提醒"><div class="priority-head"><span class="priority-title">'+(p.count?title:'当班提醒')+'</span><span class="priority-tag">'+(p.count?stats:'今日 '+s.count+' 单')+'</span></div>'+
  '<div class="shortage-row"><div class="shortage-info"><strong class="shortage-main">'+main+'</strong><span class="shortage-sub">'+sub+'</span></div>'+button+'</div></section>'
}
function queueCard(order,menu){
 const item=order.items[0],dish=menu.find(x=>x.id===item?.id),state=order.prep?.state
 const info=order.items.map(i=>i.qty+' × '+esc(i.name)+(i.opts?.length?'（'+i.opts.map(esc).join('、')+'）':'')).join('、')
 const kind=order.kind==='pack'?'打包':esc(order.seat)+' 桌'
 const label=state==='wait'?'等补料':state==='check'?'核对用量':order.stage==='cooking'?'制作中':'可以做'
 const tone=state==='ok'?'ready':'wait'
 return '<button class="order-card" data-ticket="'+order.id+'">'+(dish?picture(dish.image,dish.name,dish.ai,'order-thumb'):'<span class="order-thumb">'+icon('soup',28)+'</span>')+
  '<span class="order-body"><span class="order-top"><span class="order-id">'+esc(order.code.split('-').at(-1))+' · '+kind+'</span><span class="order-time">'+time(order.created)+'</span></span>'+
  '<span class="order-dish">'+info+'</span><span class="order-foot"><span class="chip-state '+tone+'">'+label+'</span><span class="btn-order-act '+tone+'">看订单</span></span></span></button>'
}
function queue(k,menu,selection){
 const p=k.prep
 const buckets=[['ok','可做',p.can],['wait','等料',p.waiting],['check','核对',p.checks]].filter(([id])=>id!=='check'||p.checks)
 const active=buckets.some(([id])=>id===selection)?selection:(buckets.find(b=>b[2])?.[0]||'ok')
 const [,label,count]=buckets.find(b=>b[0]===active)
 const rows=k.list.filter(o=>o.prep?.state===active).sort((a,b)=>(a.stage===b.stage?a.id-b.id:a.stage==='cooking'?-1:1)).slice(0,3)
 return heading('待做订单',headLink('kitchen','全部 '+p.count+' 单'))+
  '<div class="tab-track" role="group" aria-label="备料状态">'+buckets.map(([id,text,n])=>'<button class="tab-btn '+(active===id?'is-active':'')+'" data-bucket="'+id+'" aria-pressed="'+(active===id)+'">'+text+' '+n+'</button>').join('')+'</div>'+
  '<div class="order-stack">'+(rows.map(o=>queueCard(o,menu)).join('')||(!count?'<p class="queue-empty">暂无'+label+'订单</p>':''))+
  (count>rows.length?'<button class="btn ghost" data-plan="'+active+'">查看全部'+label+'订单</button>':'')+'</div>'
}
function stock(d,p){
 const bins=d.stock.filter(i=>i.balance<=i.warning||p.missing.some(g=>g.id===i.id))
 return '<section>'+heading('低库存'+(bins.length?' <span class="low-dot"></span>':''),'<button data-inventory class="section-link">原料库 '+icon('chevron-right',14)+'</button>')+
  (bins.length?'<div class="stock-row">'+bins.map(i=>{
   const need=p.missing.find(g=>g.id===i.id)
   return '<button class="stock-card" '+(need?'data-bin="'+i.id+'"':'data-inventory')+'><span class="stock-top"><b class="stock-name">'+esc(i.name)+'</b>'+icon('package',18)+'</span><span class="stock-qty">余 '+qty(i.balance,i.unit)+'</span><span class="stock-note">'+(need?'缺 '+qty(need.short,i.unit):'预警 '+qty(i.warning,i.unit))+'</span></button>'
  }).join('')+'</div>':'<div class="queue-empty">暂无低库存提醒</div>')+'</section>'
}
function feedback(s,review){
 const n=s.reviews.bad
 return '<section>'+heading('待处理差评',headLink('reviews','全部评价'))+
  '<div class="review-card"><div class="review-top"><div class="reviewer"><span class="reviewer-avatar">'+icon('messages-square',17)+'</span><div><div class="reviewer-name">'+(review?esc(review.topic||'待核对评价'):'评价处理')+'</div><div class="reviewer-meta">共 '+s.reviews.pending+' 条待处理</div></div></div>'+
  '<span class="review-badge">'+n+' 条差评</span></div>'+(review?'<div class="review-foot"><span class="reviewer-meta">'+(review.ownerCheck?'需店主核对':'请核对回复内容')+'</span><button class="btn-reply" data-review="'+review.id+'">去核对</button></div>':'')+'</div></section>'
}
export function overview(el,ctx){
 let selection,snapshot,lastBanner='',lastBody=''
 el.addEventListener('click',e=>{
  const button=e.target.closest('button')
  if(!button||!snapshot)return
  const b=button.dataset,{k,menu}=snapshot
  if(b.bucket){
   selection=b.bucket
   const target=el.querySelector('.counter-queue')
   target.innerHTML=queue(k,menu,selection)
   target.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
  }else if(b.plan)ctx.go('kitchen',{prep:b.plan})
  else if(b.bin)ctx.go('ledger',{stock:Number(b.bin)})
  else if('inventory' in b)ctx.go('ledger',{inventory:true})
  else if(b.review)ctx.go('reviews',{review:Number(b.review)})
  else if(b.ticket){
   const order=k.list.find(o=>o.id===Number(b.ticket))
   if(order)ctx.openOrder('kitchen',{id:order.id,number:order.code.split('-').at(-1)})
  }
 },{signal:ctx.signal})
 return function draw(s,d,k,shop,review){
  const {menu,store}=shop,p=k.prep
  if(snapshot&&selection&&!p.checks&&selection==='check')selection=undefined
  snapshot={k,menu}
  const top=banner(store,ctx.demo,d.today)
  if(top!==lastBanner){
   el.querySelector('.counter-cover').innerHTML=top
   lastBanner=top
  }
  const main=el.querySelector('.counter-body')
  const next='<div class="counter-live">'+income(s,p)+priority(p,s)+'<section class="counter-queue">'+queue(k,menu,selection)+'</section></div>'+
   '<div class="counter-side">'+stock(d,p)+feedback(s,review)+
   '<section>'+heading('经营工具','<span>'+headLink('codes','点单码')+headLink('menu','管菜单')+'</span>')+
   '<div class="tools-grid">'+tools.map(([to,ic,label])=>'<a class="tool-tile" href="#'+to+'"><span class="tool-icon">'+icon(ic,23)+'</span><span class="tool-label">'+label+'</span></a>').join('')+'</div></section></div>'
  if(lastBody!==next){
   const left=main.querySelector('.stock-row')?.scrollLeft
   main.classList.toggle('refreshed',!!lastBody)
   main.innerHTML=next
   if(left&&main.querySelector('.stock-row'))main.querySelector('.stock-row').scrollLeft=left
   lastBody=next
  }
 }
}
