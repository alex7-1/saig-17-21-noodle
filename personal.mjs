// 每台电脑与本人的一个网页会话配对，不接收 ChatGPT 登录凭证。
import { AsyncLocalStorage } from 'node:async_hooks'
import { randomBytes, createHash, randomUUID } from 'node:crypto'
const local=new AsyncLocalStorage()
const hash=x=>createHash('sha256').update(x).digest('hex')
function issueDevice(){const key=randomBytes(32).toString('base64url');return {secret:key}}
const codes=new Map(), workers=new Map(), tabs=new Map(), rates=new Map()
function close(s) {
  if(!s)return
  codes.delete(s.code);workers.delete(s.worker);tabs.delete(s.tab)
  s.job?.finish(null);s.wake?.()
}
function sweep(){
  const now=Date.now()
  for (const s of workers.values()) if(s.end<=now||(!s.tab&&s.until<=now)||(!s.job&&now-s.seen>55000))close(s)
  for(const [k,v] of rates)if(v.until<=now)rates.delete(k)
}
setInterval(sweep,12000).unref()
function current(req){return tabs.get(hash(String(req.headers['x-my-device']||'')))}
export function ready(){const s=local.getStore();return !!s&&s.end>Date.now()&&tabs.get(s.tab)===s}
export function runTask(kind,data,timeout=78000){
  const s=local.getStore()
  if(!ready()||s.job||JSON.stringify(data).length>85000)return null
  return new Promise(resolve=>{
    const id=randomUUID(),timer=setTimeout(()=>finish(null),timeout)
    function finish(v){if(s.job?.id!==id)return;clearTimeout(timer);s.job=null;resolve(v)}
    s.job={id,kind,data,finish,sent:false};s.wake?.()
  })
}
export async function personal(req,res,next){
  const path=req.url.split('?')[0]
  if(!path.startsWith('/personal/'))return local.run(current(req),next)
  const send=(code,v={})=>{if(res.destroyed||res.writableEnded)return;res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(v))}
  try{
    if(req.method!=='POST'||!/^application\/json\b/i.test(req.headers['content-type']||''))return send(400)
    if(req.headers.origin&&req.headers.origin!=='https://'+req.headers.host&&!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.origin))return send(403)
    if(req.headers['sec-fetch-site']==='cross-site')return send(403)
    sweep()
    const op=path.slice(10),key=hash(req.headers['x-my-worker']||'')
    const s=workers.get(key)
    if(op==='start'||op==='bind'){
      const ip=req.headers['x-real-ip']||req.socket.remoteAddress
      const rate=rates.get(ip)||{until:Date.now()+60000,n:0}
      rates.set(ip,rate)
      if(++rate.n>40||rates.size>2000)return send(429)
    }else if(op!=='state'&&op!=='stop'&&!s)return send(401)
    const limit=op==='done'&&s?.job?.kind==='art'?11700000:op==='done'?250000:1024
    let size=0;const parts=[]
    for await(const p of req){if((size+=p.length)>limit)return send(413);parts.push(p)}
    const body=JSON.parse(Buffer.concat(parts).toString('utf8')||'{}')
    const now=Date.now()
    if(op==='start'){
      if(workers.size>=128)return send(429)
      const code=randomBytes(9).toString('hex'),{secret}=issueDevice()
      const a={worker:hash(secret),code:hash(code),seen:now,end:now+21600000,until:now+300000}
      codes.set(a.code,a);workers.set(a.worker,a)
      return send(200,{code,secret})
    }
    if(op==='bind'){
      const a=codes.get(hash(String(body.code||'').replace(/[\s-]/g,'').toLowerCase()))
      if(!a||a.until<=now||a.tab)return send(403)
      close(current(req));codes.delete(a.code)
      const {secret}=issueDevice();a.tab=hash(secret);tabs.set(a.tab,a)
      return send(200,{secret})
    }
    if(op==='state')return send(200,{ready:!!current(req)})
    if(op==='stop'){close(current(req));return send(200)}
    s.seen=now
    if(op==='bye'){close(s);return send(200)}
    if(op==='poll'){
      if(s.wake||s.job?.sent)return send(409)
      if(!s.job)await new Promise(resolve=>{
        const t=setTimeout(wake,14000)
        function wake(){clearTimeout(t);res.off('close',wake);s.wake=null;resolve()}
        s.wake=wake;res.once('close',wake)
      })
      if(!workers.has(key))return send(401)
      if(!s.job)return send(200,{linked:!!s.tab})
      s.job.sent=true
      const {id,kind,data}=s.job
      return send(200,{id,kind,data,linked:true})
    }
    if(op==='done'){
      const j=s.job
      if(!j||!j.sent||j.id!==body.id)return send(409)
      let v=body.value
      if(typeof v!=='string'||(j.kind==='art'?!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v):v.length>48000))v=null
      j.finish(v);return send(200)
    }
    return send(404)
  }catch{return send(400)}
}
