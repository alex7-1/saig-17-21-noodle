import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
import express from 'express'
import {readings, tips, tuntun} from '../server/tuntun.js'

const source = readFileSync(new URL('../public/tuntun-reader.js', import.meta.url), 'utf8')
const topics = Object.fromEntries(Object.entries(tips).map(([id, rows]) => [id, ['', '', ...rows]]))
const text = readings.get('17-0-yuan')
const tick = async () => { for (let i = 0; i < 15; i++) await Promise.resolve() }
function fixture({voices = [], ua = '', native = 'ok', network, state = 'running', context = true} = {}) {
  const calls = [], notices = [], nodes = [], timers = new Map(), utterances = []
  let next = 0
  const response = {ok:true, headers:{get:()=>'audio/wav'}, arrayBuffer:async()=>new ArrayBuffer(16)}
  const target = {speaking:false, setAttribute(){this.speaking=true}, removeAttribute(){this.speaking=false}}
  class AudioContext {
    state = state; sampleRate = 22050; destination = {}
    resume() { return Promise.resolve() }
    createBuffer() { return {silent:true} }
    async decodeAudioData() { return {duration:2} }
    createBufferSource() {
      const node = {playbackRate:{value:1}, connect(){}, disconnect(){}, start(){this.started=true}, stop(){this.stopped=true}}
      nodes.push(node)
      return node
    }
  }
  const engine = {
    getVoices:()=>voices,
    cancel(){},
    speak(utterance) {
      utterances.push(utterance)
      if (native === 'throw') throw Error('unavailable')
      if (native === 'error') utterance.onerror()
      if (native === 'ok') utterance.onstart()
    }
  }
  const window = {speechSynthesis:engine, SpeechSynthesisUtterance:class {constructor(value){this.text=value}}}
  if (context) window.AudioContext = AudioContext
  vm.runInNewContext(source, {
    window, navigator:{userAgent:ua}, AbortController, URL,
    setTimeout(fn, ms){const id=++next;timers.set(id,{fn,ms});return id},
    clearTimeout(id){timers.delete(id)},
    fetch:async (url, options) => { calls.push({url:String(url), options}); return network ? network(url, options) : response }
  })
  const player = window.NoodleTuntunReader({topics, base:'https://shop.invalid/saig/17/api/tuntun/reading/', notify:message=>notices.push(message)})
  return {player, calls, notices, target, timers, utterances, audio:()=>nodes.filter(n=>!n.buffer?.silent), fire(ms){for(const [id,t] of [...timers])if(t.ms===ms){timers.delete(id);t.fn()}}}
}
const chinese = [{lang:'zh-CN', localService:true, name:'Chinese'}]

