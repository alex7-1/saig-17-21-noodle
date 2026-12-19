// 本机店主页（原机 18938，电脑演练版 18939）。店主文字改用 Claude Opus 5.5 后（D-036）不再需要 ChatGPT 授权，
// 这页只显示本机 Claude 密钥在不在、能不能连通，可以“重新检查”（查模型资料，不花额度）。密钥本身从不显示。
// engine 是 personal-client/claude.cjs 的 createClaude 结果，由启动脚本传入。
import http from 'node:http'
import {randomBytes} from 'node:crypto'
import {CLAUDE_LABEL,OWNER_PORT,failure,claudeIssue} from '../server/astra.js'
import {causeLabel} from '../server/shop-ai.js'
const title='一碗江城 · 店主助手'
export function ownerConsole({engine,port=OWNER_PORT,until}={}){
 if(typeof engine?.probe!=='function'||typeof engine?.hasKey!=='function')throw new Error('engine required')
 const host='127.0.0.1:'+port,base='http://'+host
 let last=null
 async function recheck(){
  try{await engine.probe();last={ok:true,at:Date.now()}}
  catch(e){last={ok:false,at:Date.now(),why:causeLabel(failure(claudeIssue(e)))}}
  return last
 }
 const site=http.createServer({requestTimeout:30000,headersTimeout:10000},async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Content-Security-Policy',"default-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; style-src 'unsafe-inline'")
  if(req.headers.host!==host||req.socket.remoteAddress!=='127.0.0.1'){res.writeHead(403);return res.end()}
  let u
  try{u=new URL(req.url,base)}catch{res.writeHead(400);return res.end()}
  if(u.origin!==base){res.writeHead(403);return res.end()}
  const next=to=>{res.writeHead(303,{location:to});res.end()}
  const sid=req.headers.cookie?.match(/(?:^|; *)noodle_plan_local=([a-f0-9]{64})(?:;|$)/)?.[1]
  function page(heading,body,status=200){
   // 只允许同源表单带回本机来源。站外链接不发送来源。
   if(status===200){
    res.setHeader('Referrer-Policy','same-origin')
    if(!sid)res.setHeader('Set-Cookie','noodle_plan_local='+randomBytes(32).toString('hex')+'; Path=/; HttpOnly; SameSite=Lax')
   }
   res.writeHead(status,{'content-type':'text/html; charset=utf-8'})
   res.end('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+'</title><style>'+
   '*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f3ea;color:#113e34;font:16px/1.65 "Microsoft YaHei",sans-serif}main{padding:clamp(20px,5vw,40px);width:min(94vw,540px);margin:24px auto;background:#fffefa;box-shadow:0 10px 40px #173a2c14;border-radius:22px;border-top:6px solid #145341}header,section{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}header{color:#ac401d;font-weight:bold}header span{font-size:13px;border-radius:6px;background:#ffedc8;color:#8e5210;padding:4px 8px}h1{font-size:27px;margin:17px 0 6px}p{margin:9px 0 16px;color:#49635b}button,a{display:inline-flex;align-items:center;justify-content:center;min-height:46px;font:inherit;border:none;border-radius:10px;padding:8px 14px;text-decoration:none;cursor:pointer;background:#135644;color:#fff}button{width:100%;font-weight:600}a{font-size:14px;color:#135644;background:#e6f0e9}form{margin:10px 0}details{margin:18px 0;font-size:14px;color:#526960}summary{cursor:pointer}small{display:block;color:#546a5f;font-size:13px}.sub{padding:9px 13px;background:#edf2eb;border-radius:9px}hr{border:none;border-top:1px solid #dfe4da;margin:20px 0}</style>'+
   '<main><header>'+title+'<span>仅本机</span></header><h1>'+heading+'</h1>'+body+'<hr><section><a href="https://platform.claude.com/" target="_blank" rel="noopener noreferrer">查看 Claude 用量</a></section></main></html>')
  }
  // 旧版授权页的地址（授权、回调、断开等）一律回首页，不做任何操作。
  if(req.method==='GET'&&u.pathname!=='/'){
   if(['/authorize','/seen','/signout','/auth/callback','/welcome','/check','/again','/disconnected','/unsupported','/busy','/recheck'].includes(u.pathname))return next('/')
   res.writeHead(404);return res.end()
  }
  if(req.method==='POST'){
   const from=req.headers['sec-fetch-site']
   if(!sid||req.headers.origin!==base||(from&&from!=='same-origin')){
    return page('请重新打开','<p>未能核对本机页面，本次操作没有生效。请从店主助手首页重试。</p><a href="/">回到首页</a>',403)
   }
   if(u.pathname!=='/recheck'){res.writeHead(404);return res.end()}
   if(!(until&&Date.now()>=until))await recheck()
   return next('/')
  }
  if(req.method!=='GET'){res.writeHead(404);return res.end()}
  if(until&&Date.now()>=until)return page('演练已结束','<p>已停止模型调用。</p>')
  const key=engine.hasKey()
  const state=!key?'没有找到 Claude 密钥。请在 Windows“编辑账户的环境变量”里设置 ANTHROPIC_API_KEY，再重开这个窗口。':
   !last?'还没检查过连通，点下面“重新检查”。':last.ok?'连通正常 · '+new Date(last.at).toLocaleTimeString('zh-CN',{hour12:false}):'连不上 · '+last.why
  return page(key&&last?.ok?'店主文字已接通':'店主文字未接通',
   '<b>'+CLAUDE_LABEL+'</b>'+
   '<p>你在店主后台主动发起的菜单试问、评价复核、回复、早会和文案，用本机的 Claude 密钥生成，按用量计费。顾客问答仍用门店开发者余额；员工用自己的连接器。</p>'+
   '<p class="sub">'+(key?'密钥已找到':'密钥没找到')+'<br>'+state+'</p>'+
   '<form method="post" action="/recheck"><button>重新检查</button></form>'+
   '<details><summary>密钥与隐私</summary><p>仅供本人使用。密钥只在这台电脑读取，不显示、不写进文件，也不发给网站。只把你主动选择的菜单、评价摘要、经营汇总或配文资料发给 Anthropic。重新检查只查模型资料，不花额度。</p></details>'+
   '<small>仅限店主在自己的电脑操作。</small>')
 })
 return {site,plan:engine,engine,port,base,recheck}
}
