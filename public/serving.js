// Calculations use the ledger's integer thousandths. Menu stock has already reserved pending orders.
export function servings(dish,count=1,extra=null){
 if(!Number.isInteger(count)||count<1||count>99)throw new RangeError('请填 1 至 99 份')
 const base=dish.parts||[],topping=extra?.parts||[]
 const complete=base.length>0&&(!extra||topping.length>0)
 const rows=new Map()
 for(const p of [...base,...topping]){
  const row=rows.get(p.id)||{...p,amount:0}
  row.amount+=p.amount;rows.set(row.id,row)
 }
 const ingredients=[...rows.values()].map(r=>{
  const need=r.amount*count,left=r.balance-need
  return {...r,need,left,short:Math.max(0,-left),capacity:Math.max(0,Math.floor(r.balance/r.amount))}
 })
 const recipeCap=complete?Math.min(...ingredients.map(r=>r.capacity)):null
 const cap=dish.soldout?0:dish.stock>=0?dish.stock:Infinity
 const limit=recipeCap===null?(cap===0?0:null):Math.min(cap,recipeCap)
 return {count,complete,ingredients,limit,total:(dish.price+(extra?.price||0))*count,
  missing:[...(!base.length?[dish.name]:[]),...(extra&&!topping.length?[extra.name]:[])],
  low:ingredients.filter(r=>r.balance<=r.warning||r.capacity<1).map(r=>r.name),
  watch:ingredients.filter(r=>r.left<=r.warning&&r.left>=0).map(r=>r.name),
  short:ingredients.filter(r=>r.short>0),
  menuShort:Number.isFinite(cap)&&cap<count?count-cap:0,
  enough:complete&&limit>=count}
}

export function weigh(board,dish,count,extra,flags={}){
 const demo=board.sample
 const bad=board.bad||board.tasks||(demo&&flags.leak)
 const open=board.open&&!(demo&&flags.closed)
 const batch=demo&&flags.stop?0:board.eligible
 const selected=demo&&flags.short&&dish.id===1?{...dish,parts:dish.parts.map(p=>p.id===2?{...p,balance:84000}:p)}:dish
 const plan=servings(selected,count,extra)
 const other=!plan.enough&&open?board.dishes.filter(d=>d.id!==dish.id&&d.cat===dish.cat&&d.price*count<=plan.total)
  .sort((a,b)=>b.back-a.back||b.qty-a.qty||a.price-b.price).find(d=>servings(d,count).enough):null
 // Only a positively checked dish can become a poster idea. The preview has no send or write paths.
 const promote=!!(open&&!bad&&plan.enough&&dish.back>0&&!plan.watch.length&&!plan.low.length)
 const focus=bad?'care':!open?'counter':!plan.enough||plan.watch.length?'stock':promote?'poster':batch?'card':'counter'
 return {...plan,open,bad:!!bad,batch,promote,focus,other:other?{name:other.name,id:other.id,total:other.price*count}:null}
}