test('豚豚 · 四种性格与五题两条建议全部匹配当前组件，禁止自填文字', async () => {
  const bundle = readFileSync(new URL('../public/tuntun-noodle.js', import.meta.url), 'utf8')
  const assetLine = bundle.split('\n').find(line=>line.startsWith('const assets='))
  const assets = JSON.parse(assetLine.slice('const assets='.length).replace(/;$/, ''))
  assert.deepEqual(Object.fromEntries(Object.entries(assets.topics).map(([id,row])=>[id,row.slice(2)])), tips)
  assert.equal(readings.size, 40)
  for (const [reference, value] of readings) {
    const f = fixture()
    assert.equal(f.player.speak(value, 'sweet', f.target), true)
    await tick()
    assert.equal(new URL(f.calls[0].url).pathname, '/saig/17/api/tuntun/reading/'+reference)
    assert.equal(f.calls[0].options.credentials, 'omit')
    assert.equal(f.calls[0].options.body, undefined)
    assert.equal(f.audio().filter(n=>n.started).length, 1)
    f.player.stop()
  }
  const f = fixture()
  assert.equal(f.player.speak('任意输入的测试文字', 'sweet', f.target), false)
  assert.equal(f.calls.length, 0)
})
test('豚豚 · 缺少本机中文声音时取得当前整句音频', async () => {
  const f = fixture()
  f.player.speak(text, 'spark', f.target)
  await tick()
  assert.equal(f.calls.length, 1)
  assert.equal(f.target.speaking, true)
  assert.equal(f.notices.at(-1), '')
  f.audio()[0].onended()
  assert.equal(f.target.speaking, false)
  assert.equal(f.timers.size, 0)
})
test('豚豚 · 微信即使报告有中文声音，也走门店音频', async () => {
  const f = fixture({voices:chinese, ua:'MicroMessenger'})
  f.player.speak(text, 'calm', f.target)
  await tick()
  assert.equal(f.utterances.length, 0)
  assert.equal(f.calls.length, 1)
  f.player.stop()
})
test('豚豚 · 可用的本机中文声音正常朗读，不多请求音频', async () => {
  const f = fixture({voices:chinese})
  f.player.speak(text, 'bright', f.target)
  await tick()
  assert.equal(f.utterances[0].text, text)
  assert.equal(f.calls.length, 0)
  f.utterances[0].onend()
  assert.equal(f.target.speaking, false)
})
for (const native of ['error','throw','silent']) test('豚豚 · 本机朗读'+native+'后仅备用播放一次', async () => {
  const f = fixture({voices:chinese, native})
  f.player.speak(text, 'sweet', f.target)
  if (native === 'silent') f.fire(1800)
  await tick()
  assert.equal(f.calls.length, 1)
  assert.equal(f.audio().filter(n=>n.started).length, 1)
  f.player.stop()
})
test('豚豚 · 声音列表延迟出现时，下一次点击可恢复本机声音', async () => {
  const voices = [], f = fixture({voices})
  f.player.speak(text, 'sweet', f.target)
  await tick()
  f.player.stop()
  voices.push(...chinese)
  f.player.speak(text, 'sweet', f.target)
  assert.equal(f.calls.length, 1)
  assert.equal(f.utterances.length, 1)
  f.player.stop()
})
test('豚豚 · 关闭或换题后迟到的音频不播放', async () => {
  let respond
  const f = fixture({network:()=>new Promise(resolve=>{respond=resolve})})
  f.player.speak(text, 'sweet', f.target)
  f.player.stop()
  assert.equal(f.calls[0].options.signal.aborted, true)
  respond({ok:true, headers:{get:()=>'audio/wav'}, arrayBuffer:async()=>new ArrayBuffer(16)})
  await tick()
  assert.equal(f.audio().length, 0)
  assert.equal(f.timers.size, 0)
})
test('豚豚 · 连点只播最后一句，旧播放节点被停止', async () => {
  const f = fixture()
  f.player.speak(text, 'sweet', f.target)
  await tick()
  const first = f.audio()[0]
  f.player.speak(readings.get('17-1-wen'), 'calm', f.target)
  await tick()
  assert.equal(first.stopped, true)
  assert.equal(f.calls.length, 2)
  assert.equal(f.audio().filter(n=>n.started&&!n.stopped).length, 1)
  f.player.stop()
})
test('豚豚 · 请求失败及等候超时有提示，不冒充已播放', async () => {
  const failed = fixture({network:async()=>({ok:false})})
  failed.player.speak(text, 'sweet', failed.target)
  await tick()
  assert.equal(failed.notices.at(-1), '暂时读不了')
  assert.equal(failed.target.speaking, false)
  const slow = fixture({network:()=>new Promise(()=>{})})
  slow.player.speak(text, 'sweet', slow.target)
  slow.fire(30000)
  assert.equal(slow.notices.at(-1), '请稍后再听')
  assert.equal(slow.calls[0].options.signal.aborted, true)
})
test('豚豚 · 系统阻止播放时提示重新点击，不假报有声', async () => {
  const f = fixture({state:'suspended'})
  f.player.speak(text, 'sweet', f.target)
  await tick()
  assert.equal(f.notices.at(-1), '请再点朗读')
  assert.equal(f.target.speaking, false)
  assert.equal(f.audio().length, 0)
})
test('豚豚 · 门店音频仅接受固定编号，不接受正文、其他题目或写请求', async () => {
  const app = express(), synthesized = []
  const ctx = {app, buddyAudio:async value=>{synthesized.push(value);return Buffer.from('RIFF-test-audio')}}
  tuntun(ctx)
  app.use((req,res)=>res.sendStatus(404))
  app.use((e,req,res,next)=>res.status(e.status||500).json({error:e.publicMessage||'error'}))
  const server = app.listen(0,'127.0.0.1')
  await once(server,'listening')
  const base = 'http://127.0.0.1:'+server.address().port+'/api/tuntun/reading/'
  try {
    const response = await fetch(base+'17-0-yuan')
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /audio\/wav/)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.equal(await response.text(), 'RIFF-test-audio')
    assert.deepEqual(synthesized, [text])
    for (const ref of ['17-2-yuan','22-0-yuan','17-0-self','17-0-yuan?text=arbitrary','unknown']) assert.equal((await fetch(base+ref)).status,404)
    assert.equal((await fetch(base+'17-0-yuan',{method:'POST'})).status,404)
    assert.equal(synthesized.length, 1)
    delete ctx.buddyAudio
    assert.equal((await fetch(base+'17-0-yuan')).status,503)
  } finally { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)) }
})
test('豚豚 · 两个入口先加载面馆副本，原共享脚本重复加载不能再挂组件', () => {
  for (const name of ['index.html','staff.html']) {
    const html = readFileSync(new URL('../public/'+name, import.meta.url), 'utf8')
    assert.ok(html.indexOf('src="./tuntun-reader.js"') < html.indexOf('src="./tuntun-noodle.js"'))
    assert.ok(html.indexOf('src="./tuntun-noodle.js"') < html.indexOf('</body>'))
  }
  const bundle = readFileSync(new URL('../public/tuntun-noodle.js', import.meta.url), 'utf8')
  assert.ok(bundle.includes("route!=='noodle'"))
  assert.ok(bundle.includes("document.querySelector('[data-tuntun-dock]')"))
  assert.ok(bundle.includes("if(doc.hidden)stop()"))
  assert.ok(bundle.includes("reader?.stop()"))
})
