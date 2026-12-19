// 只在店主本人控制的电脑运行。敏感内容不出现在浏览器存储、命令参数、日志或线上门店。
import {randomBytes,randomUUID,createHash,timingSafeEqual,verify,createPublicKey} from 'node:crypto'
import {join} from 'node:path'
import fs from 'node:fs'
import {spawnSync} from 'node:child_process'
import {ServiceAccess,MODEL,issue,httpFailure} from '../server/astra.js'
const issuer='https://auth.openai.com',resource='https://api.openai.com/v1'
const initial='dynamic_agent_client',required='chatgpt.tokens.use.direct',ttl=10*60*1000
const entropy=n=>randomBytes(n).toString('base64url')
const scopeOK=s=>typeof s==='string'&&s.split(/\s+/).includes(required)
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
const idOK=v=>typeof v==='string'&&v!==initial&&/^[\w.:-]{1,250}$/.test(v)
function dpapi(buf,save){
 if(process.platform!=='win32')throw issue('unavailable')
 const act=save?'Protect':'Unprotect'
 const cmd="$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;$b=[Convert]::FromBase64String([Console]::In.ReadToEnd());$v=[Security.Cryptography.ProtectedData]::"+act+"($b,[Text.Encoding]::UTF8.GetBytes('NoodleShop.LocalOwner.v1'),[Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::Out.Write([Convert]::ToBase64String($v))"
 const r=spawnSync(join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',cmd],{input:buf.toString('base64'),encoding:'utf8',windowsHide:true,timeout:14000})
 if(r.status!==0||!r.stdout)throw issue('unavailable')
 return Buffer.from(r.stdout,'base64')
}
export function localVault(dir){
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 const file=join(dir,'owner.plan.bin')
 // 非 Windows 不持久化授权资料，避免产生明文令牌。
 let memory=null
 return {
  read(){if(process.platform!=='win32')return memory
   return fs.existsSync(file)?JSON.parse(dpapi(fs.readFileSync(file),false).toString('utf8')):null},
  save(value){
   if(process.platform!=='win32'){memory=structuredClone(value);return}
   const sealed=dpapi(Buffer.from(JSON.stringify(value)),true)
   fs.writeFileSync(file+'.new',sealed,{mode:0o600})
   fs.renameSync(file+'.new',file)
  }
 }
}
export function verifyIdentity(token,keys,clientId,nonce,now=Date.now()){
 try{
  const parts=token.split('.');if(parts.length!==3)throw 0
  const [h,b,s]=parts,parse=p=>JSON.parse(Buffer.from(p,'base64url').toString('utf8'))
  const header=parse(h)
  const k=keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.use||k.use==='sig')&&(!k.alg||k.alg==='RS256'))
  if(!k||header.alg!=='RS256'||!header.kid||!verify('RSA-SHA256',Buffer.from(h+'.'+b),createPublicKey({key:k,format:'jwk'}),Buffer.from(s,'base64url')))throw 0
  const c=parse(b),aud=Array.isArray(c.aud)?c.aud:[c.aud]
  if(c.iss!==issuer||!aud.includes(clientId)||((aud.length>1||c.azp)&&c.azp!==clientId)||!c.sub||typeof c.sub!=='string'||!Number.isFinite(c.exp)||c.exp*1000<=now||c.nbf*1000>now+30000||c.iat*1000>now+30000||(nonce&&!same(c.nonce,nonce)))throw 0
  return c.sub
 }catch{throw issue('auth')}
}
export function planAccount({vault,redirect,transport=fetch,now=Date.now}){
 const callback=new URL(redirect)
 if(callback.protocol!=='http:'||callback.hostname!=='127.0.0.1'||callback.pathname!=='/auth/callback')throw issue('invalid')
 let state=vault.read()||{host:'urn:uuid:'+randomUUID(),records:[],current:null}
 let pending=new Map(),flight=null,epoch=0,discoverCache,blocked=false
 const store=data=>{vault.save(data);state=data}
 const current=()=>state.records.find(r=>r.id===state.current)
 const publicInfo=()=>({ready:!!current()?.access&&!blocked,active:state.current,profiles:state.records.map(({id,label})=>({id,label})),blocked})
 async function req(url,init={}){
  const r=await transport(url,{...init,signal:AbortSignal.timeout(20000),redirect:'error',cache:'no-store'})
  if(!r.ok){await r.body?.cancel().catch(()=>{});throw httpFailure(r.status)}
  return r
 }
 async function discover(){
  if(discoverCache)return discoverCache
  const d=await (await req(issuer+'/.well-known/openid-configuration')).json()
  if(d.issuer!==issuer||d.authorization_endpoint!==issuer+'/api/accounts/authorize'||d.token_endpoint!==issuer+'/api/accounts/oauth/token'||d.jwks_uri!==issuer+'/.well-known/jwks.json'||d.revocation_endpoint!==issuer+'/api/accounts/oauth/revoke')throw issue('auth')
  discoverCache=d;return d
 }
 const keys=async()=> (await (await req((await discover()).jwks_uri)).json()).keys
 const form=async(url,obj)=>req(url,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(obj)})
 async function exchange(fields){
  const payload=new URLSearchParams(fields)
  payload.set('resource',resource)
  return (await form((await discover()).token_endpoint,payload)).json()
 }
 async function start(id,binding){
  const row=state.records.find(r=>r.id===id)
  if(id&&!row||!binding)throw issue('invalid')
  if(!state.saved)store({...state,saved:true})
  const d=await discover()
  for(const [k,v] of pending)if(v.until<=now()||v.binding===binding)pending.delete(k)
  const verifier=entropy(54),nonce=entropy(28),csrf=entropy(32)
  pending.set(csrf,{binding,nonce,verifier,until:now()+ttl,id,epoch})
  const p=new URLSearchParams({client_id:row?.client||initial,ext_agent_host_id:state.host,
   response_type:'code',redirect_uri:redirect,scope:'openid profile email offline_access resource.invoke '+required,resource,
   state:csrf,nonce,code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')})
  if(!row)p.set('agent_name_hint','一碗江城 · 店主助手')
  return d.authorization_endpoint+'?'+p
 }
 async function catalog(access){
  const r=await req(resource+'/models',{headers:{authorization:new ServiceAccess('plan',access).authorization()}})
  const list=(await r.json()).models
  if(!Array.isArray(list)||!list.some(m=>m.slug===MODEL&&m.visibility==='list'))throw issue('model')
 }
 function makeCredentials(v,prev){
  const lifetime=Number(v.expires_in)
  if(typeof v.access_token!=='string'||!v.access_token||!scopeOK(v.scope??prev?.scope)||!Number.isFinite(lifetime)||lifetime<=0||v.token_type&&v.token_type.toLowerCase()!=='bearer')throw issue('auth')
  return {access:v.access_token,refresh:v.refresh_token||prev?.refresh||null,identity:v.id_token||prev?.identity,scope:v.scope??prev?.scope,expires:now()+lifetime*1000}
 }
 async function revoke(r){
  if(!r?.refresh)return true
  const addr=(await discover()).revocation_endpoint
  for(let n=0;n<3;n++)try{
   const fields=new URLSearchParams({client_id:r.client,token_type_hint:'refresh_token'})
   fields.set('token',r.refresh)
   const res=await form(addr,fields)
   await res.body?.cancel().catch(()=>{});return true
  }catch{if(n<2)await new Promise(resolve=>setTimeout(resolve,300*(2**n)))}
  return false
 }
 async function finish(params,binding){
  const csrf=params.get('state'),attempt=pending.get(csrf)
  if(!attempt||!same(attempt.binding,binding)||attempt.until<=now()||attempt.epoch!==epoch)throw issue('auth')
  pending.delete(csrf)
  const old=state.records.find(r=>r.id===attempt.id)
  const code=params.get('code'),client=params.get('client_id')||old?.client
  if(params.has('error')||!code||!idOK(client)||(old&&client!==old.client)||['code','state','client_id'].some(k=>params.getAll(k).length>1))throw issue('auth')
  const v=await exchange({grant_type:'authorization_code',code,code_verifier:attempt.verifier,client_id:client,redirect_uri:redirect})
  const sub=verifyIdentity(v.id_token,await keys(),client,attempt.nonce,now())
  const existing=state.records.find(r=>r.client===client)
  if(existing&&existing.sub!==sub||old&&old.sub!==sub||!scopeOK(v.scope))throw issue('auth')
  const row={...makeCredentials(v),client,sub,id:existing?.id||randomUUID(),label:existing?.label||'店主账户 '+(1+state.records.length),seen:existing?.seen||false}
  try{await catalog(row.access)
   if(attempt.epoch!==epoch)throw issue('auth')
   store({...state,current:row.id,records:[...state.records.filter(r=>r.id!==row.id),row]})
   blocked=false;epoch++;pending.clear()
  }catch(e){if(!existing)await revoke(row).catch(()=>{});throw e}
  return {welcome:!row.seen}
 }
 function seen(){
  if(current()&&!current().seen)store({...state,records:state.records.map(r=>r.id===state.current?{...r,seen:true}:r)})
 }
 async function renew(row){
  const rev=epoch
  if(!row?.refresh)throw issue('auth')
  const fields=new URLSearchParams({grant_type:'refresh_token',client_id:row.client})
  fields.set('refresh_token',row.refresh)
  const v=await exchange(fields)
  if(v.id_token&&verifyIdentity(v.id_token,await keys(),row.client,undefined,now())!==row.sub)throw issue('auth')
  const fresh={...row,...makeCredentials(v,row)}
  if(epoch!==rev||row!==current())throw issue('auth')
  store({...state,records:state.records.map(r=>r===row?fresh:r)})
  return fresh
 }
 async function credential(){
  const rev=epoch
  let r=current()
  if(!r?.access||blocked)throw issue('account')
  if(now()+120000>=r.expires){
   if(!flight)flight=renew(r).finally(()=>{flight=null})
   try{r=await flight}catch(e){if(epoch===rev&&e.aiCode==='auth')blocked=true;throw e}
  }
  if(epoch!==rev||r!==current())throw issue('auth')
  return new ServiceAccess('plan',r.access)
 }
 async function logout(id){
  const r=state.records.find(r=>r.id===id)
  if(!r)return false
  epoch++;pending.clear()
  if(r===current())blocked=true
  if(flight)await flight.catch(()=>{})
  const {client,sub,label,seen}=r
  const stopped=await revoke(r).catch(()=>false)
  store({...state,current:state.current===id?null:state.current,records:state.records.map(x=>x.id===id?{id,client,sub,label,seen}:x)})
  return stopped
 }
 return {start,finish,seen,credential,logout,publicInfo,markInvalid(){blocked=true},discover}
}
