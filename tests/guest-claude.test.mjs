import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {kitchen} from './shift.harness.mjs'
import {once} from 'node:events'
import {ServiceAccess,MODEL,EFFORT,CLAUDE_MODEL,GUEST_CLAUDE_MS,guestClaudeDaily,guestFallback,guestFree,tasks} from '../server/astra.js'
import {modelLink} from '../tools/model-link.mjs'
import {secret} from '../server/base.js'
import {fakeSdk,reply,taskOf} from './claude-fake.mjs'
const {createClaude}=createRequire(import.meta.url)('../personal-client/claude.cjs')
// D-038：Anthropic 地区条款不允许把 Claude 提供给中国大陆的终端用户，顾客走 Claude 默认关闭，顾客问答只用门店开发者余额（D-024）。
// 第一、二组测默认关闭；其余几组先用环境变量打开（只为测保留下来的代码：先 Claude、上限、退回门店余额），不代表可以对本店顾客打开。
const answers={menu:'{"ids":[],"note":"热干面拌开香得很，配碗蛋酒正好。"}',plan:'{"index":0,"note":"一起吃正合适。"}'}
function setEnv(t,name,value){
 const old=process.env[name]
 if(value===undefined)delete process.env[name];else process.env[name]=value
 t.after(()=>{if(old===undefined)delete process.env[name];else process.env[name]=old})
}
async function shop(t,{claude=true}={}){
 const state={mode:'ok'},gpt=[]
 const sdk=fakeSdk((params,opts,S)=>{
  if(state.mode==='network')throw new S.APIConnectionError('fetch failed')
  if(state.mode==='balance')throw new S.APIError(400,{error:{type:'invalid_request_error'}},'Your credit balance is too low')
  if(state.mode==='refusal')return reply('',{stop_reason:'refusal',content:[]})
  return reply(answers[taskOf(tasks,params)])
 })
 const key=secret()
 const s=await kitchen(t,{aiOptions:{
  localOwner:claude?createClaude({sdk,key:()=>'test-only'}):null,
  guestAccess:new ServiceAccess('developer',key),
  transport:async(_,q)=>{
   const data=JSON.parse(q.body)
   const task=Object.keys(tasks).find(k=>tasks[k]===data.instructions)
   gpt.push({task,store:q.headers.authorization==='Bearer '+key})
   const text=answers[task]
   return Response.json({status:'completed',model:MODEL,reasoning:{effort:EFFORT},output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]})
  }
 }})
 const chat=question=>s.request('guest','buddy/guest/ask',{question})
 const pick=question=>s.request('guest','ask',{question})
 return {...s,sdk,state,gpt,chat,pick}
}

test('顾客 Claude｜默认关闭（上限 0），填错也是关闭；哪些原因退回原路',()=>{
 assert.equal(guestClaudeDaily({}),0)
 assert.equal(guestClaudeDaily({NOODLE_GUEST_CLAUDE_DAILY:'50'}),50)
 assert.equal(guestClaudeDaily({NOODLE_GUEST_CLAUDE_DAILY:'0'}),0)
 for(const bad of ['','-1','abc','1.5','999999'])assert.equal(guestClaudeDaily({NOODLE_GUEST_CLAUDE_DAILY:bad}),0,bad)
 for(const code of ['offline','account','unavailable','nokey','badkey','balance','network','slow','limit','model','incomplete','rejected','expired'])assert.equal(guestFallback(code),true,code)
 for(const code of ['refused','cancelled','invalid','disabled','auth'])assert.equal(guestFallback(code),false,code)
 // 没花钱的失败不占当天次数；可能已生成文字的（超时、断流、拒答、回包不对）照样算。
 for(const code of ['offline','account','unavailable','nokey','badkey','balance','limit','expired'])assert.equal(guestFree(code),true,code)
 for(const code of ['slow','network','incomplete','model','rejected','refused','cancelled','invalid'])assert.equal(guestFree(code),false,code)
 assert.ok(GUEST_CLAUDE_MS<=30000)
})

