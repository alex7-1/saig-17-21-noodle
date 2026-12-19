// Quantities are in the ledger's integer thousandths. No stock moves here.
// Reserve earlier tickets first, including toppings. Only onMade actually consumes stock.
import {digest} from './base.js'

export function ingredients(db){
 const all=q=>db.prepare(q).all()
 const bins=new Map(all('SELECT * FROM l_stock').map(x=>[x.id,{...x,pending:0,waiting:0}]))
 const recipes=new Map()
 function add(key,row){
  if(!recipes.has(key))recipes.set(key,[])
  if(bins.has(row.stockId))recipes.get(key).push(row)
 }
 for(const r of all('SELECT * FROM l_recipe WHERE amount>0'))add(r.menuId,r)
 for(const r of all('SELECT * FROM l_extra_recipe WHERE amount>0'))add(r.menuId+':'+r.optionName,r)
 function measure(items){
  const need=new Map(),unknown=new Map()
  for(const item of items){
   for(const option of ['',...new Set(item.opts||[])]){
    const key=option?item.id+':'+option:item.id
    const parts=recipes.get(key)
    if(!parts?.length)unknown.set(key,{id:item.id,name:item.name,option})
    for(const part of parts||[])need.set(part.stockId,(need.get(part.stockId)||0)+part.amount*item.qty)
   }
  }
  return {need,unknown:[...unknown.values()]}
 }
 function parts(key){
  return (recipes.get(key)||[]).map(r=>{
   const s=bins.get(r.stockId)
   return {id:s.id,name:s.name,unit:s.unit,balance:s.balance-s.pending,warning:s.warning,pending:s.pending,amount:r.amount}
  })
 }
 return {bins,measure,parts}
}

