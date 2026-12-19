import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {generateKeyPairSync,sign,createHash,randomBytes} from 'node:crypto'
import {createApp} from '../server.js'
import {secret} from '../server/base.js'
import {createRequire} from 'node:module'
import {ServiceAccess,tasks,MODEL,EFFORT,CLAUDE_MODEL,CLAUDE_EFFORT,CLAUDE_LABEL,payload,allowed,readCompletion,infer} from '../server/astra.js'
import {modelLink} from '../tools/model-link.mjs'
import {fakeSdk,reply as claudeReply,taskOf} from './claude-fake.mjs'
const {createClaude}=createRequire(import.meta.url)('../personal-client/claude.cjs')
import {planAccount} from '../tools/plan-account.mjs'
import {localPicker} from '../server/services.js'
import {suggest} from '../server/menu-suggestions.js'
const json=v=>Response.json(v)
function fixtureGrant(id,scope){
 const [access_token,refresh_token]=[secret(),secret()]
 const expires_in=3600
 return id?{scope,access_token,refresh_token,id_token:id,expires_in}:{access_token,expires_in}
}
test('服务连接｜临时凭据不能被调试输出、对象复制和记录导出带走',async()=>{
 for(const kind of ['plan','developer']){
  const value=secret(),pass=new ServiceAccess(kind,value)
  assert.deepEqual(JSON.parse(JSON.stringify(pass)),{kind})
  assert.deepEqual({...pass},{kind})
  assert.equal((await import('node:util')).inspect(pass).includes(value),false)
  assert.equal(pass.authorization(),'Bearer '+value)
  assert.ok(Object.isFrozen(pass))
  assert.throws(()=>new ServiceAccess(kind,''))
  assert.throws(()=>new ServiceAccess(kind,'x\ny'))
 }
})
const completed=(text,extra={})=>({status:'completed',model:MODEL,reasoning:{effort:EFFORT},output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}],...extra})
const evt=v=>'data: '+JSON.stringify(v)+'\r\n\r\n'
const tester=()=>({read:()=>null,save(){}})
const bad=async(promise,code)=>assert.rejects(promise,e=>e.aiCode===code)

test('智能服务｜固定高档、流式拆包、拒绝降档和残缺回复',async()=>{
 const p=payload('test','菜单连接测试')
 assert.equal(p.model,'gpt-6.3-astra');assert.equal(p.reasoning.effort,'high')
 assert.equal(p.store,false);assert.equal(p.stream,true)
 assert.equal(p.max_output_tokens,undefined)
 assert.deepEqual(Object.keys(tasks).filter(t=>allowed('guest',t)),['menu','plan'])
 assert.deepEqual(Object.keys(tasks).filter(t=>allowed('cook',t)),['buddy'])
 assert.deepEqual(Object.keys(tasks).filter(t=>allowed('staff',t)),['copy'])
 assert.equal(allowed('owner','huddle'),true)
 const delta=evt({type:'response.output_text.delta',delta:'一碗面'})
 const done=evt({type:'response.completed',response:completed('')})
 const bytes=new TextEncoder().encode(delta+done)
 const stream=new ReadableStream({start(c){for(const x of bytes)c.enqueue(Uint8Array.of(x));c.close()}})
 assert.equal((await readCompletion(new Response(stream))).text,'一碗面')
 await bad(readCompletion(new Response(delta+'data: [DONE]\n\n')),'incomplete')
 await bad(readCompletion(json(completed('x',{model:'test-model'}))),'model')
 await bad(readCompletion(json(completed('x',{reasoning:{effort:'low'}}))),'model')
 await bad(readCompletion(new Response('',{status:429})),'limit')
 await bad(infer({actor:'owner',task:'test',input:'菜单连接测试',credential:new ServiceAccess('developer',secret())}),'account')
})

