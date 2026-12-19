'use strict'
// 员工本人电脑连接器：网页交来的文字任务（员工文案、后厨鼓劲说笑、本人连接测试）交给 Claude Opus 5.5。
// 原来的 Codex 通道（account.cjs）不再打包；这个产品的连接器没有画图任务。
const claude=require('./claude.cjs')
const {spawn}=require('node:child_process')
const {createServer}=require('node:http')
const {site,name,type}=require('./site.json')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
let worker='',stop=false
const start=Date.now()
async function api(action,data={}){
 const response=await fetch(site+'personal/'+action,{method:'POST',headers:{'content-type':'application/json','x-my-worker':worker},redirect:'error',signal:AbortSignal.timeout(32000),body:JSON.stringify(data)})
 if(response.status===401)stop=true
 if(!response.ok)throw Error('offline')
 return response.json()
}
function openBrowser(code){
 const server=createServer((req,res)=>{
   if(req.method!=='GET'||req.headers.host!=='127.0.0.1:'+server.address().port||req.url!=='/'||req.headers.origin||req.headers['sec-fetch-site']==='cross-site'){res.writeHead(403);res.end();return}
   res.writeHead(303,{'Referrer-Policy':'no-referrer','Cache-Control':'no-store',Location:site+'#connect='+code})
   res.end();server.close()
 })
 server.listen(0,'127.0.0.1',()=>{
   // 只把本地入口交给系统浏览器，配对码不进入命令行。
   const dest='http://127.0.0.1:'+server.address().port+'/'
   spawn('rundll32.exe',['url.dll,FileProtocolHandler',dest],{windowsHide:true,stdio:'ignore'}).on('error',()=>{})
   setTimeout(()=>server.close(),30000).unref()
 })
}
// 网页最多等 76 秒，这里留出回传时间。
const JOB_MS=70000
async function run(){
 console.log(name+' · 请只连接你自己的网页。密钥留在本机，关闭此窗口即停止连接。')
 if(type!=='meal')throw Object.assign(Error('这个连接器只给一碗江城使用。'),{reason:'invalid'})
 // 只查密钥能不能用这个模型，不花额度。
 await claude.probe()
 console.log('文字由 '+claude.LABEL+' 生成。')
 const a=await api('start')
 worker=a.secret
 if(!/^[a-f0-9]{18}$/.test(a.code))throw Error()
 console.log('在网页中确认连接。手机配对码五分钟内有效，请勿转发。\n'+a.code.match(/.{6}/g).join('-'))
 if(process.argv.includes('--open'))openBrowser(a.code)
 let linked=false
 while(!stop&&Date.now()-start<21600000){
  let j
  try{j=await api('poll')}catch{await sleep(2500);continue}
  if(j.linked&&!linked){linked=true;console.log('已配对，请保留这个窗口。')}
  if(!j.id)continue
  let value=null
  try{
   const d=j.data
   if(!linked||j.kind!=='meal'||JSON.stringify(d).length>85000||!d||typeof d!=='object')throw claude.fault('invalid')
   const r=await claude.respond({task:d.task,instruction:d.instruction,input:d.input,timeoutMs:JOB_MS})
   value=r.text
  }catch(e){console.log('本次未完成：'+(e?.reason?e.message:claude.messages.error))}
  await api('done',{id:j.id,value}).catch(()=>{})
 }
}
async function quit(){stop=true;claude.stopAll();if(worker)await api('bye').catch(()=>{});process.exit(0)}
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,quit)
run().then(quit).catch(e=>{console.error((e?.reason?e.message+'\n':'')+'请确认已安装 Node.js 24、本机已设置 Claude 密钥（ANTHROPIC_API_KEY），网络可用。');process.exitCode=1})
