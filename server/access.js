import {makePassword,matches,fail,clean,safeText,secret,digest,roles} from './base.js'
import fs from 'node:fs'
import path from 'node:path'
import { rateLimit } from 'express-rate-limit'
import QRCode from 'qrcode'
export function access(ctx){
 const {app,db,tx,dataDir,audit,notify,basePath}=ctx
 const cname=ctx.demo?'jc17_demo':'jc17_store'
 const getCookie=req=>req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cname+'='))?.slice(cname.length+1)
 const cookiePath=(basePath||'')+'/'
 const active=id=>db.prepare('SELECT id,username,name,role FROM staff WHERE id=? AND active=1 AND removed=0').get(id)
 const staffCount=()=>db.prepare("SELECT COUNT(*) AS n FROM staff WHERE role='owner'").get().n
 const claimFile=path.join(dataDir,'private','start.txt')
 if(!staffCount()&&!fs.existsSync(claimFile))fs.writeFileSync(claimFile,secret(),{mode:0o600})
 const issueLink=(uid,ms=900000)=>{
  let key=secret()
  db.prepare('INSERT INTO tickets VALUES(?,?,?)').run(digest(key),uid,Date.now()+ms)
  return key
 }
 const login=(req,res,user)=>{
  const value=secret(),ttl=7*86400000
  db.prepare('DELETE FROM staffsessions WHERE expires<=? OR id=?').run(Date.now(),req.sessionID||'')
  db.prepare('INSERT INTO staffsessions VALUES(?,?,?)').run(digest(value),user.id,Date.now()+ttl)
  res.cookie(cname,value,{maxAge:ttl,secure:!!ctx.secure||req.secure,httpOnly:true,sameSite:'strict',path:cookiePath})
  audit(user,'进入门店')
  res.json({user:active(user.id)})
 }
 const revoke=id=>{
  db.prepare('DELETE FROM staffsessions WHERE uid=?').run(id)
  db.prepare('DELETE FROM tickets WHERE uid=?').run(id)
 }
 const limit=rateLimit({windowMs:900000,limit:18,skipSuccessfulRequests:true,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'尝试次数较多，请稍后再试'}})
 const resolveSession=id=>id?db.prepare('SELECT staff.id,username,name,role FROM staff JOIN staffsessions s ON s.uid=staff.id WHERE s.id=? AND s.expires>? AND active=1 AND removed=0').get(id,Date.now()):undefined
 app.use(['/api','/uploads'],(req,res,next)=>{
  let raw=getCookie(req)
  if(raw){const sid=digest(raw);req.sessionID=sid;req.user=resolveSession(sid)}
  next()
 })
 function only(...allowed){
  return function(req,res,next){
   if(!req.user)return next(Object.assign(new Error(),{publicMessage:'请先登录',status:401}))
   if(allowed.length&&!allowed.includes(req.user.role))return next(Object.assign(new Error(),{publicMessage:'没有此权限',status:403}))
   next()
  }
 }
 ctx.only=only;ctx.resolveSession=resolveSession
 app.get('/api/session',(req,res)=>res.json({user:req.user||null,demo:ctx.demo,setup:!staffCount(),name:ctx.store().name}))
 function validateName(value){
  const name=clean(value,24,true).toLowerCase()
  if(!/^[a-z][a-z0-9_-]{2,23}$/.test(name))fail(400,'账号用字母开头，3 到 24 位')
  return name
 }
 app.post('/api/setup',limit,(req,res)=>{
  if(staffCount())fail(409,'已经开通，请直接登录')
  if(!req.body.claim||digest(req.body.claim)!==digest(fs.readFileSync(claimFile,'utf8').trim()))fail(403,'请使用店主专用开通页')
  let uname=validateName(req.body.username)
  const uid=db.prepare("INSERT INTO staff(username,name,role,hash,changed) VALUES(?,?,'owner',?,?)").run(uname,'店主',makePassword(req.body.password),Date.now()).lastInsertRowid
  fs.rmSync(claimFile,{force:true})
  fs.rmSync(path.join(dataDir,'private','开通店主.html'),{force:true})
  login(req,res,active(uid))
 })
 app.post('/api/login',limit,(req,res)=>{
  const who=clean(req.body.username,32,true)
  let u=db.prepare('SELECT * FROM staff WHERE username=? AND active=1 AND removed=0').get(who)
  const ok=matches(req.body.password,u?.hash||'disabled:')
  if(!ok||!u)fail(401,'账号或密码有误，或已停用')
  login(req,res,u)
 })
 app.post('/api/ticket',limit,(req,res)=>{
  let id=digest(req.body.ticket)
  let item=db.prepare('DELETE FROM tickets WHERE id=? RETURNING *').get(id)
  const u=item&&active(item.uid)
  if(!u||item.expires<Date.now())fail(401,'这张登录码已用过或已过期')
  login(req,res,u)
 })
 app.post('/api/logout',(req,res)=>{
  db.prepare('DELETE FROM staffsessions WHERE id=?').run(req.sessionID||'')
  res.clearCookie(cname,{path:cookiePath});res.json({ok:true})
 })
 app.post('/api/pass',only(),limit,(req,res)=>{
  const u=db.prepare('SELECT * FROM staff WHERE id=?').get(req.user.id)
  if(!matches(req.body.before,u.hash))fail(403,'原密码不正确')
  const h=makePassword(req.body.after)
  tx(()=>{db.prepare('UPDATE staff SET hash=?,changed=? WHERE id=?').run(h,Date.now(),u.id);revoke(u.id);audit(req.user,'更新本人密码')})
  login(req,res,u);notify('access')
 })
 app.get('/api/staff',only('owner'),(req,res)=>res.json({staff:db.prepare('SELECT id,role,name,username,active,changed FROM staff WHERE removed=0 ORDER BY id').all(),roles}))
 app.post('/api/staff',only('owner'),(req,res)=>{
  let {username,name,role,password}=req.body
  if(!['kitchen','cashier','marketing','prep'].includes(role))fail(400,'每店仅一位店主')
  name=safeText(name,18,true);username=validateName(username)
  if(db.prepare('SELECT id FROM staff WHERE username=?').get(username))fail(409,'账号已使用')
  const uid=db.prepare('INSERT INTO staff(username,name,role,hash,changed) VALUES(?,?,?,?,?)').run(username,name,role,makePassword(password),Date.now()).lastInsertRowid
  audit(req.user,'新增'+roles[role],'员工 #'+uid)
  res.json({id:uid})
 })
 app.post('/api/staff/:id',only('owner'),async(req,res)=>{
  const u=db.prepare('SELECT * FROM staff WHERE id=? AND removed=0').get(req.params.id)
  if(!u)fail(404,'账号不存在')
  let {action,role,password,name}=req.body
  if(action==='ticket'){
   if(!u.active)fail(409,'账号已停用')
   audit(req.user,'生成一次登录码','员工 #'+u.id)
   const key=issueLink(u.id,120000)
   const qr=await QRCode.toDataURL(ctx.origin(req)+'/staff#pass='+key,{width:500,margin:4})
   return res.json({qr,expires:120})
  }
  if(u.role==='owner')fail(400,'不可停用或替换店主')
  tx(()=>{
   let op
   if(action==='update'){
    name=safeText(name,18,true)
    if(!['kitchen','cashier','marketing','prep'].includes(role))fail(400,'请选择岗位')
    db.prepare('UPDATE staff SET role=?,name=?,hash=?,changed=? WHERE id=?').run(role,name,password?makePassword(password):u.hash,Date.now(),u.id)
    op='修改账号'
   }else if(action==='disable'||action==='enable'){
    db.prepare('UPDATE staff SET active=?,changed=? WHERE id=?').run(action==='enable'?1:0,Date.now(),u.id)
    op=action==='enable'?'恢复账号':'停用账号'
   }else if(action==='remove'){
    db.prepare("UPDATE staff SET removed=1,active=0,hash='',name='已移除',username=?,changed=? WHERE id=?").run('.gone'+u.id,Date.now(),u.id)
    op='移除账号'
   }else fail(400,'操作无效')
   revoke(u.id);audit(req.user,op,'员工 #'+u.id)
  })
  notify('access');res.json({ok:true})
 })
 app.get('/api/history',only('owner'),(req,res)=>res.json({list:db.prepare('SELECT * FROM history ORDER BY id DESC LIMIT 200').all()}))
 return {claimFile,issueLink,active,revoke}
}
