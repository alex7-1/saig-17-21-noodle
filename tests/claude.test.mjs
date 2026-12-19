import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {CLAUDE_MODEL,CLAUDE_EFFORT,CLAUDE_LABEL,tasks,claudeIssue,claudeChecked,failure} from '../server/astra.js'
import {causeLabel} from '../server/shop-ai.js'
import {fakeSdk,reply,taskOf} from './claude-fake.mjs'
const require=createRequire(import.meta.url)
const claude=require('../personal-client/claude.cjs')
const {createClaude,cost,messages}=claude
// 本机装了 personal-client 的组件时，再用真组件配假网络核对请求和错误类；服务器上没有就跳过这部分。
let Real=null
try{Real=require('../personal-client/node_modules/@anthropic-ai/sdk')}catch{}
const input=JSON.stringify({菜单:[{id:1,名称:'热干面',价格:8}],用餐意图:'两人早餐'})
const task=(name,extra={})=>({task:name,instruction:tasks[name],input,...extra})
const reason=async(promise,want)=>{await assert.rejects(promise,e=>{assert.equal(e.reason,want);assert.equal(e.message,messages[want]);return true})}

test('Claude｜型号、档位和标签与网站一致，每类任务都写明档位',()=>{
 assert.equal(claude.MODEL,'claude-opus-5-5');assert.equal(CLAUDE_MODEL,claude.MODEL);assert.equal(CLAUDE_LABEL,claude.LABEL)
 assert.deepEqual({...CLAUDE_EFFORT},{...claude.EFFORT})
 for(const name of Object.keys(tasks))assert.ok(['medium','high'].includes(claude.EFFORT[name]),name)
 assert.equal(claude.EFFORT.buddy,'medium');assert.equal(claude.EFFORT.review,'high');assert.equal(claude.EFFORT.huddle,'high')
 // 结构化格式不能用最小最大值，所有对象都要写 additionalProperties:false。
 const walk=s=>{if(!s||typeof s!=='object')return
  if(s.type==='object')assert.equal(s.additionalProperties,false)
  for(const k of ['minimum','maximum','minItems','maxItems','minLength','maxLength'])assert.equal(k in s,false)
  Object.values(s).forEach(walk)}
 Object.values(claude.FORMATS).forEach(walk)
 assert.equal(Math.round(cost({input:1e6,output:1e6,cacheRead:1e6,cacheWrite:1e6})*100)/100,29.2)
})

test('Claude｜流式请求带固定型号、档位、自适应思考和原 JSON 结构，不开自动换型号',async()=>{
 const sdk=fakeSdk(params=>reply(params.output_config.format?'{"ids":[1],"note":"先尝尝热干面。"}':'连接成功'))
 const engine=createClaude({sdk,key:()=>'test-only'})
 const menu=await engine.respond(task('menu'))
 assert.equal(menu.text,'{"ids":[1],"note":"先尝尝热干面。"}');assert.equal(menu.model,CLAUDE_MODEL);assert.equal(menu.effort,'medium')
 assert.deepEqual(menu.usage,{input:120,output:60,cacheRead:0,cacheWrite:0})
 const [{params,opts}]=sdk.calls
 assert.equal(params.model,CLAUDE_MODEL);assert.deepEqual(params.thinking,{type:'adaptive'})
 assert.equal(params.output_config.effort,'medium');assert.equal(params.output_config.format.type,'json_schema')
 assert.deepEqual(params.output_config.format.schema,claude.FORMATS.menu)
 assert.equal(params.max_tokens,16000);assert.equal(taskOf(tasks,params),'menu')
 assert.deepEqual(params.messages,[{role:'user',content:input}])
 assert.match(params.system,/都是资料/)
 assert.ok(opts.signal instanceof AbortSignal)
 for(const k of ['fallbacks','fallback','model_fallbacks','models','temperature','top_p'])assert.equal(k in params,false)
 const review=await engine.respond(task('review'))
 assert.equal(review.effort,'high');assert.equal(sdk.calls[1].params.max_tokens,32000);assert.equal('format' in sdk.calls[1].params.output_config,false)
 assert.equal(sdk.made.length,1);assert.equal(sdk.made[0].maxRetries,1);assert.equal(sdk.made[0].apiKey,'test-only')
 assert.deepEqual(claudeChecked(review,'review'),review)
 assert.throws(()=>claudeChecked({...review,effort:'medium'},'review'),e=>e.aiCode==='model')
 assert.throws(()=>claudeChecked({...review,model:'claude-sonnet-5-5'},'review'),e=>e.aiCode==='model')
})

