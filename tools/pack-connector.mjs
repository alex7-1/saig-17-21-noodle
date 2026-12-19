// 打包本人电脑连接器 public/my-computer.zip（D-036）：员工连接器用 Claude Opus 5.5 写文字。
// 放进：link.cjs、claude.cjs、site.json、package.json、连接.cmd（转成 Windows 换行）和 Claude 官方组件的运行文件。
// 不放：account.cjs（旧 ChatGPT 登录，已停用）、类型和源码文件、任何密钥。密钥由使用者在自己电脑的 ANTHROPIC_API_KEY 里设置。
// 用法：先在 personal-client 里 npm ci，再 node tools/pack-connector.mjs [输出路径]。打完会解到临时目录实跑一遍（假网络，不花钱）。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import JSZip from 'jszip'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const client=path.join(root,'personal-client')
const out=path.resolve(process.argv[2]||path.join(root,'public','my-computer.zip'))
const SDK='@anthropic-ai/sdk'
const STAMP=new Date('2026-12-19T00:00:00+08:00')
const slash=p=>p.split(path.sep).join('/')

// 一次不联网的完整来回（查模型、流式生成、一次密钥错误），用来跟踪运行时真正加载的文件，也用来核对解开后的包。
const ROUND=`
const path=require('node:path')
async function run(dir){
const claude=require(path.join(dir,'claude.cjs'))
const Real=require(path.join(dir,'node_modules','@anthropic-ai','sdk'))
const event=(type,data)=>'event: '+type+'\\ndata: '+JSON.stringify({type,...data})+'\\n\\n'
const stream=text=>new Response([
 event('message_start',{message:{id:'msg_pack',type:'message',role:'assistant',model:claude.MODEL,content:[],stop_reason:null,stop_sequence:null,usage:{input_tokens:1,output_tokens:1}}}),
 event('content_block_start',{index:0,content_block:{type:'thinking',thinking:'',signature:''}}),
 event('content_block_delta',{index:0,delta:{type:'thinking_delta',thinking:'看菜单'}}),
 event('content_block_delta',{index:0,delta:{type:'signature_delta',signature:'s'}}),
 event('content_block_stop',{index:0}),
 event('content_block_start',{index:1,content_block:{type:'text',text:''}}),
 event('content_block_delta',{index:1,delta:{type:'text_delta',text}}),
 event('content_block_stop',{index:1}),
 event('message_delta',{delta:{stop_reason:'end_turn',stop_sequence:null},usage:{output_tokens:2}}),
 event('message_stop',{})
].join(''),{headers:{'content-type':'text/event-stream'}})
let mode='ok'
class Wired extends Real{constructor(o){super({...o,fetch:async(url,init)=>{
 if(String(url).includes('/v1/models/'))return Response.json({id:claude.MODEL,type:'model'})
 if(mode==='bad')return new Response(JSON.stringify({type:'error',error:{type:'authentication_error',message:'invalid'}}),{status:401,headers:{'content-type':'application/json','x-should-retry':'false'}})
 if(JSON.parse(init.body).stream!==true)throw new Error('not streaming')
 return stream('{"ids":[1],"note":"先尝尝热干面。"}')
}})}}
 const engine=claude.createClaude({sdk:Wired,key:()=>'pack-check'})
 await engine.probe()
 const r=await engine.respond({task:'menu',instruction:'按菜单推荐。',input:'{"菜单":[]}'})
 if(r.model!==claude.MODEL||r.text!=='{"ids":[1],"note":"先尝尝热干面。"}')throw new Error('round failed')
 mode='bad'
 const bad=await engine.respond({task:'test',instruction:'回复连接成功。',input:'测试'}).then(()=>null,e=>e.reason)
 if(bad!=='badkey')throw new Error('error mapping failed')
 if(typeof require('node:child_process').spawn!=='function')throw new Error('node')
 return Object.keys(require.cache)
}
module.exports=run
if(require.main===module)run(process.argv[2]).then(()=>console.log('round ok'),e=>{console.error('round failed:',e.message);process.exit(1)})
`

function walk(dir,keep,base=dir,list=[]){
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  const full=path.join(dir,e.name)
  if(e.isDirectory())walk(full,keep,base,list)
  else if(keep(slash(path.relative(base,full))))list.push(full)
 }
 return list
}
const isLicense=name=>/^licen[sc]e/i.test(path.basename(name))

