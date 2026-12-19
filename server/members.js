import {rateLimit} from 'express-rate-limit'
import {randomBytes} from 'node:crypto'
import {digest,secret,fail,number} from './base.js'
import {huddle,consult} from './member-crew.js'
import {memberLedger,tag} from './member-ledger.js'
import {memberInbox} from './member-inbox.js'
import {DAY,terms,period,practice,insights,revisit,pairing} from './member-insights.js'

export function members(ctx){
 const {db,app,tx,only,notify,audit}=ctx,owner=only('owner')
 const now=()=>Date.now(),ledger=memberLedger(db),mail=memberInbox(ctx,ledger)
 const consentProof=m=>digest('opt-in:'+m.id+':'+m.stamp)
 const cookie='noodle_mc_'+digest(ctx.basePath+'|'+ctx.dataDir).slice(0,8)
 const session=req=>{
  const v=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1)
  if(/^[A-Za-z0-9_-]{43}$/.test(v||''))return db.prepare('SELECT * FROM x_member WHERE cookie=?').get(digest(v))
 }
 const write=(req,res,value)=>res.cookie(cookie,value,{httpOnly:true,sameSite:'lax',path:(ctx.basePath||'')+'/',secure:!!ctx.secure||req.secure,maxAge:value?365*DAY:0})
 function newPass(){
  const raw=secret()
  return Object.freeze({hash:digest(raw),issue:(req,res)=>write(req,res,raw)})
 }
 function current(req){
  const m=session(req)
  if(!m||req.body.member!==tag(m.id))fail(409,'请重新打开面卡')
  return m
 }
 function view(m){
  if(!m)return {joined:false,terms}
  const menu=ctx.liveMenu(),history=ledger.history(m.id),t=now(),last=history[0]
  return {joined:true,member:tag(m.id),since:m.joined,consent:!!m.consent,proof:m.consent?undefined:consentProof(m),terms,
   ...ledger.wallet(m,t),...ledger.account(m.id),...mail.read(m,menu,t),
   again:revisit(last,menu),tryNew:last?pairing(history,menu):null,
   absent:menu.filter(i=>i.active&&i.soldout).map(({id,name})=>({id,name})).slice(0,20)}
 }
 const limiter=(limit,windowMs=60000)=>rateLimit({windowMs,limit,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'请稍后再试'}})
 app.get('/api/member',(req,res)=>res.json(view(session(req))))
 app.post('/api/member/join',limiter(50),(req,res)=>{
  if(req.body.agree!==true)fail(400,'请自愿选择入会')
  const known=session(req)
  if(known)return res.json(view(known))
  const t=now(),id=secret(),pass=newPass(),month=number(req.body.month??0,0,12)
  tx(()=>{
   db.prepare('INSERT INTO m_card(id,joined) VALUES(?,?)').run(id,t)
   db.prepare('INSERT INTO x_member(id,joined,cookie,month) VALUES(?,?,?,?)').run(id,t,pass.hash,month)
   db.prepare("INSERT INTO x_permission(card,at,allowed,reason) VALUES(?,?,0,'join')").run(id,t)
  })
  pass.issue(req,res);notify('members')
  res.json(view(db.prepare('SELECT * FROM x_member WHERE id=?').get(id)))
 })
 app.post('/api/member/transfer',limiter(8,300000),(req,res)=>{
  if(session(req))fail(409,'当前设备已有面卡')
  const code=String(req.body.code||'').toUpperCase().replace(/[-\s]/g,'')
  const t=now(),pass=newPass()
  const m=tx(()=>{
   const row=db.prepare('SELECT * FROM x_member WHERE transfer=? AND expires>?').get(digest(code),t)
   if(!row||!/^[A-F0-9]{20}$/.test(code))fail(400,'换机码无效或已过期')
   mail.permission(row,false,'transfer',t)
   db.prepare('UPDATE x_member SET cookie=?,transfer=NULL,expires=NULL WHERE id=?').run(pass.hash,row.id)
   return db.prepare('SELECT * FROM x_member WHERE id=?').get(row.id)
  })
  pass.issue(req,res);notify('members');res.json(view(m))
 })
 app.post('/api/member',limiter(90),(req,res)=>{
  const b=req.body,t=now(),m=current(req)
  let code,expires
  tx(()=>{
   switch(b.action){
    case 'birthday':
     if(m.month)fail(409,'生日月已登记')
     db.prepare('UPDATE x_member SET month=? WHERE id=?').run(number(b.month,1,12),m.id);break
    case 'consent':
     if(b.allow===true&&b.proof!==consentProof(m))fail(409,'订阅状态已变化，请重新打开面卡')
     mail.permission(m,b.allow,'card',t);break
    case 'watch':mail.watchDish(m,number(b.dish,0,99999999),ctx.liveMenu(),t);break
    case 'read':mail.mark(m,number(b.id,1,Number.MAX_SAFE_INTEGER),t);break
    case 'code':
     code=randomBytes(10).toString('hex').toUpperCase();expires=t+300000
     db.prepare('UPDATE x_member SET transfer=?,expires=? WHERE id=?').run(digest(code),expires,m.id)
     break
    case 'revoke':db.prepare('UPDATE x_member SET transfer=NULL,expires=NULL WHERE id=?').run(m.id);break
    case 'leave':
     if(b.confirm!==true)fail(400,'请先确认退出会员')
     if(db.prepare("SELECT 1 FROM m_trade WHERE card=? AND phase='hold'").get(m.id))fail(409,'还有待结清订单，请结清或撤单后再试')
     mail.permission(m,false,'leave',t)
     db.prepare('DELETE FROM x_inbox WHERE card=?').run(m.id)
     db.prepare('DELETE FROM x_member WHERE id=?').run(m.id)
     break
    default:fail(400,'操作无效')
   }
  })
  if(b.action==='leave')write(req,res,'')
  if(!['code','revoke','read'].includes(b.action))notify('members')
  res.json({...view(session(req)),code,expires})
 })
 function build(sample,span){
  if(![7,30,90].includes(span))fail(400,'统计范围无效')
  const t=now(),{from,until}=period(t,span)
  const rows=sample?practice(t):ledger.report(from,until),result=insights(rows,t,span)
  const safeMenu=sample?[]:ctx.liveMenu()
  for(const d of result.ranking){
   const item=safeMenu.find(i=>i.id===d.id&&i.active&&i.name===d.name)
   d.available=!!(item&&!item.soldout)
  }
  const batch=sample?null:mail.preview(t).public,crew=huddle(ctx,{...result,sample},batch)
  return {result:{...result,sample,batch,crew:{first:crew.first,leaders:crew.leaders,stamp:crew.stamp},table:crew.table},crew}
 }
 app.get('/api/members/report',owner,(req,res)=>{
  res.json(build(req.query.sample==='1',Number(req.query.span||30)).result)
 })
 app.post('/api/members/consult',owner,async(req,res)=>{
  const {span,stamp}=req.body
  const {crew}=build(false,span)
  if(stamp!==crew.stamp||req.body.sample)fail(409,'经营情况已变化，请刷新')
  let answer
  try{answer=await consult(crew,ctx.askFor(req,res))}catch{}
  if(!ctx.resolveSession(req.sessionID))fail(401,'请重新登录')
  if(build(false,span).crew.stamp!==stamp)fail(409,'经营情况已变，已保留最新岗位意见')
  res.json(answer?{...answer,assisted:true}:{focus:crew.first,tip:crew.leaders.find(l=>l.id===crew.first).text,assisted:false})
 })
 app.post('/api/members/send',owner,(req,res)=>{
  const sent=tx(()=>{
   const count=mail.send(req.body,now())
   audit(req.user,'面卡到店提醒',count+' 张已订阅面卡')
   return count
  })
  notify('members');res.json({sent})
 })
 const quote=(req,gross)=>ledger.quote(session(req),req.body,gross)
 return {...ledger,quote,interest:mail.interest}
}
