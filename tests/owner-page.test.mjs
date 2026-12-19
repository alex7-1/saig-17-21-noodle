import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {ownerConsole} from '../tools/plan-page.mjs'

// 使用一次性回环端口和替身引擎。不读真实密钥、不访问外部网络。
async function openPage(t,{key=true,fail=null,until}={}){
 const probe=createServer()
 probe.listen(0,'127.0.0.1')
 await once(probe,'listening')
 const {port}=probe.address()
 await new Promise(resolve=>probe.close(resolve))
 const calls=[]
 const engine={
  hasKey(){return key},
  async probe(){calls.push('probe');if(fail)throw Object.assign(Error('x'),{reason:fail});return {connected:true,model:'claude-opus-5-5'}},
  async respond(){throw new Error('页面不能触发生成')}
 }
 const {site,base,plan}=ownerConsole({port,engine,until})
 assert.equal(plan,engine)
 site.listen(port,'127.0.0.1')
 await once(site,'listening')
 t.after(()=>{site.closeAllConnections();site.close()})
 const request=(path,headers={},method='GET')=>fetch(base+path,{method,headers,redirect:'manual'})
 const home=await request('/')
 const cookie=home.headers.get('set-cookie').split(';')[0]
 const headers={origin:base,'sec-fetch-site':'same-origin',cookie}
 return {request,headers,home,calls}
}

test('店主助手｜显示 Claude 密钥和连通，重新检查只查模型资料，页面不显示密钥',async t=>{
 const {request,headers,home,calls}=await openPage(t)
 assert.equal(home.status,200)
 // 浏览器会将 no-referrer 页原生 POST 的 Origin 置为 null。
 assert.equal(home.headers.get('referrer-policy'),'same-origin')
 assert.equal(home.headers.get('cache-control'),'no-store')
 assert.match(home.headers.get('set-cookie'),/HttpOnly; SameSite=Lax/)
 const html=await home.text()
 assert.match(html,/Claude Opus 5\.5/)
 assert.match(html,/密钥已找到/)
 assert.doesNotMatch(html,/ChatGPT|OpenAI|auth\.openai\.com/)
 assert.match(html,/<form method="post" action="\/recheck">/)
 assert.equal(html.includes(headers.cookie.split('=')[1]),false)
 assert.equal((html.match(/rel="noopener noreferrer"/g)||[]).length,1)
 const res=await request('/recheck',headers,'POST')
 assert.equal(res.status,303);assert.equal(res.headers.get('location'),'/')
 assert.match(await (await request('/',headers)).text(),/店主文字已接通[\s\S]*连通正常/)
 assert.deepEqual(calls,['probe'])
})

test('店主助手｜没有密钥或连不上时说清原因',async t=>{
 const none=await openPage(t,{key:false})
 assert.match(await none.home.text(),/店主文字未接通[\s\S]*密钥没找到[\s\S]*ANTHROPIC_API_KEY/)
 const broken=await openPage(t,{fail:'balance'})
 await broken.home.text()
 await broken.request('/recheck',broken.headers,'POST')
 assert.match(await (await broken.request('/',broken.headers)).text(),/连不上 · Claude 额度用完了/)
 const over=await openPage(t,{until:Date.now()-1})
 assert.match(await over.home.text(),/演练已结束/)
 await over.request('/recheck',over.headers,'POST')
 assert.deepEqual(over.calls,[])
})

test('店主助手｜拦住异常来源、跨站和遗失会话，旧授权地址只回首页',async t=>{
 const {request,headers,home,calls}=await openPage(t)
 await home.text()
 for(const overrides of [{origin:'null'},{origin:''},{origin:'https://example.invalid'},{'sec-fetch-site':'cross-site'},{'sec-fetch-site':'same-site'},{cookie:''}]){
  const res=await request('/recheck',{...headers,...overrides},'POST')
  assert.equal(res.status,403)
  assert.equal(res.headers.get('set-cookie'),null)
  assert.equal(res.headers.get('referrer-policy'),'no-referrer')
  assert.match(await res.text(),/href="\/">回到首页/)
 }
 for(const path of ['/authorize','/seen','/signout?ref=sample','/auth/callback','/welcome','/recheck']){
  const retry=await request(path)
  assert.equal(retry.status,303)
  assert.equal(retry.headers.get('location'),'/')
 }
 assert.equal((await request('/other')).status,404)
 assert.deepEqual(calls,[])
})