const scaled=n=>n/1000
const portion=(need,bin)=>({id:bin.id,name:bin.name,unit:bin.unit,amount:scaled(need)})
export function makePlan(ctx){
 const {bins,measure,parts}=ingredients(ctx.db)
 const queue=ctx.db.prepare("SELECT id,items,kind,stage,created,code FROM orders WHERE stage IN ('new','cooking') AND made IS NULL ORDER BY CASE stage WHEN 'cooking' THEN 0 ELSE 1 END,id").all()
 const tickets=new Map(),groups=new Map(),unknown=new Map()
 let waiting=0,checks=0,packing=0
 for(const row of queue){
  const items=JSON.parse(row.items)
  const {need,unknown:unchecked}=measure(items),short=[]
  const plain=items.length===1&&items[0].qty===1&&!items[0].opts?.length
  const single=plain?items[0]:null
  const group=single?(groups.get(single.id)||{id:single.id,name:single.name,count:0,waiting:0,checks:0,first:[],materials:new Map()}):null
  if(group){groups.set(group.id,group);group.count++}
  for(const [id,n] of need){
   const s=bins.get(id),free=Math.max(0,s.balance-s.pending)
   if(n>free){short.push(portion(n-free,s));s.waiting++}
   if(group){
    const p=group.materials.get(id)||{id,amount:n,need:0,short:0}
    p.need+=n;p.short+=Math.max(0,n-free);group.materials.set(id,p)
   }
   s.pending+=n
  }
  for(const v of unchecked){
   const key=v.id+':'+v.option
   unknown.set(key,{...v,count:(unknown.get(key)?.count||0)+1})
  }
  const state=short.length?'wait':unchecked.length?'check':'ok'
  if(state==='wait'){waiting++;if(group)group.waiting++}
  if(state==='check'){checks++;if(group)group.checks++}
  if(row.kind==='pack')packing++
  if(group&&state==='ok'&&group.first.length<3)group.first.push(row.code.split('-').at(-1))
  tickets.set(row.id,{state,short,unchecked,single:single?.id||0})
 }
 const requests=ctx.meta('supplyRequests',{})
 const missing=[...bins.values()].filter(s=>s.pending>0&&s.balance<s.pending).map(s=>({
  id:s.id,name:s.name,unit:s.unit,balance:scaled(s.balance),required:scaled(s.pending),
  short:scaled(s.pending-s.balance),waiting:s.waiting,
  stamp:digest(JSON.stringify([s.id,s.balance,s.pending,s.waiting,s.unit]))
 })).sort((a,b)=>b.waiting-a.waiting||a.id-b.id)
 for(const gap of missing){
  if(requests[gap.id]?.stamp===gap.stamp)gap.requested=requests[gap.id].at
 }
 // A batch is an actual set of one-portion, unmodified orders for the same dish.
 // Mixed tickets keep their own place and are never silently counted as single bowls.
 const singles=[...groups.values()].map(({materials,...g})=>{
  const bottleneck=[...materials.values()].filter(p=>p.short>0).sort((a,b)=>b.short/b.amount-a.short/a.amount)[0]
  let gap=null
  if(bottleneck){
   const {id,amount,need,short}=bottleneck,s=bins.get(id)
   gap={...portion(amount,s),available:scaled(need-short),required:scaled(need),short:scaled(short),
    elsewhere:scaled(Math.max(0,Math.min(s.pending,s.balance)-(need-short)))}
  }
  return {...g,can:g.count-g.waiting-g.checks,gap}
 }).sort((a,b)=>b.waiting-a.waiting||b.count-a.count||a.id-b.id)
 const summary={count:queue.length,can:queue.length-waiting-checks,checks,waiting,packing,missing,unknown:[...unknown.values()],singles}
 function capacity(id){
  const list=parts(id)
  const remaining=list.length?Math.max(0,Math.min(...list.map(s=>Math.floor(s.balance/s.amount)))):null
  return {known:!!list.length,remaining,low:list.filter(s=>s.balance<=s.warning||s.balance<s.amount).map(s=>s.name)}
 }
 function delays(items){
  const {need}=measure(items)
  return [...need].some(([id,n])=>bins.get(id).balance-bins.get(id).pending<n)
 }
 const menu=ctx.menu()
 const atHand=(d,n=1)=>!!d?.active&&!d.soldout&&(d.stock<0||d.stock>=n)&&(capacity(d.id).remaining??0)>=n
 function alternate(id,n=1){
  const dish=menu.find(x=>x.id===id)
  if(!dish)return null
  const choices=menu.filter(x=>x.id!==id&&x.cat===dish.cat&&x.price<=dish.price&&atHand(x,n))
  const pick=choices.sort((a,b)=>capacity(a.id).low.length-capacity(b.id).low.length||a.price-b.price)[0]
  return pick?{id:pick.id,name:pick.name,price:pick.price}:null
 }
 const paused=menu.filter(d=>d.active&&!d.soldout&&capacity(d.id).remaining===0).map(d=>({id:d.id,name:d.name,alternative:alternate(d.id)}))
 const pausedIds=new Set(paused.map(d=>d.id))
 function dishes(forSuggestion=false){
  return menu.map(d=>{
   const wait=pausedIds.has(d.id),limit=capacity(d.id).remaining
   const entry={...d,wait}
   if(forSuggestion){
    entry.soldout=d.soldout||wait
    if(limit!=null)entry.stock=d.stock<0?limit:Math.min(d.stock,limit)
   }
   return entry
  })
 }
 // Give the kitchen just quantity and reservation figures, never purchase costs or suppliers.
 const stock=()=>Array.from(bins.values(),s=>({id:s.id,name:s.name,unit:s.unit,balance:scaled(s.balance),
  committed:scaled(s.pending),free:scaled(Math.max(0,s.balance-s.pending)),short:scaled(Math.max(0,s.pending-s.balance))}))
 return {parts,capacity,delays,tickets,summary,alternate,paused,dishes,stock}
}

export function installSupply(ctx){
 const changes=ctx.db.prepare('SELECT total_changes() n')
 const version=ctx.db.prepare('PRAGMA data_version')
 let cached,key
 ctx.plan=()=>{
  const current=changes.get().n+':'+version.get().data_version
  // Never reuse an uncommitted reservation after a rollback.
  if(ctx.db.isTransaction)return makePlan(ctx)
  if(current!==key||!cached){cached=makePlan(ctx);key=current}
  return cached
 }
 ctx.liveMenu=()=>ctx.plan().dishes(true)
 let prior=JSON.stringify(ctx.plan().paused)
 ctx.refreshSupply=()=>{
  const next=JSON.stringify(ctx.plan().paused)
  ctx.notify('supply')
  if(prior!==next){prior=next;ctx.notify('availability')}
 }
 ctx.app.post('/api/supply/request',ctx.only('kitchen','owner'),(req,res)=>{
  const {id,stamp}=req.body
  const at=ctx.tx(()=>{
   const gap=ctx.plan().summary.missing.find(x=>x.id===id)
   if(!gap||stamp!==gap.stamp)ctx.fail(409,'缺口已变，请核对新单')
   if(gap.requested)return gap.requested
   const at=Date.now()
   ctx.set('supplyRequests',{...ctx.meta('supplyRequests',{}),[id]:{stamp,at}})
   ctx.audit(req.user,'后厨申请补料',gap.name+' '+gap.short+gap.unit)
   return at
  })
  ctx.notify('supply')
  res.json({at})
 })
}
