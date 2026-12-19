import {fail,sensitive,clean,nowDay,number,digest} from './base.js'
import {rateLimit} from 'express-rate-limit'
export function orders(ctx){
 const {db,app,tx,audit,notify,store,menu,only}=ctx
 const team=only('owner','cashier','kitchen'), manager=only('owner','cashier')
 const stepTitles={new:'新订单',cooking:'制作中',ready:'可取餐',done:'已取餐',cancelled:'已取消'}
 const lookup=id=>format(db.prepare('SELECT * FROM orders WHERE id=?').get(id))
 const format=row=>row?{...row,items:JSON.parse(row.items)}:null
 const reminder=db.prepare("SELECT at,action FROM events WHERE oid=? AND action IN('催单','修改订单') ORDER BY id DESC LIMIT 1")
 const pack=(row,kitchen=false,staff=false,plan=null)=>{
  const {nonce,receipt,fingerprint,operator,...o}=row
  if(['new','cooking'].includes(row.stage)){
   const e=reminder.get(row.id)
   if(e?.action==='催单')o.reminded=e.at
   const live=plan||ctx.plan(),ticket=live.tickets.get(row.id)
   o.wait=ticket?.state==='wait'
   if(kitchen||staff){
    o.prep=kitchen?ticket:{state:ticket?.state,single:ticket?.single}
    if(!kitchen&&o.wait&&ticket?.single){
     const alt=live.alternate(ticket.single)
     if(alt&&alt.price<=row.total&&!row.paid&&row.stage==='new')o.swap=alt
    }
   }
  }
  if(!kitchen){
   const loyalty=ctx.members.receipt(row.id)
   if(loyalty)o.loyalty=loyalty
  }
  if(kitchen){delete o.total;delete o.paid;delete o.refunded;o.items=o.items.map(({name,qty,opts,id})=>({name,qty,opts,id}))}
  if(kitchen&&o.kind==='pack'&&['new','cooking'].includes(o.stage))o.packing=ctx.reviews?.packingTips?.()||[]
  return o
 }
 const log=(oid,user,act,detail='')=>db.prepare('INSERT INTO events(oid,at,uid,action,detail) VALUES(?,?,?,?,?)').run(oid,Date.now(),user?.id||0,act,detail)
 const inflight=()=>db.prepare("SELECT count(*) AS n FROM orders WHERE stage IN ('new','cooking','ready')").get().n
 const change=s=>{notify('orders');if(s)ctx.menuChanged();else ctx.refreshSupply()}
 function readNote(note){
  const n=clean(note||'',60)
  if(sensitive.test(n)||/(?:\d[\s-]*){7,}/.test(n))fail(400,'备注请勿填写联系方式或个人信息')
  return n
 }
 function recalc(lines,previous=[]){
  if(!Array.isArray(lines)||lines.length===0||lines.length>60)fail(400,'请选择菜品')
  const data=menu(),counts=new Map()
  const adjust=(id,q)=>counts.set(id,(counts.get(id)||0)+q)
  previous.forEach(i=>adjust(i.id,-i.qty))
  let total=0
  const items=lines.map(line=>{
   const d=data.find(i=>i.id===line?.id)
   if(!d?.active||d.offsale)fail(409,(d?.name||'菜品')+' 暂停供应，请重新选择')
   const qty=number(line.qty,1,99)
   const opts=line.opts||[]
   if(!Array.isArray(opts)||opts.length>10||new Set(opts).size!==opts.length)fail(400,'加料选项重复')
   const matched=opts.map(o=>d.opts.find(m=>m.name===o))
   if(matched.some(x=>!x)||matched.filter(m=>m.group==='size').length>1)fail(409,'规格已变，请重新选择')
   const price=d.price+matched.reduce((n,m)=>n+m.price,0)
   if(price!==line.price||d.version!==line.version)fail(409,d.name+' 已更新，请核对最新价格')
   adjust(d.id,qty); total+=qty*price
   return {id:d.id,qty,name:d.name,price,opts:opts.slice(),version:d.version}
  })
  if(total>5000000||items.reduce((n,i)=>n+i.qty,0)>150)fail(400,'单笔数量或金额过大，请联系店员')
  let stock=false
  for(const [id,count] of counts){
   const d=data.find(x=>x.id===id)
   if(!d||!count||d.stock<0)continue
   if(count>d.stock)fail(409,d.name+' 剩余 '+d.stock+' 份，请调整数量')
   db.prepare('UPDATE dishes SET stock=stock-? WHERE id=?').run(count,id);stock=true
  }
  return {items,total,stock}
 }
 function visibleOrder(b){
  const s=store()
  if(!['dine','pack'].includes(b.kind))fail(400,'请选择堂食或打包')
  let seat=b.seat
  if(b.kind==='dine'&&b.spot!==undefined){
   const spot=ctx.tableSpot(b.spot)
   if(!spot||spot.stamp!==b.binding||seat)fail(409,'请重新扫桌码')
   seat=spot.table
  }
  if(b.kind==='dine'&&!s.tables.includes(seat))fail(400,'请扫桌码')
  return {seat:b.kind==='dine'?seat:'',note:readNote(b.note),kind:b.kind}
 }
 const limiter=rateLimit({windowMs:60000,limit:80,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'订单较多，请稍候再试'}})
 // Also used by a local shop import under one outer database transaction.
 ctx.placeOrder=req=>{
  const b=req.body
  if(!/^[a-zA-Z0-9_-]{32,90}$/.test(b.key||''))fail(400,'请刷新后再试')
  const hash=digest(b.key),fingerprint=digest(JSON.stringify([b.kind,b.seat,b.items,b.total,b.note,...(b.member||b.offer?[b.member,b.offer]:[]),...(b.spot!==undefined?[b.spot,b.binding]:[])]))
   const exists=format(db.prepare('SELECT * FROM orders WHERE nonce=?').get(hash))
   if(exists){
    if(exists.fingerprint!==fingerprint)fail(409,'原订单已收，请查看取餐进度')
    return {order:pack(exists),repeat:true}
   }
   if(!store().open)fail(409,'店家已暂停接单')
   if(inflight()>500)fail(409,'订单繁忙，请联系店员')
   const {seat,kind,note}=visibleOrder(b)
   const {items,total:gross,stock}=recalc(b.items)
   if(!b.wait&&ctx.plan().delays(items))fail(409,'需要等补料，确认愿意等再下单')
   const quote=ctx.members.quote(req,gross),{total}=quote
   if(b.total!==total)fail(409,'金额已变化，请再次确认')
   const ms=Date.now(),day=nowDay(ms),n=db.prepare("SELECT COUNT(*) AS n FROM orders WHERE code LIKE ?").get(day.replaceAll('-','')+'-%').n+1
   const code=day.replaceAll('-','')+'-'+(kind==='dine'?'A':'B')+String(n).padStart(3,'0')
   const oid=db.prepare("INSERT INTO orders (code,nonce,fingerprint,receipt,created,stage,kind,seat,items,total,note) VALUES (?,?,?,?,?,'new',?,?,?,?,?)").run(code,hash,fingerprint,hash,ms,kind,seat,JSON.stringify(items),total,note).lastInsertRowid
   ctx.members.hold(oid,quote)
   log(oid,null,'下单成功',quote.value?'优惠 ¥'+(quote.value/100).toFixed(2):'')
   return {order:pack(lookup(oid)),stock}
 }
 app.post('/api/orders',limiter,(req,res)=>{
  const result=tx(()=>ctx.placeOrder(req))
  if(!result.repeat)change(result.stock)
  res.json({order:result.order,repeat:!!result.repeat})
 })
 app.post('/api/track',(req,res)=>{
  const row=format(db.prepare('SELECT * FROM orders WHERE receipt=?').get(digest(req.body.key)))
  if(!row)fail(404,'没有找到这笔订单')
  res.json({order:pack(row)})
 })
 const startDay=()=>Date.parse(nowDay()+'T00:00:00+08:00')
 function summary(req){
  const o=db.prepare("SELECT COUNT(*) count, COUNT(CASE WHEN stage='new' THEN 1 END) fresh, COUNT(CASE WHEN stage='cooking' THEN 1 END) cooking, COUNT(CASE WHEN stage='ready' THEN 1 END) ready, COUNT(CASE WHEN paid IS NULL AND stage NOT IN('cancelled','done') THEN 1 END) unpaid FROM orders WHERE created>=? OR stage NOT IN('cancelled','done')").get(startDay())
  if(req.user.role==='kitchen')delete o.unpaid
  if(['marketing','prep'].includes(req.user.role))return {}
  const plan=ctx.plan(),prep=plan.summary
  o.supply={waiting:prep.waiting,checks:prep.checks}
  if(req.user.role!=='cashier'&&prep.missing.length)o.supply.first=prep.missing[0]
  o.narration=!!ctx.narratorReady
  o.incoming=db.prepare("SELECT id,kind,seat,code FROM orders WHERE stage='new' ORDER BY id DESC LIMIT 40").all().map(({id,kind,seat,code})=>({id,kind,seat,number:code.split('-')[1],...(plan.tickets.get(id)?.state==='wait'?{wait:true}:{})}))
  const alerts=ctx.reviews?.kitchenTips?.()||[]
  if(req.user.role==='owner'){
   const best=new Map()
   for(const row of db.prepare("SELECT items FROM orders WHERE created>=? AND paid IS NOT NULL AND refunded<total AND stage<>'cancelled'").all(startDay())){
    JSON.parse(row.items).forEach(i=>best.set(i.name,(best.get(i.name)||0)+i.qty))
   }
   return {...o,alerts,ledger:ctx.ledger.summary(),reviews:ctx.reviews?.summary?.()||{},best:[...best.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6)}
  }
  return {...o,alerts}
 }
 app.get('/api/summary',only(),(req,res)=>res.json(summary(req)))
 app.get('/api/orders',team,(req,res)=>{
  let q=clean(req.query.q||'',50),offset=number(Number(req.query.offset||0),0,999999)
  const active=req.query.active==='1'
  const where=[active?"stage NOT IN ('done','cancelled')":'1'],values=[]
  if(q){
   where.push('(instr(code,?)>0 OR seat=? OR instr(items,?)>0)')
   values.push(q.toUpperCase(),q,q)
  }
  if(req.query.day){
   const start=Date.parse(String(req.query.day)+'T00:00:00+08:00')
   if(!Number.isFinite(start))fail(400,'日期不正确')
   where.push('created>=? AND created<?');values.push(start,start+86400000)
  }
  const kitchen=req.user.role==='kitchen'||req.user.role==='owner'&&req.query.kitchen==='1'
  const plan=ctx.plan(),filter=req.query.prep
  const filtered=active&&['ok','wait','check','single'].includes(filter)
  if(filtered){
   const group=Number(req.query.dish)||0
   const ids=[...plan.tickets].filter(([,t])=>(filter==='single'||t.state===filter)&&(!group||group===t.single)).map(([id])=>id)
   where.push('id IN (SELECT value FROM json_each(?))');values.push(JSON.stringify(ids))
  }
  if(active&&['new','cooking','ready'].includes(req.query.stage)){
   where.push('stage=?');values.push(req.query.stage)
  }else if(active&&req.query.stage==='unpaid'&&!kitchen)where.push('paid IS NULL')
  const priority=kitchen&&active&&!filtered&&!q&&plan.summary.waiting>0&&(!req.query.stage||req.query.stage==='all')
  if(priority)values.push(JSON.stringify([...plan.tickets].filter(([,t])=>t.state==='wait').map(([id])=>id)))
  const sort=!active?'id DESC':priority?"CASE WHEN stage='ready' THEN 3 WHEN id IN (SELECT value FROM json_each(?)) THEN 2 WHEN stage='cooking' THEN 0 ELSE 1 END,id":filtered?"CASE stage WHEN 'cooking' THEN 0 ELSE 1 END,id":kitchen?
   "CASE stage WHEN 'new' THEN 0 WHEN 'cooking' THEN 1 ELSE 2 END, CASE WHEN stage='new' THEN -id ELSE id END":
   "CASE WHEN stage='ready' AND paid IS NOT NULL THEN 0 WHEN stage='ready' THEN 1 WHEN stage='new' THEN 2 ELSE 3 END, id DESC"
  const size=active&&req.query.size!=='60'?500:60
  const rows=db.prepare('SELECT * FROM orders WHERE '+where.join(' AND ')+' ORDER BY '+sort+' LIMIT ? OFFSET ?').all(...values,size+1,offset)
  const list=rows.slice(0,size).map(r=>pack(format(r),kitchen,true,plan))
  const prep=active?(kitchen?{...plan.summary}: {waiting:plan.summary.waiting}):undefined
  if(active&&kitchen&&req.user.role==='owner'){
   prep.follow=ctx.reviews.followUp(plan.summary)
   prep.paused=plan.paused
   prep.watch=ctx.members.interest()
  }
  res.json({list,more:rows.length>size,labels:stepTitles,prep,priority})
 })
 app.get('/api/orders/:id/events',manager,(req,res)=>res.json({list:db.prepare('SELECT e.at,e.action,e.detail,s.name FROM events e LEFT JOIN staff s ON s.id=e.uid WHERE oid=? ORDER BY e.id').all(req.params.id)}))
 app.post('/api/seen',only('kitchen','owner'),(req,res)=>{
  const ids=req.body.ids
  if(!Array.isArray(ids)||ids.length>500)fail(400,'请求无效')
  let updated=0
  tx(()=>{for(let id of ids){
   if(!Number.isInteger(id))continue
   if(db.prepare("UPDATE orders SET seen=? WHERE id=? AND seen IS NULL AND stage='new'").run(Date.now(),id).changes){
    log(id,req.user,'后厨收单');updated++
   }
  }})
  if(updated)notify('orders');res.json({updated})
 })
 app.post('/api/orders/:id',team,(req,res)=>{
  const b=req.body,u=req.user
  const {o,stock}=tx(()=>{
   const row=lookup(req.params.id)
   if(!row)fail(404,'订单不存在')
   if(row.revision!==b.revision)fail(409,'订单状态已变化，请刷新')
   const id=row.id,t=Date.now(),update=(q,...values)=>db.prepare('UPDATE orders SET '+q+' WHERE id=?').run(...values,id)
   const manage=['cashier','owner'].includes(u.role),cook=['kitchen','owner'].includes(u.role)
   let title,note='',stock=false
   if(!cook&&['accept','ready'].includes(b.action)||!manage&&!['accept','ready'].includes(b.action))fail(403,'当前岗位无此权限')
   if(['accept','ready'].includes(b.action)&&['new','cooking'].includes(row.stage)){
    const ticket=ctx.plan().tickets.get(id)
    if(ticket?.short.length)fail(409,ticket.short[0].name+' 不够，请先补料或联系前台换菜')
    if(ticket?.unchecked.length&&b.checked!==true)fail(409,'部分用量未登记，请先核对实物')
   }
   switch(b.action){
    case 'accept':
     if(row.stage!=='new')fail(409,'已处理')
     update("stage='cooking',seen=coalesce(seen,?),accepted=?",t,t)
     title='开始制作';break
    case 'ready':
     if(row.stage!=='cooking')fail(409,'请先接单')
     ctx.ledger.onMade(row)
     update("stage='ready',made=?",t)
     title='已出餐';break
    case 'paid':
     if(row.paid||['cancelled','done'].includes(row.stage))fail(409,'无法再次收款')
     if(b.total!==row.total)fail(409,'收款金额需重新确认')
     update('paid=?',t);ctx.ledger.onSale(row)
     title='确认已收款';break
    case 'collect':
     if(row.stage!=='ready'||!row.paid)fail(409,'需先出餐并结清')
     update("stage='done',ended=?",t);title='已取餐';break
    case 'cancel':
     if(!['new','cooking'].includes(row.stage))fail(409,'已出餐，请办理退款')
     note=clean(readNote(b.reason),60,true)
     if(row.paid&&row.total>row.refunded){
      ctx.ledger.onRefund(row,row.total-row.refunded)
      update('refunded=total')
     }
     for(const item of row.items)stock=!!db.prepare('UPDATE dishes SET stock=stock+? WHERE id=? AND stock>=0').run(item.qty,item.id).changes||stock
     update("stage='cancelled',ended=?",t);title=row.paid?'取消并登记退款':'取消订单';break
    case 'refund':{
     if(!row.paid||row.stage==='cancelled'||row.refunded>=row.total)fail(409,'此订单无法退款')
     const delta=number(b.cents,1,row.total-row.refunded)
     note='¥'+(delta/100).toFixed(2)+' '+clean(readNote(b.reason),60,true)
     if(delta+row.refunded===row.total&&!row.made)fail(409,'出餐前全额退请取消订单')
     ctx.ledger.onRefund(row,delta)
     update('refunded=refunded+?',delta);title='登记退款';break
    }
    case 'edit':{
     if(row.stage!=='new'||row.paid)fail(409,'只能修改未付款的新单')
     const v=visibleOrder(b)
     const before=b.swap?ctx.plan():null
     const d=recalc(b.items,row.items)
     if(b.swap){
      const current=before,ticket=current.tickets.get(id)
      const alt=current.alternate(ticket?.single)
      if(ticket?.state!=='wait'||!alt||d.items.length!==1||d.items[0].id!==alt.id||d.items[0].qty!==1||d.items[0].opts.length||b.agreed!==true)fail(409,'供应有变化，请重新和顾客确认')
     }
     const net=ctx.members.revise(row,d.total)
     if(b.total!==net)fail(409,'请再次确认金额')
     stock=d.stock
     update('items=?,total=?,note=?,kind=?,seat=?,seen=NULL',JSON.stringify(d.items),net,v.note,v.kind,v.seat)
     title='修改订单';note=clean(readNote(b.reason),60,true);break
    }
    case 'remind':
     if(!['new','cooking'].includes(row.stage))fail(409,'已出餐或撤销')
     title='催单';break
    case 'printed':title='请求补打';break
    default:fail(400,'操作无效')
   }
   update('revision=revision+1,operator=?',u.id)
   log(id,u,title,note);audit(u,title,row.code)
   const next=lookup(id)
   if(['paid','refund','cancel'].includes(b.action))ctx.members.settle(next)
   return {o:pack(next,u.role==='kitchen'),stock}
  })
  change(stock);notify('ledger');res.json({order:o})
 })
}