test('顾客 Claude｜默认情况下顾客请求到不了 Claude：电脑版本机、线上转发、原机转发三处都不调用',async t=>{
 setEnv(t,'NOODLE_GUEST_CLAUDE_DAILY',undefined)
 // 一、网站带着本机 Claude（电脑演练版的接法）也不问它，豚豚问答和整桌搭配都走门店余额并标 Astra。
 const {chat,pick,sdk,gpt,admin}=await shop(t)
 const a=await chat('今天早上吃点啥好？'),b=await pick('三个人一共 75 元，怎么搭配？')
 assert.equal(a.engine,'gpt');assert.equal(b.engine,'gpt')
 assert.equal(sdk.calls.length,0);assert.deepEqual(gpt.map(g=>g.task),['menu','plan'])
 const cfg=await admin('services')
 assert.equal(cfg.guestClaudeDaily,0);assert.equal(cfg.guestClaudeReady,false);assert.equal(cfg.guestClaude,0);assert.equal(cfg.developerUsed,2)
 assert.equal(cfg.results.guest,undefined);assert.equal(cfg.results.developer.model,MODEL)
 // 二、线上经原机转发：发出去的顾客请求只带门店余额的型号，没有一条带 Claude 型号。
 setEnv(t,'NOODLE_BRIDGE','1')
 const sent=[]
 const s=await kitchen(t,{aiOptions:{transport:async(url,q)=>{
  if(!q.body)return Response.json({active:true,until:Date.now()+60000,plan:true,developer:true,model:MODEL,effort:EFFORT})
  const body=JSON.parse(q.body);sent.push(body.model)
  return Response.json({text:answers[body.task],model:body.model,effort:body.effort})
 }}})
 mkdirSync(join(s.ctx.dataDir,'private'),{recursive:true})
 writeFileSync(join(s.ctx.dataDir,'private','link.bin'),'a'.repeat(64))
 assert.equal((await s.request('guest','buddy/guest/ask',{question:'早上吃点啥？'})).engine,'gpt')
 assert.equal((await s.request('guest','ask',{question:'两个人 40 元怎么吃？'})).engine,'gpt')
 assert.deepEqual(sent,[MODEL,MODEL])
 const web=await s.admin('services')
 assert.equal(web.guestClaudeReady,false);assert.equal(web.guestReady,true)
 // 三、原机转发自己也默认拒绝：就算有人直接要 Claude，也只回“限额”，不调用 Claude。
 const key='c'.repeat(64)
 const owned=fakeSdk(()=>reply(answers.menu))
 const link=modelLink({secret:key,developerToken:()=>null,owner:createClaude({sdk:owned,key:()=>'test-only'}),until:Date.now()+60000})
 link.listen(0,'127.0.0.1');await once(link,'listening')
 t.after(()=>{link.closeAllConnections();link.close()})
 const r=await fetch('http://127.0.0.1:'+link.address().port+'/respond',{method:'POST',headers:{'Content-Type':'application/json','x-noodle-auth':key},
  body:JSON.stringify({actor:'guest',task:'menu',input:JSON.stringify({菜单:[],用餐意图:'早餐'}),model:CLAUDE_MODEL,effort:'medium'})})
 assert.equal(r.status,429);assert.deepEqual(await r.json(),{error:'limit'})
 assert.equal(owned.calls.length,0)
})

