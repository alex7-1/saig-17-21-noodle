import {digest,safeText} from './base.js'
import {tasks} from './astra.js'
import {servings} from '../public/serving.js'
import {sampleMenu} from '../public/market-shift.js'
import {ingredients} from './supply.js'

// Adapt the same recipes the ledger uses. Pending kitchen portions have not yet been deducted.
export function capacity(ctx){
 if(ctx.plan){
  const plan=ctx.plan(),find=id=>plan.capacity(id)
  find.parts=plan.parts
  return find
 }
 const {bins,measure,parts}=ingredients(ctx.db)
 for(const row of ctx.db.prepare("SELECT items FROM orders WHERE stage IN ('new','cooking') AND made IS NULL").all()){
  for(const [id,n] of measure(JSON.parse(row.items)).need)bins.get(id).pending+=n
 }
 const find=id=>{
  const p=servings({parts:parts(id),price:0,stock:-1})
  return {known:p.complete,remaining:p.limit,low:p.low}
 }
 find.parts=parts
 return find
}

export function huddle(ctx,report,batch){
 const sample=report.sample,ranking=report.ranking,qty=sample?null:capacity(ctx)
 const dishes=sample?sampleMenu(report):ctx.menu().filter(d=>d.active).map(d=>{
  const rank=ranking.find(r=>r.id===d.id&&r.name===d.name)
  return {id:d.id,name:d.name,price:d.price,cat:d.cat,stock:d.stock,soldout:d.soldout,
   back:rank?.back||0,qty:rank?.qty||0,parts:qty.parts(d.id),
   opts:d.opts.map(o=>({name:o.name,price:o.price,parts:qty.parts(d.id+':'+o.name)}))}
 })
 const picks=ranking.map(d=>{
  const plate=dishes.find(v=>v.id===d.id&&v.name===d.name)
  const p=plate?servings(plate):null
  return {...d,stock:{known:!!p?.complete,remaining:p?.limit??null,low:p?.low||[]}}
 })
 const favorite=picks.find(i=>i.back>0)
 const choice=picks.find(i=>i.back>0&&(sample||i.available)&&i.stock.known&&!i.stock.low.length&&i.stock.remaining>=1)
 const quality=sample?{bad:0}:ctx.reviews.businessSummary()
 const tasksOpen=sample?[]:ctx.reviews.kitchenTips()
 const tips=sample?[]:ctx.reviews.packingTips()
 const watch=tasksOpen[0]?.text||tips[0]||''
 const stockIssue=favorite&&(!favorite.stock.known||favorite.stock.low.length||!sample&&!favorite.available)
 const table={sample,dishes,bad:quality.bad,tasks:tasksOpen.length,open:sample||!!batch.open,eligible:sample?2:batch.eligible}
 const safe=choice&&(!quality.bad&&!tasksOpen.length)&&!sample&&batch.open
 const plan=!sample&&ctx.plan?.(),gap=plan?.summary?.missing?.[0]
 const first=quality.bad||tasksOpen.length?'care':gap||stockIssue?'stock':safe?'poster':batch?.eligible?'card':'counter'
 const leaders=[
  {id:'counter',role:'点单员',number:17,icon:'utensils',label:favorite?'看菜单':'看桌码',target:favorite?'menu':'codes',
   text:favorite?favorite.name+' 有 '+favorite.back+' 人跨天再点，累计卖出 '+favorite.qty+' 份。':'还没有跨天再点同一道菜的记录。先让顾客自愿存下“老样子”。'},
  {id:'stock',role:'备料员',number:18,icon:'package-check',label:'看备料',target:'ledger',
   text:!favorite?'有了复点菜后，按配方核对原料。':!sample&&!favorite.available?favorite.name+' 已停售或换名，先核对菜单。':!favorite.stock.known?'还没有 '+favorite.name+' 的配方，先核对原料。':(favorite.stock.low.length?'注意 '+favorite.stock.low.join('、')+'。':'')+'按配方和菜单限量，扣除待做单后约够 '+favorite.stock.remaining+' 份标准餐。'},
  {id:'care',role:'口碑管家',number:19,icon:'messages-square',label:'看评价',target:'reviews',
   text:(quality.bad?'还有 '+quality.bad+' 条差评待处理。':'导入评价中没有待处理的差评。')+(watch?'后厨注意「'+watch+'」。':'')},
  {id:'poster',role:'宣传员',number:20,icon:'palette',label:safe?'带菜制图':'看宣传',target:'studio',hero:safe?choice.id:null,
   text:sample?'样本仅供试算，不生成本店海报。':quality.bad||tasksOpen.length?'先跟进评价和后厨事项，再决定是否推广。':!batch.open?'店铺休息中，先准备下一次营业。':safe?'可以试做一张 '+choice.name+' 海报。已核对在售状态、复点和配方余量。':'没有同时满足复点、在售和备料条件的菜，暂不选主推。'},
  {id:'card',role:'街坊管家',number:21,icon:'ticket',label:'看提醒',target:'inbox',
   text:sample?'模拟顾客不会收到提醒。':!batch.open?'休息中，暂停到店邀请。':batch.eligible?'有 '+batch.eligible+' 张已订阅面卡符合条件，等店主预览。':'没有需要提醒的面卡。先让街坊安心吃面。'}
 ]
 if(gap){
  const {waiting,count,checks}=plan.summary
  const paused=plan.paused[0],alt=paused?.alternative
  leaders[0].text='有 '+waiting+' 单在等补料。'+(alt?'先问客人是否愿意改点'+alt.name+'，核对差价再改单。':'先告知顾客，再确认是否愿意等。')
  leaders[0].target='orders';leaders[0].label='去收银'
  leaders[1].text='待做 '+count+' 单，'+gap.name+' 需 '+gap.required+gap.unit+'，现存 '+gap.balance+gap.unit+'，还缺 '+gap.short+gap.unit+'。'+(checks?'另有 '+checks+' 单要核对配方。':'')
  leaders[1].label='去补料'
  leaders[2].text+=(tasksOpen.length?'':' 先说明等候原因，不承诺未经核实的取餐时间。')
  if(paused){
   const canSwitch=alt&&batch.open&&!tasksOpen.length&&!quality.bad&&!plan.capacity(alt.id).low.length
   leaders[3].hero=canSwitch?alt.id:null
   leaders[3].label=canSwitch?'换菜制图':'看宣传'
   leaders[3].text=paused.name+' 等补料，暂停主推。'+(canSwitch?'可改推同类的'+alt.name+'。':'请先核对评价和可用原料。')
  }
  const watchers=batch.interest?.filter(x=>x.wait).reduce((n,x)=>n+x.watching,0)||0
  leaders[4].text='有 '+watchers+' 张面卡在等补料。先满足排队订单，有余量再预览提醒。'
 }
 const inputs={天数:report.span,消费人数:report.buyers,复购人数:report.back,建议优先:first,各岗位:leaders.map(({id,role,text})=>({id,role,text}))}
 return {first,leaders,stamp:digest(JSON.stringify(inputs)),inputs,table}
}
export async function consult(crew,ask){
 const out=await ask(tasks.huddle,JSON.stringify(crew.inputs),{task:'huddle'})
 let v
 try{v=JSON.parse(out.replace(/^\s*\x60{3}(?:json)?\s*|\s*\x60{3}\s*$/gi,''))}catch{return null}
 if(!v||v.focus!==crew.first||!crew.leaders.some(x=>x.id===v.focus)||typeof v.tip!=='string')return null
 const tip=safeText(v.tip,170,true)
 // The model has no authority to send, save, change prices, or invent an executable action.
 if(/[￥¥%0-9]|已(?:发|通知|处理|完成|发布)|免单|打折|赠送|优惠|https?:|@/.test(tip))return null
 if(v.focus==='poster'&&!crew.leaders.find(x=>x.id==='poster').hero)return null
 return {focus:v.focus,tip}
}
