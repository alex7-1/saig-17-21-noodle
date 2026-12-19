import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'
import {createApp} from '../server.js'
import {secret} from '../server/base.js'

export async function kitchen(t,{screen=false,aiOptions}={}){
 const dir=mkdtempSync(join(tmpdir(),'jc-shift-'))
 const ctx=createApp({dataDir:dir,demo:true,aiOptions})
 const cookies=new Map()
 const svc=createServer((req,res)=>{
  if(screen&&req.method==='GET'&&req.url==='/test-kitchen'){
   res.writeHead(302,{'set-cookie':cookies.get('owner')+'; Path=/; HttpOnly; SameSite=Strict',location:'/staff#kitchen'})
   res.end();return
  }
  ctx.app(req,res)
 })
 svc.listen(0,'127.0.0.1')
 await once(svc,'listening')
 const origin='http://127.0.0.1:'+svc.address().port
 const close=()=>{
  svc.closeAllConnections();svc.close();ctx.dispose()
  if(dirname(dir)===tmpdir())rmSync(dir,{recursive:true,force:true})
 }
 t?.after(close)
 async function request(who,path,body,status=200){
  const res=await fetch(origin+'/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',cookie:cookies.get(who)||''},body:body?JSON.stringify(body):undefined})
  const v=await res.json()
  assert.equal(res.status,status,path+' '+(v.error||''))
  if(res.headers.has('set-cookie'))cookies.set(who,res.headers.get('set-cookie').split(';')[0])
  return v
 }
 const admin=(...args)=>request('owner',...args)
 const credentials=(username,password)=>({username,password})
 await admin('setup',{claim:readFileSync(ctx.access.claimFile,'utf8'),...credentials('owner',secret()+'a3')})
 async function employee(role){
  const login=credentials(role,secret()+'b2')
  await admin('staff',{...login,name:'试班',role})
  await request(role,'login',login)
 }
 const line=(id=1,qty=1,opts=[])=>{
  const d=ctx.menu().find(d=>d.id===id)
  return {id,qty,opts,version:d.version,price:d.price+d.opts.filter(o=>opts.includes(o.name)).reduce((n,o)=>n+o.price,0)}
 }
 const make=(items=[line()],seat='05')=>({key:secret(),items,kind:seat?'dine':'pack',seat,note:'',total:items.reduce((n,x)=>n+x.price*x.qty,0)})
 const count=async(id,balance)=>{
  const s=(await admin('ledger')).stock.find(x=>x.id===id)
  await admin('ledger/stock',{...s,before:s.balance,balance})
 }
 const order=async(items,seat)=>{
  const payload=make(items,seat)
  const {order}=await request('guest','orders',{...payload,wait:true})
  return {order,key:payload.key}
 }
 const ten=async()=>{
  const records=[]
  for(const seat of ['05','01','02','03','04','06','07','08','',''])records.push(await order([line()],seat))
  return records
 }
 const board=(filter='')=>admin('orders?active=1&kitchen=1&size=60'+filter)
 const change=(o,action,flags={},code=200,who='owner')=>request(who,'orders/'+o.id,{action,revision:o.revision,...flags},code).then(v=>v.order)
 const restock=(gap,amount=gap.short,code=200,who='owner')=>request(who,'ledger/replenish',{id:gap.id,stamp:gap.stamp,amount,confirmed:true},code)
 const legacy=async()=>{
  const d=ctx.menu()[0]
  await admin('dishes',{id:d.id,version:d.version,opts:[...d.opts,{name:'加牛肉',price:500}]})
  await order([line(),line(2),line(1,1,['加煎蛋','加牛肉'])],'01')
  await order([line(1,1,['加煎蛋','加面']),line(1,5),line(5,5),line(7,3)],'02')
  await order([line(),line(2),line(6,2)],'')
  await order([line(1,1,['加煎蛋','加牛肉','加面'])],'03')
  await count(1,5000);await count(6,200);await count(2,364)
  return ten()
 }
 return {ctx,origin,request,admin,employee,line,make,count,order,ten,board,change,restock,legacy,close}
}