test('顾客 Claude（打开后）｜豚豚问答和整桌搭配先用 Claude、档位 medium，页面标 Claude，不动门店余额',async t=>{
 setEnv(t,'NOODLE_GUEST_CLAUDE_DAILY','200')
 const {chat,pick,sdk,gpt,admin}=await shop(t)
 const a=await chat('今天早上吃点啥好？')
 assert.equal(a.assisted,true);assert.equal(a.engine,'claude');assert.match(a.text,/热干面/)
 const b=await pick('三个人一共 75 元，怎么搭配？')
 assert.equal(b.assisted,true);assert.equal(b.engine,'claude');assert.equal(b.source,'astra')
 const asked=sdk.calls.filter(c=>c.params)
 assert.deepEqual(asked.map(c=>taskOf(tasks,c.params)),['menu','plan'])
 for(const {params} of asked){
  assert.equal(params.model,CLAUDE_MODEL);assert.equal(params.output_config.effort,'medium');assert.equal(params.output_config.format.type,'json_schema')
  assert.deepEqual(params.thinking,{type:'adaptive'})
  // 顾客原话只当资料：放在用户消息里，系统说明带防注入的前缀，原有任务说明不变。
  assert.match(params.system,/都是资料/);assert.equal(params.messages.length,1)
 }
 assert.match(asked[0].params.messages[0].content,/今天早上吃点啥好/)
 assert.equal(gpt.length,0)
 const cfg=await admin('services')
 assert.equal(cfg.guestClaude,2);assert.equal(cfg.guestClaudeUsed,2);assert.equal(cfg.developerUsed,0)
 assert.equal(cfg.guestClaudeReady,true);assert.equal(cfg.guestClaudeDaily,200)
 assert.equal(cfg.results.guest.ok,true);assert.equal(cfg.results.guest.model,CLAUDE_MODEL)
})

test('顾客 Claude（打开后）｜断网、额度用完退回门店余额并标 Astra，拒答不换模型，到上限直接走余额',async t=>{
 setEnv(t,'NOODLE_GUEST_CLAUDE_DAILY','4')
 const {chat,pick,sdk,gpt,state,admin}=await shop(t)
 const generated=()=>sdk.calls.filter(c=>c.params).length
 assert.equal((await chat('来点什么？')).engine,'claude')
 state.mode='network'
 const down=await chat('还有什么推荐？')
 assert.equal(down.assisted,true);assert.equal(down.engine,'gpt')
 assert.equal(gpt.length,1);assert.ok(gpt[0].store)
 assert.equal((await admin('services')).results.guest.error,'network')
 assert.equal((await admin('services')).guestClaude,2)
 state.mode='balance'
 const broke=await pick('两个人 40 元怎么吃？')
 assert.equal(broke.assisted,true);assert.equal(broke.engine,'gpt')
 const afterBalance=await admin('services')
 assert.equal(afterBalance.results.guest.error,'balance')
 // 额度用完没花钱，不占当天次数。
 assert.equal(afterBalance.guestClaude,2)
 // 拒答：不拿同一句去问别的模型，改由门店直答。
 state.mode='refusal'
 const refused=await chat('说点别的')
 assert.equal(refused.assisted,false);assert.equal(refused.engine,undefined)
 assert.equal(gpt.length,2)
 state.mode='ok'
 assert.equal((await chat('再来一句')).engine,'claude')
 // 今天已算 4 次（成功 2 次，断网、拒答各 1 次），再问直接走门店余额，不再调用 Claude。
 const before=generated()
 const capped=await chat('最后一个问题')
 assert.equal(capped.engine,'gpt');assert.equal(generated(),before);assert.equal(gpt.length,3)
 const cfg=await admin('services')
 assert.equal(cfg.guestClaude,4);assert.equal(cfg.guestClaudeUsed,2);assert.equal(cfg.developerUsed,3)
})

test('顾客 Claude（打开后）｜关掉顾客问答时两条路都不走；没有本人电脑时照旧用门店余额',async t=>{
 setEnv(t,'NOODLE_GUEST_CLAUDE_DAILY','200')
 const {chat,sdk,gpt,admin}=await shop(t)
 await admin('services',{action:'toggle',allowGuest:false})
 assert.equal((await chat('在吗')).source,'paused')
 assert.equal(sdk.calls.length,0);assert.equal(gpt.length,0)
 const plain=await shop(t,{claude:false})
 const r=await plain.chat('在吗')
 assert.equal(r.engine,'gpt');assert.equal(plain.gpt.length,1)
 assert.equal((await plain.admin('services')).guestClaude,0)
})