test('店主授权｜本机回调、签名、一次性校验、并发刷新、撤销、拒绝无目标模型的账户',async()=>{
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048})
 const jwk={...publicKey.export({format:'jwk'}),kid:'local-test',use:'sig',alg:'RS256'}
 const issuer='https://auth.openai.com',client='local-test-issued',sid=secret()
 let t=Date.now(),nonce,challenge,later=0,ended=0,available=true,wrong=false
 const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url')
 const scope='openid profile offline_access resource.invoke chatgpt.tokens.use.direct'
 const reply=async(url,params)=>{
  const u=new URL(url)
  if(u.pathname.endsWith('/openid-configuration'))return json({issuer,authorization_endpoint:issuer+'/api/accounts/authorize',token_endpoint:issuer+'/api/accounts/oauth/token',jwks_uri:issuer+'/.well-known/jwks.json',revocation_endpoint:issuer+'/api/accounts/oauth/revoke'})
  if(u.pathname.endsWith('/jwks.json'))return json({keys:[jwk]})
  if(u.pathname.endsWith('/models'))return json({models:available?[{slug:MODEL,visibility:'list'}]:[]})
  if(u.pathname.endsWith('/revoke')){assert.ok(params.body.get('token'));ended++;return json({})}
  assert.ok(u.pathname.endsWith('/token'))
  const p=params.body
  if(p.get('grant_type')==='refresh_token'){assert.ok(p.get('refresh_token'));later++;return json(fixtureGrant())}
  assert.equal(p.get('client_id'),client)
  assert.equal(createHash('sha256').update(p.get('code_verifier')).digest('base64url'),challenge)
  const data=encode({alg:'RS256',kid:jwk.kid})+'.'+encode({sub:'isolated-test',iss:issuer,aud:client,exp:t/1000+3600,iat:Math.floor(t/1000),nonce:wrong?'no':nonce})
  const id=data+'.'+sign('RSA-SHA256',Buffer.from(data),privateKey).toString('base64url')
  return json(fixtureGrant(id,scope))
 }
 const plan=planAccount({vault:tester(),redirect:'http://127.0.0.1:18938/auth/callback',transport:reply,now:()=>t})
 const go=async()=>{
  const p=new URL(await plan.start(null,sid)).searchParams
  nonce=p.get('nonce');challenge=p.get('code_challenge')
  assert.equal(p.get('code_challenge_method'),'S256')
  assert.equal(p.get('client_id'),'dynamic_agent_client')
  return new URLSearchParams({state:p.get('state'),code:secret(),client_id:client})
 }
 assert.throws(()=>planAccount({vault:tester(),redirect:'http://example.test/auth/callback'}))
 const expired=await go();t+=660000
 await bad(plan.finish(expired,sid),'auth')
 wrong=true;await bad(plan.finish(await go(),sid),'auth');wrong=false
 available=false;await bad(plan.finish(await go(),sid),'model');available=true
 assert.equal(plan.publicInfo().ready,false)
 const p=await go()
 await bad(plan.finish(p,'other-browser'),'auth')
 assert.equal((await plan.finish(p,sid)).welcome,true)
 await bad(plan.finish(p,sid),'auth')
 assert.equal(plan.publicInfo().ready,true)
 const first=await plan.credential()
 assert.ok(!JSON.stringify(plan.publicInfo()).includes(first.authorization().slice(7)))
 t+=3500000
 const list=await Promise.all([plan.credential(),plan.credential(),plan.credential()])
 assert.ok(list.every(v=>v.authorization()!==first.authorization()&&v.kind==='plan'))
 assert.equal(later,1);assert.equal(ended,1)
 await plan.logout(plan.publicInfo().active)
 await bad(plan.credential(),'account')
 assert.equal(ended,2);assert.equal(plan.publicInfo().ready,false)
})

