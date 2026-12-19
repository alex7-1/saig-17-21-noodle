import express from 'express'
import {personal} from './personal.mjs'
import helmet from 'helmet'
import compression from 'compression'
import { rateLimit } from 'express-rate-limit'
import { icons } from 'lucide'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {ROOT,base,fail} from './server/base.js'
import {access} from './server/access.js'
import {catalog} from './server/catalog.js'
import {members} from './server/members.js'
import {orders} from './server/orders.js'
import {installSupply} from './server/supply.js'
import {buddy} from './server/buddy.js'
import {tuntun} from './server/tuntun.js'
import {install as ledger} from './server/ledger.js'
import {install as reviews} from './server/reviews.js'
import {install as studio} from './server/studio.js'
import {services} from './server/services.js'
import {archives} from './server/archives.js'
process.umask(0o077)
const version='1.0.0'
const sprite=Object.entries(icons).map(([key,nodes])=>{
 const id=key.replace(/([a-z0-9])([A-Z])/g,'$1-$2').replace(/([a-zA-Z])(\d)/g,'$1-$2').toLowerCase()
 return '<symbol viewBox="0 0 24 24" id="'+id+'">'+nodes.map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</symbol>'
}).join('')
export function createApp(config={}){
 const demo=config.demo??(process.env.NOODLE_MODE!=='store')
 const dataDir=path.resolve(config.dataDir||process.env.NOODLE_DATA||path.join(ROOT,'data',demo?'demo':'store'))
 const app=express(),rootUrl=(config.origin||process.env.NOODLE_ORIGIN||'').replace(/\/$/,'')
 const basePath=rootUrl?new URL(rootUrl).pathname.replace(/\/$/,''):''
 const secure=rootUrl.startsWith('https:')
 const ctx={...base(dataDir,demo),app,basePath,secure,version,aiOptions:config.aiOptions}
 ctx.origin=req=>rootUrl==='https://js-sfhy.com/saig/17'&&req.headers.host==='mianguan17.jidingding.cn'?'https://mianguan17.jidingding.cn/saig/17':rootUrl||'http://'+req.headers.host
 app.disable('x-powered-by');app.disable('etag')
 if(config.proxy||process.env.NOODLE_PROXY==='1')app.set('trust proxy','loopback')
 const streams=new Set()
 ctx.notify=topic=>{for(const stream of streams){
  if(stream.staff){
   if(!ctx.resolveSession(stream.sid)){stream.res.end('data: access\n\n');streams.delete(stream);continue}
   if(['reviews','ledger','members'].includes(topic)&&stream.role!=='owner')continue
  }else if(!['catalog','availability'].includes(topic))continue
  stream.res.write('data: '+topic+'\n\n')
 }}
 app.use(helmet({contentSecurityPolicy:{useDefaults:true,directives:{'default-src':["'self'"],'img-src':["'self'",'data:','blob:'],'worker-src':["'self'",'blob:'],'media-src':["'self'",'blob:','data:'],'frame-ancestors':["'none'"],'upgrade-insecure-requests':null}},strictTransportSecurity:false,crossOriginEmbedderPolicy:false,crossOriginOpenerPolicy:false,referrerPolicy:{policy:'no-referrer'}}))
 app.use(compression({filter:(req,res)=>!req.path.includes('/events')&&compression.filter(req,res)}))
 app.use((req,res,next)=>{
  res.set('Cache-Control','no-store');res.set('X-Robots-Tag','noindex, nofollow')
  if(!rootUrl&&!/^(localhost|127\.0\.0\.1|\[::1\]|(?:\d{1,3}\.){3}\d{1,3})(:\d{1,5})?$/.test(req.headers.host||''))return next(Object.assign(Error(),{status:400,publicMessage:'请从门店码进入'}))
  if(!['GET','HEAD'].includes(req.method)){
   const origin=req.headers.origin
   if(origin&&origin!==new URL(ctx.origin(req)).origin||req.headers['sec-fetch-site']==='cross-site')fail(403,'请从本店页面操作')
   if(!req.is(['application/json','application/octet-stream','audio/*']))fail(415,'请求格式不符')
  }
  next()
 })
 app.use(personal)
 app.get('/health',(req,res)=>res.json({ready:ctx.db.prepare('SELECT 1 AS ok').get().ok===1,version,release:'r28kid',demo}))
 app.use('/api',rateLimit({windowMs:60000,limit:1600,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'请稍后重试'}}))
 app.use(express.json({limit:'12mb',strict:true}))
 app.use((req,res,next)=>{if(!req.body)req.body={};next()})
 ctx.access=access(ctx)
 const connect=staff=>(req,res)=>{
  if(streams.size>512)fail(503,'请稍后连接')
  res.status(200).set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no','Connection':'keep-alive'})
  res.flushHeaders();res.write('retry: 3000\n: connected\n\n')
  const item={res,staff,sid:req.sessionID,role:req.user?.role}
  streams.add(item);res.on('close',()=>streams.delete(item))
 }
 app.get('/api/events',connect(false));app.get('/api/events/staff',ctx.only(),connect(true))
 const alive=setInterval(()=>{for(const s of streams){
  if(s.staff&&!ctx.resolveSession(s.sid)){s.res.end('data: access\n\n');streams.delete(s)}
  else s.res.write(': ping\n\n')
 }},15000);alive.unref()
 catalog(ctx)
 services(ctx)
 ctx.ledger=ledger(ctx)
 installSupply(ctx)
 ctx.reviews=reviews(ctx)
 ctx.studio=studio(ctx)
 ctx.members=members(ctx)
 orders(ctx)
 buddy(ctx);tuntun(ctx)
 archives(ctx)
 app.get('/icons.svg',(req,res)=>res.type('image/svg+xml').set('Cache-Control','public, max-age=86400').send('<svg xmlns="http://www.w3.org/2000/svg">'+sprite+'</svg>'))
 app.get('/staff',(req,res)=>res.sendFile(path.join(ROOT,'public/staff.html')))
 app.get(['/five','/five.html'],(req,res)=>res.redirect('./staff#kitchen'))
 app.get('/api/qr-hint',(req,res)=>res.json({url:ctx.origin(req)+'/',demo}))
 app.use(express.static(path.join(ROOT,'public'),{extensions:['html'],dotfiles:'deny',redirect:false,etag:true,cacheControl:false}))
 app.use((req,res)=>res.status(404).json({error:'页面不存在'}))
 app.use((e,req,res,next)=>{
  if(res.headersSent)return next(e)
  if(e.publicMessage)return res.status(e.status).json({error:e.publicMessage})
  if(e.type==='entity.too.large')return res.status(413).json({error:'文件太大，请缩小或分批上传'})
  if(e.type==='entity.parse.failed')return res.status(400).json({error:'数据格式不正确'})
  console.error('service error',e.name,e.code||'-',e.stack?.split('\n').filter(x=>x.startsWith('    at ')).slice(0,3).join(' '))
  res.status(500).json({error:'没有完成，请稍后重试'})
 })
 ctx.dispose=()=>{clearInterval(alive);for(const s of streams)s.res.end();ctx.clearGuestThreads?.();ctx.stopNarrator?.();ctx.db.close()}
 return ctx
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||18717),host=process.env.HOST||'127.0.0.1',ctx=createApp()
 const srv=ctx.app.listen(port,host,()=>{
  const local=process.env.NOODLE_ORIGIN||'http://127.0.0.1:'+port
  console.log('一碗江城',ctx.demo?'演练店':'门店',local)
  if(!ctx.secure&&fs.existsSync(ctx.access.claimFile)){
   const direct=local+'/staff#setup='+fs.readFileSync(ctx.access.claimFile,'utf8').trim()
   const card=path.join(ctx.dataDir,'private','开通店主.html')
   fs.writeFileSync(card,'<!doctype html><meta charset=utf-8><title>本机开通</title><a style="font:24px sans-serif" href="'+direct+'">开通本机店主</a>')
   console.log('仅店主开通时在本机打开',card)
  }
 })
 function stop(){srv.close(()=>process.exit(0));ctx.dispose();setTimeout(()=>process.exit(0),4000).unref()}
 process.once('SIGINT',stop);process.once('SIGTERM',stop)
}
