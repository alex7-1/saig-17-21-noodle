import {spawn} from 'node:child_process'
import {createRequire} from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import {createApp} from '../server.js'
import {ownerConsole} from './plan-page.mjs'
const root=fileURLToPath(new URL('../',import.meta.url))
process.chdir(root)
const check=process.argv.includes('--check')
const port=check&&process.argv.includes('--ephemeral')?0:18717
// Standalone demonstration. Never connect a portable copy to an existing shop or its external connectors.
for(const name of Object.keys(process.env))if(name.startsWith('NOODLE_')||name.startsWith('STUDIO_'))delete process.env[name]
process.env.TZ='Asia/Shanghai'
if(!check)process.env.NOODLE_WARM='1'
for(const [name,type] of [['STUDIO_SANS','Sans'],['STUDIO_SERIF','Serif']]){
 const font=path.join(root,'runtime','fonts','Noto'+type+'SC.ttf')
 if(fs.existsSync(font))process.env[name]=font
}
const folder=path.join(root,'data','demo')
const open=file=>{
 if(!check&&process.platform==='win32'){
  const p=spawn(path.join(process.env.SystemRoot,'explorer.exe'),[file],{stdio:'ignore',detached:true,windowsHide:true})
  p.once('error',()=>console.log('请在本机打开下面的入口。'))
  p.unref()
 }
}
let shop,server,consoleSite
async function main(){
 // 店主文字用本机的 Claude 密钥（D-036）。没有密钥或组件时，店主功能退回本店规则，其余照常。
 let localOwner=null
 if(!check&&process.platform==='win32'){
  try{
   const {createClaude}=createRequire(import.meta.url)('../personal-client/claude.cjs')
   const engine=createClaude()
   const office=ownerConsole({engine,port:18939})
   office.site.listen(office.port,'127.0.0.1')
   await once(office.site,'listening')
   consoleSite=office.site;localOwner=engine
   if(!engine.hasKey())console.log('没有找到 Claude 密钥，店主文字暂用本店规则。')
  }catch{console.log('本机店主页未开启。其余功能可继续使用。')}
 }
 shop=createApp({demo:true,dataDir:folder,aiOptions:{localOwner}})
 server=shop.app.listen(port,'127.0.0.1')
 await once(server,'listening')
 const here='http://127.0.0.1:'+server.address().port
 const ready=await fetch(here+'/health')
 if(!ready.ok||!(await ready.json()).demo)throw new Error('health')
 let entry=here+'/staff'
 console.log('一碗江城　｜　本机演练店')
 console.log('数据只在这台电脑，演练不扣款。使用时请保留此窗口。')
 console.log('本机菜单　'+here+'/')
 console.log('本机后台　'+entry)
 if(fs.existsSync(shop.access.claimFile)){
  const one=fs.readFileSync(shop.access.claimFile,'utf8').trim()
  if(!/^[\w-]{32,100}$/.test(one))throw Error('invalid setup code')
  const card=path.join(folder,'private','开通店主.html')
  fs.writeFileSync(card,'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width, initial-scale=1"><title>开通本机店主</title><style>body{margin:10vw auto;padding:20px;max-width:480px;color:#164134;background:#fff8ed;font:17px/1.75 "Microsoft YaHei",sans-serif}main{background:white;border:1px solid #e8ddc6;border-radius:20px;padding:32px}h1{font-size:28px}a{display:block;color:white;text-align:center;padding:13px;background:#b44324;text-decoration:none;border-radius:12px;font-weight:bold}</style><main><b>一碗江城　·　本机演练</b><h1>开通本机店主</h1><p>这里是电脑上的独立演练店，数据与手机扫码的门店分开保存。请自行设置本机账号和密码。</p><p>此页只给店主本人使用，成功开通后失效。</p><a rel="noreferrer" href="'+here+'/staff#setup='+one+'">开通店主</a></main></html>',{mode:0o600})
  console.log('首次开通　请打开 data 里的 demo 文件夹，再到 private 里双击“开通店主”。')
  entry=card
 }
 open(entry)
 console.log('要停止服务，请按 Ctrl+C。')
 const stop=()=>{consoleSite?.close();server.closeAllConnections();server.close();shop.dispose();process.exit(0)}
 process.once('SIGINT',stop)
 process.once('SIGTERM',stop)
}
main().catch(err=>{
 console.error(err.code==='EADDRINUSE'?'本机端口已用。请先关闭原来的演练窗口。':'启动失败，请完整解压到可以写入的文件夹。')
 process.exit(1)
})