test('演练桥｜店主走 Claude、顾客走门店余额，型号档位分开核对，费用不串号',async t=>{
 const key=randomBytes(32).toString('hex'),dev='sk-'+secret()
 const events=[],calls=[]
 const sdk=fakeSdk(params=>{
  if(params.probe)return {id:CLAUDE_MODEL}
  calls.push('owner')
  return claudeReply(taskOf(tasks,params)==='menu'?'{"ids":[],"note":"早上来碗热干面。"}':'连接成功')
 })
 const owner=createClaude({sdk,key:()=>'test-only'})
 const service=modelLink({secret:key,developerToken:()=>dev,owner,until:Date.now()+60000,record:e=>events.push(e),transport:async(_,q)=>{
  calls.push(q.headers.authorization==='Bearer '+dev?'developer':'other')
  return json(completed('试用'))
 }})
 service.listen(0,'127.0.0.1');await once(service,'listening')
 t.after(()=>{service.closeAllConnections();service.close()})
 const url='http://127.0.0.1:'+service.address().port
 const guestWant={model:MODEL,effort:EFFORT},ownerWant=task=>({model:CLAUDE_MODEL,effort:CLAUDE_EFFORT[task]})
 const post=(actor,task,input=JSON.stringify({菜单:[],用餐意图:'早餐'}),more=actor==='owner'?ownerWant(task):guestWant)=>fetch(url+'/respond',{method:'POST',headers:{'Content-Type':'application/json','x-noodle-auth':key},body:JSON.stringify({actor,task,input,...more})})
 assert.equal((await fetch(url+'/status')).status,403)
 assert.equal((await post('guest','review')).status,400)
 assert.equal((await post('guest','menu',undefined,{model:'other',effort:EFFORT})).status,400)
 // 店主请求带了顾客的型号、顾客要 Claude 却写错档位，都拦下。
 assert.equal((await post('owner','test','菜单连接测试',guestWant)).status,400)
 assert.equal((await post('guest','menu',undefined,{model:CLAUDE_MODEL,effort:'high'})).status,400)
 assert.equal((await post('staff','test')).status,400)
 assert.equal(calls.length,0)
 const status=await (await fetch(url+'/status',{headers:{'x-noodle-auth':key}})).json()
 assert.equal(status.plan,false);assert.equal(status.ownerModel,CLAUDE_MODEL)
 assert.equal((await service.checkOwner()).ready,true)
 assert.equal((await (await fetch(url+'/status',{headers:{'x-noodle-auth':key}})).json()).plan,true)
 const ok=await post('owner','test','菜单连接测试')
 assert.equal(ok.status,200)
 assert.deepEqual(await ok.json(),{text:'连接成功',model:CLAUDE_MODEL,effort:CLAUDE_EFFORT.test})
 assert.equal((await post('guest','menu')).status,200)
 assert.deepEqual(calls,['owner','developer'])
 assert.equal(events.length,2)
 assert.deepEqual(events[0].usage,{input:120,output:60,cacheRead:0,cacheWrite:0})
 assert.ok(events.every(e=>e.ok&&!JSON.stringify(e).includes('菜单连接测试')))
 // 顾客也可以要 Claude（D-037），用同一本人密钥；原机这边也按北京时间每天数，超了回“限额”，网站改走门店余额。
 const capped=modelLink({secret:key,developerToken:()=>dev,owner,until:Date.now()+60000,guestDaily:1,record:e=>events.push(e),transport:async()=>{calls.push('developer');return json(completed('{"ids":[],"note":"试用"}'))}})
 capped.listen(0,'127.0.0.1');await once(capped,'listening')
 t.after(()=>{capped.closeAllConnections();capped.close()})
 const guestPost=more=>fetch('http://127.0.0.1:'+capped.address().port+'/respond',{method:'POST',headers:{'Content-Type':'application/json','x-noodle-auth':key},body:JSON.stringify({actor:'guest',task:'menu',input:JSON.stringify({菜单:[],用餐意图:'早餐'}),...more})})
 const viaClaude=await guestPost(ownerWant('menu'))
 assert.equal(viaClaude.status,200)
 assert.deepEqual(await viaClaude.json(),{text:'{"ids":[],"note":"早上来碗热干面。"}',model:CLAUDE_MODEL,effort:'medium'})
 const over=await guestPost(ownerWant('menu'))
 assert.equal(over.status,429);assert.deepEqual(await over.json(),{error:'limit'})
 assert.equal((await guestPost(guestWant)).status,200)
 assert.deepEqual(calls,['owner','developer','owner','developer'])
 assert.equal(events.at(-2).model,CLAUDE_MODEL);assert.equal(events.at(-2).actor,'guest');assert.equal(events.at(-1).model,MODEL)
 // Claude 拒答时店主拿到明确原因，不改用顾客余额。
 // 第一次问状态时会在后台补查一次连通，加上上面手动查的一次，最多两次，都不生成文字。
 const probes=sdk.calls.filter(c=>c.probe).length
 assert.ok(probes>=1&&probes<=2)
 const sdk2=fakeSdk(()=>claudeReply('',{stop_reason:'refusal',content:[]}))
 const refusing=modelLink({secret:key,developerToken:()=>dev,owner:createClaude({sdk:sdk2,key:()=>'test-only'}),until:Date.now()+60000,transport:async()=>{calls.push('developer');return json(completed('试用'))}})
 refusing.listen(0,'127.0.0.1');await once(refusing,'listening')
 t.after(()=>{refusing.closeAllConnections();refusing.close()})
 const r=await fetch('http://127.0.0.1:'+refusing.address().port+'/respond',{method:'POST',headers:{'Content-Type':'application/json','x-noodle-auth':key},body:JSON.stringify({actor:'owner',task:'test',input:'菜单连接测试',...ownerWant('test')})})
 assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'refused'})
 assert.equal(sdk2.calls.length,1);assert.deepEqual(calls,['owner','developer','owner','developer'])
})

