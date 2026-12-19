import {nowDay} from './base.js'

export const DAY=86400000
export const dayStart=ms=>Date.parse(nowDay(ms)+'T00:00:00+08:00')
export const terms={
 birthday:{name:'生日券',min:1500,save:500,points:0},
 points:{name:'积分抵扣',min:1000,save:200,points:20}
}
export const period=(time,span)=>({from:dayStart(time)-(span-1)*DAY,until:dayStart(time)+DAY})
// One visit per distinct Beijing day, with a positive paid balance in the reporting window.
export function insights(rows,time,span=30){
 const {from,until}=period(time,span),cards=new Map(),dishes=new Map(),buckets=new Map()
 let income=0,discount=0,paid=0,birthday=0,points=0,earned=0,used=0,repeatIncome=0
 for(let day=from;day<until;day+=DAY)buckets.set(nowDay(day),{day:nowDay(day),heads:new Set(),back:new Set()})
 for(const r of rows.slice().sort((a,b)=>a.paid-b.paid)){
  if(!r.card||!r.paid||r.paid<from||r.paid>=until||r.paid>time||r.stage==='cancelled'||!(r.total>r.refunded))continue
  const day=nowDay(r.paid),net=r.total-r.refunded
  if(!cards.has(r.card))cards.set(r.card,{days:new Set(),n:0,net:0,dishes:new Set()})
  const c=cards.get(r.card),b=buckets.get(day)
  c.days.add(day);c.n++;c.net+=net;b.heads.add(r.card)
  income+=net;paid++;earned+=Math.floor(net/100)
  if(c.days.size>=2){b.back.add(r.card);repeatIncome+=net}
  if(r.offer){discount+=r.value;used+=r.spent;if(r.offer==='birthday')birthday++;else points++}
  for(const item of r.items||[]){
   if(!dishes.has(item.id))dishes.set(item.id,{id:item.id,name:item.name,visits:new Map(),qty:0})
   const d=dishes.get(item.id)
   d.name=item.name;d.qty+=item.qty
   if(!d.visits.has(r.card))d.visits.set(r.card,new Set())
   d.visits.get(r.card).add(day);c.dishes.add(item.id)
  }
 }
 const list=[...cards.values()].map((c,i)=>({label:'街坊 '+String(i+1).padStart(2,'0'),visits:c.days.size,days:[...c.days],orders:c.n,net:c.net})).sort((a,b)=>b.visits-a.visits||b.orders-a.orders)
 const buyers=list.length,back=list.filter(c=>c.visits>=2).length
 const ranking=[...dishes.values()].map(d=>({id:d.id,name:d.name,qty:d.qty,buyers:d.visits.size,back:[...d.visits.values()].filter(s=>s.size>=2).length})).sort((a,b)=>b.back-a.back||b.buyers-a.buyers||b.qty-a.qty)
 return {start:nowDay(from),end:nowDay(time),span,buyers,back,rate:buyers?Math.round(back*1000/buyers)/10:null,
  visits:list.reduce((n,r)=>n+r.visits,0),income,repeatIncome,discount,paid,birthday,points,earned,used,list,ranking:ranking.slice(0,5),
  trend:[...buckets.values()].map(d=>({day:d.day,heads:d.heads.size,back:d.back.size}))}
}

// A rehearsal-only dataset. It never writes to the store or acquires messaging consent.
export function practice(time){
 const base=dayStart(time),rows=[]
 const dish=[{id:1,name:'鱼籽炸酱面',price:1800},{id:2,name:'热干面',price:800},{id:3,name:'牛肉面',price:2200}]
 function add(card,ago,idx=0,offer='',opts={}){
  const i=dish[idx],v=terms[offer]?.save||0
  rows.push({card,paid:Math.min(time,base-ago*DAY+9*3600000+rows.length*60000),stage:'done',total:i.price-v,refunded:0,offer,value:v,spent:terms[offer]?.points||0,items:[{...i,qty:1}],...opts})
 }
 add('a',12);add('a',4,0,'points');add('a',0,2)
 add('b',6,2);add('b',1,2,'birthday')
 add('c',5,0);add('c',5,1)
 add('d',3,1);add('d',2,1,'',{refunded:800})
 add('e',2,0,'',{refunded:200});add('e',0,1,'',{paid:null})
 add('f',0,0,'',{stage:'cancelled'});add('f',31)
 add('',0,2)
 return rows
}

// Recheck names, choices, stock and prices. Never silently turn a custom line into a standard serving.
export function revisit(previous,menu){
 if(!previous)return null
 const lines=[],changes=[],qty=new Map()
 for(const it of previous.items)qty.set(it.id,(qty.get(it.id)||0)+it.qty)
 for(const it of previous.items){
  const d=menu.find(x=>x.id===it.id&&x.active)
  if(!d||d.soldout||d.stock>=0&&qty.get(it.id)>d.stock){changes.push(it.name+(d&&!d.soldout?' 份数不足':' 暂无供应'));continue}
  const opts=it.opts.map(name=>d.opts.find(x=>x.name===name))
  if(d.name!==it.name||opts.some(x=>!x)||opts.filter(x=>x.group==='size').length>1){
   changes.push(it.name+' 有改动，请重新选');continue
  }
  const price=d.price+opts.reduce((n,o)=>n+o.price,0)
  if(price!==it.price)changes.push(it.name+' 从 ¥'+it.price/100+' 调到 ¥'+price/100)
  else if(d.version!==it.version)changes.push(it.name+' 信息有更新')
  lines.push({id:d.id,name:d.name,opts:it.opts,qty:it.qty,price,version:d.version,image:d.image,ai:d.ai})
 }
 const blocked=lines.length!==previous.items.length
 return {lines,changes,blocked,total:lines.reduce((s,i)=>s+i.price*i.qty,0),day:nowDay(previous.paid)}
}

export function pairing(history,menu){
 const known=new Set(history.flatMap(o=>o.items.map(i=>i.id)))
 const base=history[0]?.items.reduce((s,i)=>s+i.qty*i.price,0)||0
 const live=menu.filter(d=>d.active&&!d.soldout&&d.price>0)
 const pool=live.filter(d=>!known.has(d.id)).sort((a,b)=>Math.abs(a.price-base)-Math.abs(b.price-base)||a.id-b.id)
 const pick=pool.find(d=>/(?:面|粉|饭|主食|米线)/.test(d.category+d.name)&&d.price<=base)||pool.find(d=>d.price<=base)
 if(!pick)return null
 const withIt=live.filter(d=>d.category!==pick.category&&d.id!==pick.id&&d.price+pick.price<=base&&/(?:小吃|汤饮|饮品|凉菜|饮料)/.test(d.category)).sort((a,b)=>Number(known.has(b.id))-Number(known.has(a.id))||b.price-a.price)[0]
 const lines=[pick,withIt].filter(Boolean).map(d=>({id:d.id,name:d.name,qty:1,opts:[],price:d.price,version:d.version,image:d.image,ai:d.ai}))
 return {base,lines,total:lines.reduce((s,i)=>s+i.price,0),newDish:pick.name,paired:withIt?.name||''}
}