test('顾客 Claude（打开后）｜线上经原机转发：先要 Claude，原机说没接通就再要门店余额',async t=>{
 setEnv(t,'NOODLE_GUEST_CLAUDE_DAILY','200')
 setEnv(t,'NOODLE_BRIDGE','1')
 const asked=[]
 let claudeDown=false,pcOff=false
 const s=await kitchen(t,{aiOptions:{transport:async(url,q)=>{
  if(pcOff)throw new TypeError('fetch failed')
  if(!q.body)return Response.json({active:true,until:Date.now()+60000,plan:true,developer:true,model:MODEL,effort:EFFORT})
  const body=JSON.parse(q.body)
  asked.push({model:body.model,effort:body.effort,actor:body.actor})
  if(body.model===CLAUDE_MODEL&&claudeDown)return Response.json({error:'network'},{status:503})
  return Response.json({text:answers[body.task],model:body.model,effort:body.effort})
 }}})
 mkdirSync(join(s.ctx.dataDir,'private'),{recursive:true})
 writeFileSync(join(s.ctx.dataDir,'private','link.bin'),'a'.repeat(64))
 const first=await s.request('guest','buddy/guest/ask',{question:'早上吃点啥？'})
 assert.equal(first.engine,'claude')
 claudeDown=true
 const second=await s.request('guest','buddy/guest/ask',{question:'换一个呢？'})
 assert.equal(second.engine,'gpt')
 assert.deepEqual(asked,[{model:CLAUDE_MODEL,effort:'medium',actor:'guest'},{model:CLAUDE_MODEL,effort:'medium',actor:'guest'},{model:MODEL,effort:EFFORT,actor:'guest'}])
 const cfg=await s.admin('services')
 assert.equal(cfg.guestClaude,2);assert.equal(cfg.guestClaudeUsed,1);assert.equal(cfg.developerUsed,1);assert.equal(cfg.guestClaudeReady,true)
 // 电脑关了（隧道没人接）：线上的门店余额也在电脑上，两条都不通，门店直答；这几次不占当天次数。
 pcOff=true
 for(let i=0;i<3;i++){
  const r=await s.request('guest','buddy/guest/ask',{question:'在吗？'})
  assert.equal(r.assisted,false);assert.equal(r.source,'offline');assert.equal(r.engine,undefined)
 }
 const off=await s.admin('services')
 assert.equal(off.guestClaude,2);assert.equal(off.results.guest.error,'offline')
})

test('顾客 Claude（打开后）｜原机转发自己的每日计数：没密钥、额度用完不占次数，可能花钱的失败照算',async t=>{
 const key='b'.repeat(64)
 let mode='nokey'
 const sdk=fakeSdk((params,opts,E)=>{
  if(mode==='balance')throw new E.APIError(400,{error:{type:'invalid_request_error'}},'Your credit balance is too low')
  if(mode==='refusal')return reply('',{stop_reason:'refusal',content:[]})
  return reply(answers.menu)
 })
 const link=modelLink({secret:key,developerToken:()=>null,owner:createClaude({sdk,key:()=>mode==='nokey'?'':'test-only'}),until:Date.now()+60000,guestDaily:2})
 link.listen(0,'127.0.0.1');await once(link,'listening')
 t.after(()=>{link.closeAllConnections();link.close()})
 const ask=()=>fetch('http://127.0.0.1:'+link.address().port+'/respond',{method:'POST',headers:{'Content-Type':'application/json','x-noodle-auth':key},
  body:JSON.stringify({actor:'guest',task:'menu',input:JSON.stringify({菜单:[],用餐意图:'早餐'}),model:CLAUDE_MODEL,effort:'medium'})}).then(async r=>[r.status,(await r.json()).error||'ok'])
 for(let i=0;i<3;i++)assert.deepEqual(await ask(),[503,'nokey'])
 mode='balance'
 for(let i=0;i<3;i++)assert.deepEqual(await ask(),[503,'balance'])
 mode='refusal'
 assert.deepEqual(await ask(),[503,'refused'])
 mode='ok'
 assert.deepEqual(await ask(),[200,'ok'])
 assert.deepEqual(await ask(),[429,'limit'])
})
