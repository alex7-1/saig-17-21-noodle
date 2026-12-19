import {digest,fail} from './base.js'
import {DAY,revisit} from './member-insights.js'
export function memberInbox(ctx,ledger){
 const {db}=ctx
 db.exec('CREATE TABLE IF NOT EXISTS x_watch (card TEXT PRIMARY KEY,dish INTEGER NOT NULL,at INTEGER NOT NULL)')
 const rules={
  birthday:{label:'生日月',content:'本月有一张生日券。菜品满 15 元可减 5 元，结账前记得选券。'},
  back:{label:'等到开卖',content:'上次想点的菜又有了，打开菜单看看今天的供应吧。'},
  points:{label:'够抵扣了',content:'攒够 20 分啦。下单满 10 元可抵 2 元，和生日券选一种就好。'},
  revisit:{label:'七天未见',content:'想念熟悉的味道了？打开面卡点“老样子”，先看今天的菜和价。'}
 }
 const reveal=(id,t)=>db.prepare("SELECT id,at,rule,content,seen FROM x_inbox WHERE card=? AND hidden=0 AND at>=? ORDER BY at DESC LIMIT 6").all(id,t-30*DAY)
 const watch=db.prepare('SELECT dish FROM x_watch WHERE card=?')
 function permission(m,allow,reason,t){
  if(typeof allow!=='boolean')fail(400,'请选择是否接收到店提醒')
  if(allow!==!!m.consent){
   db.prepare('UPDATE x_member SET consent=?,stamp=stamp+1 WHERE id=?').run(+allow,m.id)
   db.prepare('INSERT INTO x_permission(card,at,allowed,reason) VALUES(?,?,?,?)').run(m.id,t,+allow,reason)
  }
  if(!allow){
   db.prepare("DELETE FROM x_watch WHERE card=?").run(m.id)
   db.prepare('UPDATE x_inbox SET hidden=1 WHERE card=?').run(m.id)
  }
 }
 function watchDish(m,id,menu,t){
  if(!m.consent)fail(409,'先同意在面卡里接收提醒')
  if(!id)return db.prepare('DELETE FROM x_watch WHERE card=?').run(m.id)
  if(!menu.some(x=>x.id===id&&x.active&&x.soldout))fail(409,'菜品状态已变，请刷新菜单')
  db.prepare("INSERT OR REPLACE INTO x_watch(card,dish,at) VALUES (?,?,?)").run(m.id,id,t)
 }
 // Content is recomputed from live facts for each visit and immediately before dispatch.
 function reason(m,rule,menu,t,cache){
  const wallet=()=>cache.wallet??=ledger.wallet(m,t)
  const last=()=>(cache.h??=ledger.history(m.id,1))[0]
  if(rule==='birthday'&&wallet().birthday==='ready')return rules.birthday.content
  if(rule==='points'&&wallet().balance>=20)return rules.points.content
  if(rule==='back'){
   const d=menu.find(x=>x.id===cache.watched&&x.active&&!x.soldout)
   if(d&&(!cache.capacity||cache.capacity(d.id).remaining!==0))return d.name+' 又开卖啦，看看今天的供应吧。'
  }
  if(rule==='revisit'&&last()&&t-last().paid>=7*DAY&&!revisit(last(),menu).blocked&&!ctx.plan().delays(last().items))return rules.revisit.content
  return ''
 }
 function read(m,menu,t){
  if(!m.consent)return {watch:null,messages:[]}
  const cache={watched:watch.get(m.id)?.dish}
  const d=menu.find(x=>x.id===cache.watched&&x.active)
  const messages=reveal(m.id,t).filter(r=>r.rule==='back'?menu.some(i=>i.active&&!i.soldout&&i.name+' 又开卖啦，看看今天的供应吧。'===r.content):reason(m,r.rule,menu,t,cache)===r.content).map(r=>({...r,label:rules[r.rule].label}))
  return {watch:d?{id:d.id,name:d.name,available:!d.soldout&&!!ctx.store().open}:null,messages}
 }
 function mark(m,id,t){
  if(!m.consent)fail(409,'已退订')
  db.prepare('UPDATE x_inbox SET seen=coalesce(seen,?) WHERE id=? AND card=? AND hidden=0').run(t,id,m.id)
 }
 function interest(){
  const amounts=new Map(db.prepare('SELECT w.dish,count(*) AS n FROM x_watch w JOIN x_member x ON x.id=w.card WHERE x.consent=1 GROUP BY w.dish').all().map(row=>[row.dish,row.n]))
  return ctx.liveMenu().filter(d=>d.active&&(d.wait||amounts.has(d.id))).map(d=>({
   id:d.id,name:d.name,watching:amounts.get(d.id)||0,held:d.soldout,wait:d.wait
  }))
 }
 function preview(t){
  const menu=ctx.liveMenu(),open=ctx.store().open
  const audience=db.prepare('SELECT x.id,x.month,x.stamp,w.dish FROM x_member x LEFT JOIN x_watch w ON w.card=x.id WHERE x.consent=1 AND NOT EXISTS(SELECT 1 FROM x_inbox b WHERE b.card=x.id AND b.at>?) ORDER BY w.at,x.id').all(t-7*DAY)
  const jobs=[],summary=Object.entries(rules).map(([id,r])=>({id,...r,count:0}))
  const plan=ctx.plan(),remaining=plan.capacity
  const free=new Map(menu.map(d=>[d.id,d.stock<0?Infinity:d.stock])),reserved=new Map()
  if(open)for(const m of audience){
   const cache={watched:m.dish,capacity:remaining}
   // A waiting customer only asked for this dish. Never substitute a generic invitation.
   if(m.dish&&!menu.some(d=>d.id===m.dish&&d.active&&!d.soldout))continue
   for(const r of summary){
    const body=reason(m,r.id,menu,t,cache)
    if(!body)continue
    if(r.id==='back'){
     const parts=plan.parts(m.dish)
     if(!parts.length||free.get(m.dish)<1||parts.some(p=>(reserved.get(p.id)||0)+p.amount>p.balance))break
     for(const p of parts)reserved.set(p.id,(reserved.get(p.id)||0)+p.amount)
     free.set(m.dish,free.get(m.dish)-1)
    }
    r.count++;jobs.push({card:m.id,stamp:m.stamp,rule:r.id,content:body});break
   }
  }
  const {members,subscribed}=db.prepare('SELECT COUNT(*) members,coalesce(sum(consent),0) subscribed FROM x_member').get()
  const sent=db.prepare('SELECT COUNT(*) n FROM x_inbox WHERE at>?').get(t-7*DAY).n
  return {jobs,public:{members,subscribed,sent,open,eligible:jobs.length,summary,interest:interest(),waiting:plan.summary.waiting,stamp:digest(JSON.stringify(jobs))}}
 }
 function send(body,t){
  if(body?.channel!=='card'||body?.confirm!==true||body?.sample)fail(400,'请确认仅发到订阅者的面卡')
  const batch=preview(t)
  if(!batch.jobs.length||body.stamp!==batch.public.stamp)fail(409,'订阅或权益已变，请重新预览')
  const insert=db.prepare('INSERT INTO x_inbox(card,at,rule,content) SELECT id,?,?,? FROM x_member WHERE id=? AND consent=1 AND stamp=?')
  let count=0
  for(const job of batch.jobs){
   count+=insert.run(t,job.rule,job.content,job.card,job.stamp).changes
   if(job.rule==='back')db.prepare('DELETE FROM x_watch WHERE card=?').run(job.card)
  }
  return count
 }
 return {permission,watchDish,read,mark,preview,send,interest}
}
