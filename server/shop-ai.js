import {ready,runTask} from '../personal.mjs'
import fs from 'node:fs'
import {join} from 'node:path'
import {sensitive,fail} from './base.js'
import {infer,assertTask,tasks,MODEL,MODEL_LABEL,EFFORT,LINK_PORT,AI_WINDOW,issue,failure,CLAUDE_MODEL,CLAUDE_LABEL,CLAUDE_EFFORT,claudeChecked,claudeIssue,GUEST_CLAUDE_MS,guestClaudeDaily,guestFallback,guestFree} from './astra.js'
const route='http://127.0.0.1:'+LINK_PORT
// 'plan' 是店主通道（现在用 Claude Opus 5.5），'developer' 是顾客的门店开发者余额和员工本人连接。名称沿用旧的用量字段。
const billing=actor=>actor==='owner'?'plan':'developer'
// 店主通道核对 Claude 的型号和档位，顾客通道仍核对原开发者通道的模型。
const expected=(actor,task)=>actor==='owner'?{model:CLAUDE_MODEL,effort:CLAUDE_EFFORT[task]}:{model:MODEL,effort:EFFORT}
export const causeLabel=code=>({
 account:'未授权',auth:'请重新授权',model:'模型不对或没开放',limit:'额度或速率受限',disabled:'已暂停',
 cancelled:'已取消',incomplete:'未收到完整结果',slow:'等太久超时了',expired:'演练到期',unavailable:'未连接',invalid:'请检查输入',
 nokey:'没有 Claude 密钥',badkey:'Claude 密钥不对或已停用',balance:'Claude 额度用完了',network:'连不上 Claude，请检查网络',
 refused:'Claude 不肯回答，请换个说法',rejected:'结果没通过核对'
})[code]||'暂未接通'
// localOwner：电脑演练版在本机直接调用 Claude（personal-client/claude.cjs 的 createClaude 结果）。线上没有，店主走原机转发。
export function shopAI(ctx,vault,{transport=fetch,localOwner=null,guestAccess=null}={}){
 const {meta,set,dataDir,only,app,audit}=ctx
 const file=join(dataDir,'private','link.bin')
 const bridge=()=>process.env.NOODLE_BRIDGE==='1'&&fs.existsSync(file)
 const settings=()=>{const v=meta('aiConfig',{});return {enabled:v.enabled!==false,allowPlan:v.allowPlan!==false,allowGuest:v.allowGuest??(v.allowDeveloper!==false),allowDeveloper:v.allowDeveloper!==false,uncapped:true}}
 // guestClaude：今天顾客问 Claude 占用的次数，用来卡每日上限（可能花钱的失败也算，guestFree 列的不算）；guestClaudeUsed：其中成功的次数。developerUsed 仍是门店开发者余额的成功次数。
 const usage=()=>{const u=meta('usage',{}),day=ctx.nowDay(),n=k=>u.day===day?Number(u[k]||0):0
  return {day,used:n('used'),planUsed:n('planUsed'),developerUsed:n('developerUsed'),guestClaude:n('guestClaude'),guestClaudeUsed:n('guestClaudeUsed')}}
 const permission=actor=>{const s=settings();return s.enabled&&(actor==='guest'?s.allowGuest:billing(actor)==='plan'?s.allowPlan:s.allowDeveloper)}
 // ms：这次最多等多久（顾客先问 Claude 时更短，留时间退回原路）。回包按请求里写的型号和档位核对。
 const remote=async (path,body,signal,ms=AI_WINDOW+6700)=>{
  const headers={'x-noodle-auth':fs.readFileSync(file,'utf8').trim()}
  if(body)headers['content-type']='application/json'
  const deadline=AbortSignal.timeout(body?ms:3500)
  let r
  try{r=await transport(route+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,signal:signal?AbortSignal.any([signal,deadline]):deadline,redirect:'error'})}
  catch(e){throw issue(signal?.aborted?'cancelled':deadline.aborted?'slow':'offline')}
  const result=await r.json()
  if(!r.ok)throw issue(failure({aiCode:result.error}))
  const want=body?{model:body.model,effort:body.effort}:{model:MODEL,effort:EFFORT}
  if(result.model!==want.model||result.effort!==want.effort)throw issue('model')
  return result
 }
 async function relayStatus(){
  if(!bridge())return null
  try{
   const s=await remote('/status')
   if(!Number.isSafeInteger(s.until))return null
   const active=s.until>Date.now()&&s.active===true
   return {active,until:s.until,plan:active&&s.plan===true,developer:active&&s.developer===true,blocked:!!s.blocked,uncapped:true}
  }catch{return null}
 }
 const status=async()=>{
  const link=await relayStatus(),config=settings()
  const configured=false
  return {...config,...usage(),configured,link,bridge:!!link?.active,model:MODEL,modelLabel:MODEL_LABEL,effort:EFFORT,
   ownerModel:CLAUDE_MODEL,ownerModelLabel:CLAUDE_LABEL,ownerEffort:CLAUDE_EFFORT,
   planReady:!!(link?.plan||localOwner?.hasKey()),planLocal:!!localOwner,
   guestClaudeReady:guestClaudeDaily()>0&&!!(link?.plan||localOwner?.hasKey()),guestClaudeDaily:guestClaudeDaily(),
   guestReady:!!(link?.developer||guestAccess)||guestClaudeDaily()>0&&!!(link?.plan||localOwner?.hasKey()),developerReady:ready(),last:meta('aiLastV2',{}),results:meta('aiActors',{})}
 }
 // note：调用方传入的空对象，回来时写上 engine（claude 或 gpt）和退回原路的原因 fallback，页面据此标来源。
 const acquire=async(actor,task,input,{signal,session,note={}}={})=>{
  const channel=billing(actor)
  if(!permission(actor))throw issue('disabled')
  if(actor!=='guest'&&!session?.())throw issue('auth')
  if(typeof input!=='string'||sensitive.test(input))throw issue('invalid')
  assertTask(actor,task,input)
  const check=text=>{
   if(typeof text!=='string'||!text.trim()||task==='test'&&!/^连接成功[。！!]?$/.test(text.trim()))throw issue('incomplete')
   return text.trim()
  }
  let direct=null
  if(actor!=='guest'&&channel==='developer'){
   if(!ready())throw issue('account')
   const text=await runTask('meal',{task,instruction:tasks[task],input},76000)
   if(!text||signal?.aborted)throw issue('incomplete')
   if(actor!=='guest'&&!session?.())throw issue('auth')
   return check(text)
  }
  const owner=channel==='plan',want=expected(actor,task)
  const start=Date.now()
  const save=(ok,error,used=want,key=channel)=>{
   const row={ok,task,channel:key,at:Date.now(),ms:Date.now()-start,model:used.model,effort:used.effort,error:error||''}
   set('aiLastV2',row)
   set('aiActors',{...meta('aiActors',{}),[key]:row})
  }
  // 顾客走 Claude 默认关闭（D-038，Anthropic 地区条款，本店顾客在中国大陆）：上限为 0 时整段跳过，直接走门店开发者余额。
  // 只有在支持地区、上限设成正数时才先问本人电脑上的 Claude，没接通再走门店余额。
  const guestDaily=actor==='guest'?guestClaudeDaily():0
  if(guestDaily>0&&(localOwner||bridge())){
   const c=usage()
   if(c.guestClaude>=guestDaily)note.fallback='daily'
   else{
    const claude={model:CLAUDE_MODEL,effort:CLAUDE_EFFORT[task]}
    c.guestClaude++;set('usage',c)
    try{
     if(signal?.aborted)throw issue('cancelled')
     let response
     if(localOwner){try{response=await localOwner.respond({task,instruction:tasks[task],input,signal,timeoutMs:GUEST_CLAUDE_MS})}catch(e){throw claudeIssue(e)}}
     else response=await remote('/respond',{actor,task,input,...claude},signal,GUEST_CLAUDE_MS+4000)
     claudeChecked(response,task)
     const text=check(response.text)
     const u=usage();u.used++;u.guestClaudeUsed++;set('usage',u);save(true,'',claude,'guest')
     note.engine='claude'
     return text
    }catch(e){
     const code=failure(e)
     if(guestFree(code)){const u=usage();u.guestClaude=Math.max(0,u.guestClaude-1);set('usage',u)}
     save(false,code,claude,'guest')
     if(!guestFallback(code))throw issue(code)
     note.fallback=code
    }
   }
  }
  if(actor==='guest')direct=guestAccess
  if(!direct&&!(owner&&localOwner)&&!bridge())throw issue('account')
  try{
   if(signal?.aborted)throw issue('cancelled')
   let response
   if(owner&&localOwner){
    // 电脑演练版：本机直接问 Claude，核对回包型号和档位。
    try{response=await localOwner.respond({task,instruction:tasks[task],input,signal,timeoutMs:AI_WINDOW})}catch(e){throw claudeIssue(e)}
    claudeChecked(response,task)
   }else response=direct?await infer({actor,task,input,credential:direct,signal,transport}):
    // 退回原路时只用剩下的时间，整句不超过反向代理的 95 秒。
    await remote('/respond',{actor,task,input,...want},signal,Math.max(8000,AI_WINDOW+6700-(Date.now()-start)))
   const text=check(response.text)
   const c=usage()
   c.used++;c[channel+'Used']++;set('usage',c);save(true)
   if(actor!=='guest'&&!session?.())throw issue('auth')
   note.engine=owner?'claude':'gpt'
   return text
  }catch(e){const code=failure(e);save(false,code);throw issue(code)}
 }
 // 顾客默认只走门店开发者通道（D-038）；员工配对和店主的 Claude 不为顾客代付。
 // 返回的函数在每次回答后带上 engine（claude/gpt）和 fallback（退回原路的原因），调用方用来标来源。
 const forActor=(actor,req,res)=>{
  const abort=new AbortController()
  if(res)res.once('close',()=>{if(!res.writableEnded)abort.abort()})
  const session=()=>{
   const u=ctx.resolveSession?.(req?.sessionID)
   return !!u&&u.id===req.user?.id&&u.role===(actor==='staff'?'marketing':actor==='cook'?'kitchen':'owner')
  }
  const ask=(system,input,options={})=>{
   const task=options.task||Object.keys(tasks).find(k=>tasks[k]===system)
   if(!task||tasks[task]!==system)throw issue('invalid')
   const note={}
   ask.engine=null;ask.fallback=null
   return acquire(actor,task,input,{signal:abort.signal,session,note}).finally(()=>{ask.engine=note.engine||null;ask.fallback=note.fallback||null})
  }
  return ask
 }
 ctx.askFor=(req,res)=>forActor(req.user?.role==='owner'?'owner':'staff',req,res)
 ctx.guestAsk=(req,res)=>forActor('guest',req,res)
 ctx.chefAsk=(req,res,paired=false)=>{
  if(req.user?.role!=='owner')return forActor('cook',req,res)
  if(!permission('owner'))throw issue('disabled')
  return forActor(paired?'pairedOwner':'owner',req,res)
 }
 ctx.ask=(system,input,options)=>forActor('guest')(system,input,options)
 const owner=only('owner')
 const view=async()=>({...await status(),...ctx.serviceDetails()})
 app.get('/api/services',owner,async(req,res)=>res.json(await view()))
 app.post('/api/services',owner,async(req,res)=>{
  const b=req.body
  if(b.action!=='toggle')fail(400,'操作无效')
  const prev=settings()
  set('aiConfig',{enabled:b.enabled===undefined?prev.enabled:b.enabled===true,
   allowGuest:typeof b.allowGuest==='boolean'?b.allowGuest:prev.allowGuest,
   allowPlan:typeof b.allowPlan==='boolean'?b.allowPlan:prev.allowPlan,
   allowDeveloper:typeof b.allowDeveloper==='boolean'?b.allowDeveloper:prev.allowDeveloper})
  audit(req.user,'更新智能服务')
  res.json(await view())
 })
 app.post('/api/services/test',owner,async(req,res)=>{
  const actor=req.body.target==='developer'?'test':'owner'
  try{await forActor(actor,req,res)(tasks.test,'菜单连接测试',{task:'test'})}
  catch(e){fail(503,(actor==='owner'?'店主 Claude':'本人连接')+' · '+causeLabel(failure(e)))}
  res.json(await view())
 })
 return {status,permission,acquire}
}
