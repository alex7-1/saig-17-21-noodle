// 一碗江城专用通道，跑在本人电脑上，经反向隧道接收线上门店的受限任务。正文、账号、凭证不写日志。
// 店主任务交给 Claude Opus 5.5（owner，由启动脚本传入 personal-client/claude.cjs 的 createClaude 结果，D-036）。
// 顾客任务用门店开发者余额（developerToken）的 GPT（D-024）。顾客要 Claude 的分支保留但默认关闭（D-038，Anthropic 地区条款）。
import http from 'node:http'
import {timingSafeEqual} from 'node:crypto'
import {ServiceAccess,infer,assertTask,tasks,MODEL,EFFORT,BODY_BYTES,AI_WINDOW,CLAUDE_MODEL,CLAUDE_EFFORT,GUEST_CLAUDE_MS,guestClaudeDaily,guestFree,claudeChecked,claudeIssue,failure,issue} from '../server/astra.js'
// 顾客要 Claude 时，这里再按北京时间每天数一遍（guestDaily，默认 0 即一律回“限额”，网站改走门店余额）。中国大陆的顾客不得打开（D-038）。
const beijingDay=t=>new Date(t+8*3600000).toISOString().slice(0,10)
// 线上门店每页都会问一次状态，所以“能不能连通”只在启动和每 10 分钟查一次（查模型资料，不花额度）。
const RECHECK=10*60*1000
export function modelLink({secret,developerToken,owner,until,record=()=>{},transport=fetch,now=Date.now,guestDaily=guestClaudeDaily()}){
 let guestCount={day:'',n:0}
 if(!/^[a-f0-9]{64}$/.test(secret)||!Number.isSafeInteger(until)||typeof owner?.respond!=='function')throw issue('invalid')
 const known=Buffer.from(secret)
 const developer=()=>{try{const key=developerToken();return /^sk-[\w-]{20,260}$/.test(key)?key:null}catch{return null}}
 const available=()=>now()<until
 let hasKey=!!developer()
 // 店主通道状态：有密钥且最近一次连通检查没失败才算就绪。
 let ownerState={ready:false,reason:'',at:0},checking=null
 async function checkOwner(){
  if(checking)return checking
  checking=(async()=>{
   try{await owner.probe();ownerState={ready:true,reason:'',at:now()}}
   catch(e){ownerState={ready:false,reason:failure(claudeIssue(e)),at:now()}}
   finally{checking=null}
   return ownerState
  })()
  return checking
 }
 const ownerReady=()=>{
  if(!owner.hasKey())return false
  if(now()-ownerState.at>RECHECK)checkOwner().catch(()=>{})
  return ownerState.ready
 }
 const server=http.createServer({requestTimeout:95000,headersTimeout:9000},async(req,res)=>{
  const send=(code,data={})=>{if(res.destroyed||res.writableEnded)return
   res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
  const provided=Buffer.from(req.headers['x-noodle-auth']||'')
  if(provided.length!==known.length||!timingSafeEqual(known,provided)||req.headers.origin)return send(403)
  if(req.method==='GET'&&req.url==='/status'){
   const ready=ownerReady()
   return send(200,{active:available(),developer:hasKey&&available(),plan:ready&&available(),blocked:!ready&&!!ownerState.reason,
    model:MODEL,effort:EFFORT,ownerModel:CLAUDE_MODEL,uncapped:true,until})
  }
  if(req.method!=='POST'||req.url!=='/respond'||!req.headers['content-type']?.startsWith('application/json'))return send(400)
  if(!available())return send(503,{error:'expired'})
  const stop=new AbortController()
  res.once('close',()=>{if(!res.writableEnded)stop.abort()})
  let event=null
  try{
   let n=0,buf=[]
   for await(const part of req){n+=part.length;if(n>BODY_BYTES*2)return send(413);buf.push(part)}
   const data=JSON.parse(Buffer.concat(buf).toString('utf8'))
   const {actor,task,input}=data
   if(Object.keys(data).some(k=>!['model','effort','actor','task','input'].includes(k)))return send(400)
   const claude={model:CLAUDE_MODEL,effort:CLAUDE_EFFORT[task]},gpt={model:MODEL,effort:EFFORT}
   // 店主只用 Claude；顾客可以要 Claude，也可以要门店余额的 GPT（Claude 没接通时网站退回这条）。
   const useClaude=actor==='owner'||actor==='guest'&&data.model===claude.model
   const want=useClaude?claude:gpt
   if(data.model!==want.model||data.effort!==want.effort)return send(400)
   assertTask(actor,task,input)
   if(!available())throw issue('expired')
   if(useClaude){
    const day=beijingDay(now())
    if(actor==='guest'){
     if(guestCount.day!==day)guestCount={day,n:0}
     if(guestCount.n>=guestDaily)return send(429,{error:'limit'})
     guestCount.n++
    }
    event={task,actor,at:now(),ok:false,model:CLAUDE_MODEL}
    let result
    try{result=await owner.respond({task,instruction:tasks[task],input,signal:stop.signal,timeoutMs:actor==='guest'?GUEST_CLAUDE_MS:AI_WINDOW-2000})}
    catch(e){
     if(['badkey','nokey'].includes(e?.reason))ownerState={ready:false,reason:failure(claudeIssue(e)),at:now()}
     // 没花钱的失败退回这次计数。
     if(actor==='guest'&&guestCount.day===day&&guestFree(failure(claudeIssue(e))))guestCount.n=Math.max(0,guestCount.n-1)
     throw claudeIssue(e)
    }
    claudeChecked(result,task)
    event.ok=true;event.effort=result.effort;event.usage=result.usage
    ownerState={ready:true,reason:'',at:now()}
    return send(200,{text:result.text,model:result.model,effort:result.effort})
   }
   const key=developer()
   hasKey=!!key
   const credential=new ServiceAccess('developer',key)
   if(stop.signal.aborted||!available())throw issue('cancelled')
   event={task,actor,at:now(),ok:false,model:MODEL}
   const result=await infer({actor,task,input,credential,signal:stop.signal,transport})
   event.ok=true
   return send(200,result)
  }catch(e){
   const code=failure(e)
   if(event)event.error=code
   return send(code==='limit'?429:code==='invalid'?400:503,{error:code})
  }finally{if(event)try{record({...event,ms:now()-event.at})}catch{}}
 })
 server.checkOwner=checkOwner
 return server
}