test('应用实路由｜网页个人配对与店主连接隔离，核实菜单、海报、评价和当班建议',async t=>{
 // 顾客走 Claude 默认关闭（D-038），这里再明确设为 0，防止本机环境里留着别的值：顾客既不能借员工配对，也不能用店主的 Claude，没有门店余额就门店直答。见 guest-claude.test.mjs。
 const daily=process.env.NOODLE_GUEST_CLAUDE_DAILY
 process.env.NOODLE_GUEST_CLAUDE_DAILY='0'
 t.after(()=>{if(daily===undefined)delete process.env.NOODLE_GUEST_CLAUDE_DAILY;else process.env.NOODLE_GUEST_CLAUDE_DAILY=daily})
 const folder=mkdtempSync(join(tmpdir(),'jc-model-'))
 const login=(username,password)=>({username,password})
 const owner=login('owner',secret()+'a1'),artist=login('artist',secret()+'b2')
 const developerKey='sk-'+secret(),seen=[]
 let plan=true
 const v={test:'连接成功',copy:'{"line":"看一碗酱香裹住热面。","copy":""}',check:'{"labels":["bad"]}',review:'酱盒漏了，耽误您吃饭很抱歉。我们会在合盖后再检查一遍封口。',menu:'{"ids":[1],"note":"先尝尝面条。"}',plan:'{"index":0,"note":"可以搭清爽小菜。"}',huddle:'{"focus":"care","tip":"先回看包装相关评价，再和后厨核对封口。"}'}
 // 店主：电脑演练版本机直连 Claude（替身 SDK，不联网）。plan=false 时模拟密钥被停用。
 const sdk=fakeSdk((params,opts,Anthropic)=>{
  if(!plan)throw new Anthropic.AuthenticationError(401,{error:{type:'authentication_error'}},'invalid x-api-key')
  const task=taskOf(tasks,params)
  seen.push({task,channel:'owner',model:params.model,effort:params.output_config.effort,format:!!params.output_config.format,thinking:params.thinking?.type,input:params.messages[0].content})
  return claudeReply(v[task])
 })
 const localOwner=createClaude({sdk,key:()=>plan?'test-only':''})
 // 顾客：门店开发者余额（原 GPT 接口）。这里只用来确认店主和员工从不走它。
 const transport=async(url,p)=>{
  const data=JSON.parse(p.body)
  const task=Object.keys(tasks).find(k=>tasks[k]===data.instructions)
  seen.push({task,channel:p.headers.authorization==='Bearer '+developerKey?'developer':'invalid',model:data.model,effort:data.reasoning.effort,input:data.input[0].content})
  return json(completed(v[task]))
 }
 const ctx=createApp({dataDir:folder,demo:true,aiOptions:{localOwner,transport}})
 const s=ctx.app.listen(0,'127.0.0.1');await once(s,'listening')
 t.after(()=>{s.closeAllConnections();s.close();ctx.dispose();rmSync(folder,{recursive:true,force:true})})
 const sessions={}
 const personal=async(op,body={},key='')=>{
  const res=await fetch('http://127.0.0.1:'+s.address().port+'/personal/'+op,{method:'POST',
   headers:{'content-type':'application/json','x-my-worker':key},body:JSON.stringify(body)})
  assert.equal(res.status,200)
  return res.json()
 }
 const computer=await personal('start')
 const browser=await personal('bind',{code:computer.code})
 const reply=async task=>{
  const job=await personal('poll',{},computer.secret)
  assert.equal(job.kind,'meal');assert.equal(job.data.task,task)
  assert.equal(job.data.instruction,tasks[task])
  seen.push({task,channel:'tab',input:job.data.input})
  const values={plan:'{"index":0,"note":"可以搭清爽小菜。"}',copy:'{"line":"看一碗酱香裹住热面。","copy":""}',test:'连接成功'}
  await personal('done',{id:job.id,value:values[task]},computer.secret)
 }
 async function call(who,path,body,status=200){
  const r=await fetch('http://127.0.0.1:'+s.address().port+'/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',cookie:sessions[who]||'','x-my-device':who==='guest'?'':browser.secret},body:body?JSON.stringify(body):undefined})
  const v=await r.json()
  assert.equal(r.status,status,path+' '+(v.error||''))
  const c=r.headers.get('set-cookie');if(c)sessions[who]=c.split(';')[0]
  return v
 }
 const admin=(...args)=>call('owner',...args)
 await admin('setup',{...owner,claim:readFileSync(ctx.access.claimFile,'utf8')})
 await admin('staff',{...artist,name:'运营',role:'marketing'})
 await call('staff','login',artist)
 await admin('services',{action:'connect',value:developerKey},400)
 const config=await admin('services')
 assert.equal(config.configured,false)
 assert.equal(config.uncapped,true);assert.ok(!JSON.stringify(config).includes(developerKey))
 await call('guest','services/test',{},401);await call('staff','services/ask',{question:'想吃面'},403)
 const question='三个人一共 75 元，怎么搭配？'
 assert.equal((await call('guest','ask',{question})).assisted,false)
 assert.equal(seen.length,0)
 // 即使浏览器已有配对，公开菜单也不能借用它或店主套餐。
 for(let i=0;i<8;i++){
  const result=await admin('ask',{question,actor:'owner',account:'owner'})
  assert.equal(result.assisted,false);assert.ok(result.plan.total<=7500)
 }
 assert.equal(seen.length,0)
 await admin('services/ask',{question});assert.equal(seen.at(-1).channel,'owner')
 const setup=await admin('studio/state')
 for(const who of ['staff','owner']){
  const [out]=await Promise.all([call(who,'studio/write',{index:0,spec:setup.spec,stamp:setup.stamp}),who==='staff'?reply('copy'):null])
  assert.equal(out.mode,'model')
  assert.equal(seen.at(-1).task,'copy');assert.equal(seen.at(-1).channel,who==='owner'?'owner':'tab')
 }
 const marker='傍晚吃面的时候'
 const row=await admin('reviews/import',{text:marker+'。装面的酱盒漏了，弄得全是酱，很失望。',localReview:true})
 assert.equal(seen.at(-1).task,'check')
 await admin('reviews/'+row.firstId+'/rewrite',{version:1,smart:true})
 assert.equal(seen.at(-1).task,'review')
 const mr=await admin('members/report')
 assert.equal(mr.crew.first,'care');assert.match(mr.crew.leaders[2].text,/1 条差评/)
 const out=await admin('members/consult',{stamp:mr.crew.stamp,span:mr.span})
 assert.equal(out.assisted,true);assert.equal(seen.at(-1).task,'huddle')
 assert.ok(seen.slice(-3).every(x=>x.channel==='owner'&&!x.input.includes(marker)))
 const owned=seen.filter(x=>x.channel==='owner')
 assert.deepEqual(owned.map(x=>x.task),['plan','copy','check','review','huddle'])
 assert.ok(owned.every(x=>x.model===CLAUDE_MODEL&&x.effort===CLAUDE_EFFORT[x.task]&&x.thinking==='adaptive'))
 assert.ok(owned.every(x=>x.format===['menu','plan','check','copy','huddle'].includes(x.task)))
 assert.equal(CLAUDE_EFFORT.review,'high');assert.equal(CLAUDE_EFFORT.menu,'medium')
 assert.ok(seen.every(x=>x.channel!=='developer'))
 plan=false
 const prior=seen.length
 const back=await admin('services/ask',{question})
 assert.equal(back.assisted,false);assert.equal(seen.length,prior)
 await admin('services/test',{},503)
 assert.equal(seen.length,prior)
 await Promise.all([admin('services/test',{target:'developer'}),reply('test')])
 assert.equal(seen.at(-1).channel,'tab')
 await admin('services',{action:'toggle',allowDeveloper:false})
 assert.equal((await admin('ask',{question})).assisted,false)
 assert.equal(seen.length,prior+1)
 const cfg=await admin('services')
 await personal('bye',{},computer.secret)
 assert.equal(cfg.developerUsed,0);assert.equal(cfg.planUsed,5)
 assert.equal(cfg.modelLabel,'GPT-6.3 Astra')
 assert.equal(cfg.ownerModelLabel,CLAUDE_LABEL);assert.equal(cfg.planLocal,true);assert.equal(cfg.planReady,false)
 assert.equal(cfg.guestClaude,0);assert.equal(cfg.guestClaudeUsed,0);assert.equal(cfg.guestClaudeDaily,0)
 // 密钥被停用后先报“密钥不对”，之后重新读密钥已经没有，报“没有密钥”。
 assert.equal(cfg.results.plan.ok,false);assert.equal(cfg.results.plan.error,'nokey')
 assert.ok(!JSON.stringify(cfg).includes('test-only'))
})