async function main(){
 const modules=path.join(client,'node_modules')
 if(!fs.existsSync(path.join(modules,SDK,'package.json')))throw new Error('personal-client 里还没装 Claude 组件，请先 npm ci')
 const want=JSON.parse(fs.readFileSync(path.join(client,'package.json'),'utf8')).dependencies[SDK]
 const have=JSON.parse(fs.readFileSync(path.join(modules,SDK,'package.json'),'utf8')).version
 if(want!==have)throw new Error('组件版本不对：要 '+want+'，装的是 '+have)

 // 1. 跟踪运行时加载的文件。
 const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'noodle-pack-'))
 const roundFile=path.join(scratch,'round.cjs')
 fs.writeFileSync(roundFile,ROUND)
 const traced=await createRequire(import.meta.url)(roundFile)(client)
 const loaded=traced.filter(f=>f.startsWith(modules+path.sep)).map(f=>slash(path.relative(client,f)))
 const packages=new Set(loaded.map(f=>f.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)\//)[1]))
 packages.add(SDK)

 // 2. 选文件：官方组件放全部 CommonJS 运行文件（避免漏掉按需加载的部分），其他依赖放实际加载的文件。
 const files=new Map()
 const add=(name,data)=>files.set(name,data)
 for(const f of ['link.cjs','claude.cjs','site.json','package.json'])add(f,fs.readFileSync(path.join(client,f)))
 add('连接.cmd',Buffer.from(fs.readFileSync(path.join(client,'连接.cmd'),'utf8').replace(/\r?\n/g,'\r\n'),'utf8'))
 for(const pkg of packages){
  const dir=path.join(modules,pkg)
  const keep=pkg===SDK?rel=>!rel.startsWith('src/')&&!rel.startsWith('bin/')&&(/\.(c?js|json)$/.test(rel)&&!/\.d\.(c|m)?ts$/.test(rel)||isLicense(rel)):
   rel=>rel==='package.json'||isLicense(rel)||loaded.includes('node_modules/'+pkg+'/'+rel)
  for(const full of walk(dir,keep))add(slash(path.relative(client,full)),fs.readFileSync(full))
 }

 // 3. 不许带密钥和旧登录。
 const envKey=String(process.env.ANTHROPIC_API_KEY||'')
 for(const [name,data] of files){
  if(/(^|\/)(account\.cjs|\.env[^/]*|.*\.pem)$/.test(name))throw new Error('不该打包的文件：'+name)
  const text=data.toString('latin1')
  if(/sk-ant-[A-Za-z0-9_-]{16,}/.test(text)||envKey&&text.includes(envKey))throw new Error('发现像密钥的内容：'+name)
 }

 // 4. 写包（固定时间，内容不变则包不变）。
 const zip=new JSZip()
 for(const [name,data] of [...files].sort(([a],[b])=>a<b?-1:1))zip.file(name,data,{date:STAMP,createFolders:false})
 const body=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:9},platform:'DOS'})
 fs.mkdirSync(path.dirname(out),{recursive:true})
 fs.writeFileSync(out+'.tmp',body);fs.renameSync(out+'.tmp',out)

 // 5. 解到临时目录，用全新的 node 进程跑一遍。
 const unpacked=path.join(scratch,'unpacked')
 const back=await JSZip.loadAsync(fs.readFileSync(out))
 for(const [name,entry] of Object.entries(back.files)){
  if(entry.dir)continue
  if(name.includes('..')||path.isAbsolute(name))throw new Error('包里路径不对：'+name)
  const target=path.join(unpacked,...name.split('/'))
  fs.mkdirSync(path.dirname(target),{recursive:true})
  fs.writeFileSync(target,await entry.async('nodebuffer'))
 }
 if(!fs.readFileSync(path.join(unpacked,'连接.cmd'),'utf8').includes('\r\n'))throw new Error('连接.cmd 换行不对')
 const check=spawnSync(process.execPath,[roundFile,unpacked],{encoding:'utf8',cwd:scratch,env:{...process.env,ANTHROPIC_API_KEY:'',NODE_USE_ENV_PROXY:''},timeout:60000})
 if(check.status!==0||!check.stdout.includes('round ok'))throw new Error('解开后跑不起来：'+(check.stderr||check.stdout).slice(0,400))
 const linkCheck=spawnSync(process.execPath,['--check',path.join(unpacked,'link.cjs')],{encoding:'utf8'})
 if(linkCheck.status!==0)throw new Error('link.cjs 语法不对')
 fs.rmSync(scratch,{recursive:true,force:true})
 const kb=n=>(n/1024).toFixed(0)+' KB'
 console.log('连接器已打包：'+slash(path.relative(root,out))+'，'+files.size+' 个文件，'+kb(body.length)+'（解开 '+kb([...files.values()].reduce((s,b)=>s+b.length,0))+'）')
 console.log('组件 '+SDK+' '+have+'；依赖：'+[...packages].filter(p=>p!==SDK).join('、')+'；未发现密钥；解开后实跑通过。')
}
main().catch(e=>{console.error('打包失败：'+e.message);process.exit(1)})