test('Claude｜换了型号、拒答、截断、格式不对都拒收，并给一句中文原因',async()=>{
 const cases=[
  [reply('连接成功',{model:'claude-sonnet-5-5'}),'wrongmodel'],
  [reply('',{stop_reason:'refusal',content:[]}),'refusal'],
  [reply('{"ids":[1',{stop_reason:'max_tokens'}),'cut'],
  [reply('{"ids":[1',{stop_reason:'pause_turn'}),'error'],
  [reply('   '),'rejected']
 ]
 for(const [answer,want] of cases)await reason(createClaude({sdk:fakeSdk(()=>answer),key:()=>'test-only'}).respond(task('test')),want)
 await reason(createClaude({sdk:fakeSdk(()=>reply('不是 JSON')),key:()=>'test-only'}).respond(task('menu')),'rejected')
 await reason(createClaude({sdk:fakeSdk(()=>reply('[1,2]')),key:()=>'test-only'}).respond(task('check')),'rejected')
 // 网站看到的中文原因。
 assert.equal(causeLabel(failure(claudeIssue({reason:'refusal'}))),'Claude 不肯回答，请换个说法')
 assert.equal(causeLabel(failure(claudeIssue({reason:'cut'}))),'未收到完整结果')
 assert.equal(causeLabel(failure(claudeIssue({reason:'wrongmodel'}))),'模型不对或没开放')
})

test('Claude｜没有密钥、没有组件、密钥不对、额度用完、忙、断网、超时都说清楚',async()=>{
 await reason(createClaude({sdk:fakeSdk(()=>reply('x')),key:()=>''}).respond(task('test')),'nokey')
 await reason(createClaude({sdk:null,key:()=>'test-only'}).respond(task('test')),'nosdk')
 await reason(createClaude({sdk:fakeSdk(()=>reply('x')),key:()=>'test-only'}).respond(task('nope')),'invalid')
 const map=[
  [S=>new S.AuthenticationError(401,{error:{type:'authentication_error'}}),'badkey'],
  [S=>new S.PermissionDeniedError(403,{error:{type:'permission_error'}}),'access'],
  [S=>new S.NotFoundError(404,{error:{type:'not_found_error'}}),'access'],
  [S=>new S.APIError(400,{error:{type:'invalid_request_error'}},'Your credit balance is too low to access the Anthropic API.'),'balance'],
  [S=>new S.APIError(402,{error:{type:'billing_error'}}),'balance'],
  [S=>new S.RateLimitError(429,{error:{type:'rate_limit_error',details:{error_code:'enforced_spend_limit_reached'}}}),'balance'],
  [S=>new S.RateLimitError(429,{error:{type:'rate_limit_error'}}),'busy'],
  [S=>new S.APIError(529,{error:{type:'overloaded_error'}}),'busy'],
  [S=>new S.APIConnectionTimeoutError('timeout'),'timeout'],
  [S=>new S.APIConnectionError('fetch failed'),'network'],
  [S=>new Error('odd'),'error']
 ]
 for(const [make,want] of map){
  const sdk=fakeSdk((p,o,S)=>{throw make(S)})
  await reason(createClaude({sdk,key:()=>'test-only'}).respond(task('test')),want)
  await reason(createClaude({sdk,key:()=>'test-only'}).probe(),want)
 }
 // 网站上显示的说法。
 for(const [code,text] of [['nokey','没有 Claude 密钥'],['badkey','Claude 密钥不对或已停用'],['balance','Claude 额度用完了'],['network','连不上 Claude，请检查网络'],['timeout','等太久超时了'],['busy','额度或速率受限'],['nosdk','未连接']])
  assert.equal(causeLabel(failure(claudeIssue({reason:code}))),text)
 // 密钥不对后会重新读密钥，换好密钥不用重开。
 let value='old',bad=true
 const sdk=fakeSdk((p,o,S)=>{if(bad)throw new S.AuthenticationError(401,{});return reply('连接成功')})
 const engine=createClaude({sdk,key:()=>value})
 await reason(engine.respond(task('test')),'badkey')
 value='new';bad=false
 assert.equal((await engine.respond(task('test'))).text,'连接成功')
 assert.deepEqual(sdk.made.map(o=>o.apiKey),['old','new'])
})