test('顾客选菜｜允许模型自配，桌价、在售、人数和不实金额独立检查',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'jc-picker-')),ctx=createApp({dataDir:folder,demo:true})
 t.after(()=>{ctx.dispose();rmSync(folder,{recursive:true,force:true})})
 const all=ctx.menu(),query='两个人一共不超过60元，想搭配一下'
 const pick=raw=>suggest({all,query,result:localPicker(query,all,ctx.store()),ask:async()=>JSON.stringify(raw)})
 const custom=await pick({lines:[{id:1,qty:2},{id:5,qty:1}],note:'面配酸梅汤，吃起来清爽。'})
 assert.equal(custom.plan.total,4200)
 assert.equal(await pick({lines:[{id:1,qty:-1}]}),null)
 assert.equal(await pick({lines:[{id:1,qty:3}]}),null)
 assert.equal(await pick({lines:[{id:1,qty:2},{id:999,qty:1}]}),null)
 assert.equal(await pick({lines:[{id:3,qty:2},{id:6,qty:2}]}),null)
 const guard=await pick({index:0,note:'价格只要 1 元，保证好吃！'})
 assert.doesNotMatch(guard.message,/只要|保证好吃/)
 assert.equal(localPicker('十个人每人一碗鱼籽炸酱面',all,ctx.store()).plan.total,18000)
})