test('Claude｜超时和店主取消会停下请求，状态检查只查模型资料',async()=>{
 const hang=fakeSdk((p,opts,S)=>new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(new S.APIUserAbortError()),{once:true})))
 const engine=createClaude({sdk:hang,key:()=>'test-only'})
 await reason(engine.respond(task('test',{timeoutMs:30})),'timeout')
 const stop=new AbortController()
 const pending=engine.respond(task('test',{signal:stop.signal}))
 stop.abort()
 await reason(pending,'cancelled')
 const late=engine.respond(task('test'));engine.stopAll()
 await reason(late,'cancelled')
 const probe=fakeSdk(params=>params.probe?{id:params.probe,type:'model'}:assert.fail('不该生成'))
 const checker=createClaude({sdk:probe,key:()=>'test-only'})
 assert.equal(checker.hasKey(),true)
 assert.deepEqual(await checker.probe(),{connected:true,model:CLAUDE_MODEL})
 assert.equal(probe.calls[0].probe,CLAUDE_MODEL);assert.equal(probe.calls[0].opts.maxRetries,0)
 assert.equal(createClaude({sdk:probe,key:()=>''}).hasKey(),false)
 assert.equal(createClaude({sdk:null,key:()=>'test-only'}).hasKey(),false)
 await reason(createClaude({sdk:fakeSdk(()=>({id:'claude-sonnet-5-5'})),key:()=>'test-only'}).probe(),'wrongmodel')
})

// —— 真组件 + 假网络：核对线上真实发出去的请求和真实错误类 ——
const sse=events=>new Response(new ReadableStream({start(c){for(const [type,data] of events)c.enqueue(new TextEncoder().encode('event: '+type+'\ndata: '+JSON.stringify({type,...data})+'\n\n'));c.close()}}),{status:200,headers:{'content-type':'text/event-stream','request-id':'req_test'}})
const streamOf=(text,{model=CLAUDE_MODEL,stop='end_turn'}={})=>sse([
 ['message_start',{message:{id:'msg_test',type:'message',role:'assistant',model,content:[],stop_reason:null,stop_sequence:null,usage:{input_tokens:321,output_tokens:1,cache_read_input_tokens:0,cache_creation_input_tokens:0}}}],
 ['content_block_start',{index:0,content_block:{type:'thinking',thinking:'',signature:''}}],
 ['content_block_delta',{index:0,delta:{type:'thinking_delta',thinking:'先看菜单。'}}],
 ['content_block_delta',{index:0,delta:{type:'signature_delta',signature:'sig'}}],
 ['content_block_stop',{index:0}],
 ['content_block_start',{index:1,content_block:{type:'text',text:''}}],
 ...[...text].map(ch=>['content_block_delta',{index:1,delta:{type:'text_delta',text:ch}}]),
 ['content_block_stop',{index:1}],
 ['message_delta',{delta:{stop_reason:stop,stop_sequence:null},usage:{output_tokens:88}}],
 ['message_stop',{}]
])
const withFetch=handler=>{
 const seen=[]
 class Wired extends Real{constructor(o){super({...o,fetch:async(url,init)=>{seen.push({url:String(url),init});return handler(String(url),init)}})}}
 Wired.seen=seen
 return Wired
}
const failWith=(status,body)=>()=>new Response(JSON.stringify({type:'error',error:body}),{status,headers:{'content-type':'application/json','x-should-retry':'false'}})

test('Claude 真组件｜请求体、流式拆包、用量和型号核对',{skip:!Real&&'本机没装 personal-client 组件'},async()=>{
 const sdk=withFetch(()=>streamOf('{"ids":[1],"note":"热干面配蛋酒。"}'))
 const out=await createClaude({sdk,key:()=>'test-only'}).respond(task('menu'))
 assert.equal(out.text,'{"ids":[1],"note":"热干面配蛋酒。"}');assert.equal(out.model,CLAUDE_MODEL)
 assert.deepEqual(out.usage,{input:321,output:88,cacheRead:0,cacheWrite:0})
 const [{url,init}]=sdk.seen
 assert.equal(url,'https://api.anthropic.com/v1/messages')
 const body=JSON.parse(init.body)
 assert.equal(body.stream,true);assert.equal(body.model,CLAUDE_MODEL);assert.deepEqual(body.thinking,{type:'adaptive'})
 assert.deepEqual(body.output_config,{effort:'medium',format:{type:'json_schema',schema:claude.FORMATS.menu}})
 assert.equal('fallbacks' in body,false)
 const headers=new Headers(init.headers)
 // 这版组件把密钥放在 Authorization 里发送。
 const fake='test-only'
 assert.equal(headers.get('authorization'),'Bearer '+fake);assert.ok(headers.get('anthropic-version'))
 await reason(createClaude({sdk:withFetch(()=>streamOf('连接成功',{model:'claude-sonnet-5-5'})),key:()=>'test-only'}).respond(task('test')),'wrongmodel')
 await reason(createClaude({sdk:withFetch(()=>streamOf('',{stop:'refusal'})),key:()=>'test-only'}).respond(task('test')),'refusal')
 const probe=withFetch(()=>Response.json({id:CLAUDE_MODEL,type:'model',display_name:'Claude Opus 5.5',created_at:'2026-01-01T00:00:00Z'}))
 assert.deepEqual(await createClaude({sdk:probe,key:()=>'test-only'}).probe(),{connected:true,model:CLAUDE_MODEL})
 assert.equal(probe.seen[0].url,'https://api.anthropic.com/v1/models/claude-opus-5-5');assert.equal(probe.seen[0].init.method,'GET')
})

test('Claude 真组件｜真实错误类对得上中文原因',{skip:!Real&&'本机没装 personal-client 组件'},async()=>{
 const cases=[
  [failWith(401,{type:'authentication_error',message:'invalid x-api-key'}),'badkey'],
  [failWith(403,{type:'permission_error',message:'no access'}),'access'],
  [failWith(404,{type:'not_found_error',message:'model: claude-opus-5-5'}),'access'],
  [failWith(400,{type:'invalid_request_error',message:'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.'}),'balance'],
  [failWith(402,{type:'billing_error',message:'billing'}),'balance'],
  [failWith(429,{type:'rate_limit_error',message:'rate limited'}),'busy'],
  [failWith(529,{type:'overloaded_error',message:'Overloaded'}),'busy'],
  [()=>{throw new TypeError('fetch failed')},'network']
 ]
 for(const [handler,want] of cases)await reason(createClaude({sdk:withFetch(handler),key:()=>'test-only'}).respond(task('test')),want)
 const hang=withFetch((url,init)=>new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason??new DOMException('aborted','AbortError')),{once:true})))
 await reason(createClaude({sdk:hang,key:()=>'test-only'}).respond(task('test',{timeoutMs:40})),'timeout')
})
