// 公开库导出：只从本机 git 已提交的内容（HEAD）按白名单挑文件，写到仓库外的空目录，并扫一遍不该公开的东西。
// 用法：
//   node tools/public-export.mjs            只列清单和扫描结果，不写文件
//   node tools/public-export.mjs <空目录>   写出公开版（目录必须在仓库外，且为空或不存在）
// 扫描只打印“哪类、几处、在哪个文件”，不打印命中的内容。发现密钥、邮箱、手机号、本机用户路径时不写出。
// 推到 GitHub 要另经本人同意，这个脚本不联网。
import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync,readdirSync,existsSync} from 'node:fs'
import path from 'node:path'
import {userInfo,homedir} from 'node:os'
import {fileURLToPath} from 'node:url'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const git=(args,opts={})=>execFileSync('git',['-C',root,...args],{maxBuffer:256*1024*1024,...opts})

// 白名单：只有这些会进公开库。比赛服务器配置、发布记录、项目记忆、协作约定、规则文件都不在里面。
const FILES=['README.md','package.json','package-lock.json','server.js','personal.mjs','启动演练.cmd',
 'docs/操作手册.md','reviews/评价助手.md']
const DIRS=['server/','public/','tools/','tests/','ledger/','personal-client/','docs/screenshots/']
// 白名单里也再挡一次的东西（万一以后被提交）。
const BLOCK=[/(^|\/)\.env/,/\.(pem|key|p12|pfx|sqlite\d?|db|dpapi|zip|onnx|bin|log)$/i,/(^|\/)(data|private|uploads|backups|runtime|node_modules)\//,/(^|\/)my-computer\.zip$/]

const PUBLIC_GITIGNORE=`node_modules/
.env*
data/
private/
uploads/
backups/
runtime/
output/
*.sqlite*
*.db*
*.log
*.pem
*.dpapi
ledger/voice/
reviews/model/
reviews/ocr/
menu/voice/
wake/
/public/my-computer.zip
`

// 本机用户名：运行时读（用户文件夹名和登录名），不写死在公开的脚本里。
const localNames=[...new Set([path.basename(homedir()),userInfo().username])].filter(n=>n&&n.length>=3).map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))
// 扫描规则。block=true 的命中会阻止写出。
const RULES=[
 {name:'像密钥的串',block:true,re:/sk-ant-[A-Za-z0-9_-]{16,}|sk-(?:proj-)?[A-Za-z0-9_-]{32,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|xox[abp]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY/g},
 {name:'邮箱',block:true,re:/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,skip:m=>/@(example\.(com|org|net)|test|localhost)$/i.test(m)},
 {name:'手机号',block:true,re:/(?<![\d.])1[3-9]\d{9}(?![\d.])/g},
 {name:'本机用户路径',block:true,re:/[A-Za-z]:[\\/]{1,2}Users[\\/]{1,2}|\/home\/[a-z]|\/Users\/[a-z]/gi},
 {name:'本机用户名',block:true,re:new RegExp('(?<![\\p{L}\\p{N}_])(?:'+localNames.join('|')+')(?![\\p{L}\\p{N}_])','giu')},
 {name:'服务器目录',block:false,re:/\/opt\/saig\w*|\/srv\/\w+|\/var\/www\b/g},
 {name:'非本机 IP',block:false,re:/(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/g,skip:m=>/^(127\.|0\.0\.0\.0$|255\.)/.test(m)||m.split('.').some(n=>+n>255)},
]
const BINARY=/\.(png|jpe?g|webp|gif|ico|woff2?|ttf)$/i
// 图片里不该带的元数据（拍摄位置、生成参数、本机路径）。
const IMAGE_META=/GPSInfo|GPSLatitude|"prompt"|parameters\x00|[A-Za-z]:\\Users\\/

function chosen(){
 const all=git(['ls-tree','-r','-z','--name-only','HEAD']).toString('utf8').split('\0').filter(Boolean)
 const pick=all.filter(f=>(FILES.includes(f)||DIRS.some(d=>f.startsWith(d)))&&!BLOCK.some(re=>re.test(f)))
 const left=all.filter(f=>!pick.includes(f))
 return {pick,left}
}

function scan(files){
 const hits=new Map()
 const add=(rule,file,n)=>{const k=rule.name;if(!hits.has(k))hits.set(k,{block:rule.block,files:new Map()});const m=hits.get(k).files;m.set(file,(m.get(file)||0)+n)}
 const blobs=new Map()
 for(const f of files){
  const data=git(['cat-file','blob','HEAD:'+f])
  blobs.set(f,data)
  if(BINARY.test(f)){if(IMAGE_META.test(data.toString('latin1')))add({name:'图片元数据',block:true},f,1);continue}
  const text=data.toString('utf8')
  for(const rule of RULES){
   const n=[...text.matchAll(rule.re)].filter(m=>!rule.skip?.(m[0])).length
   if(n)add(rule,f,n)
  }
 }
 return {hits,blobs}
}

const {pick,left}=chosen()
const {hits,blobs}=scan(pick)
const bytes=[...blobs.values()].reduce((a,b)=>a+b.length,0)+Buffer.byteLength(PUBLIC_GITIGNORE)
const byDir=new Map()
const dirOf=(f,top)=>{const p=f.split('/');return p.length<2?top??f:p.slice(0,p[0]==='docs'&&p.length>2?2:1).join('/')+'/'}
for(const f of [...pick,'.gitignore']){const d=dirOf(f,'(根目录)');byDir.set(d,(byDir.get(d)||0)+1)}
console.log('来源：本机 git HEAD',git(['rev-parse','--short','HEAD']).toString().trim())
console.log('公开版：'+(pick.length+1)+' 个文件，约 '+(bytes/1024/1024).toFixed(2)+' MB（含新写的 .gitignore）')
for(const [d,n] of [...byDir].sort())console.log('  '+d.padEnd(20)+n)
const leftDirs=new Map();for(const f of left){const d=dirOf(f);leftDirs.set(d,(leftDirs.get(d)||0)+1)}
console.log('不进公开版：'+left.length+' 个文件')
for(const [d,n] of [...leftDirs].sort())console.log('  '+d.padEnd(20)+n)
let blocked=false
if(!hits.size)console.log('扫描：没有命中')
for(const [name,{block,files}] of hits){
 if(block)blocked=true
 console.log('扫描'+(block?'（必须处理）':'（提示）')+'：'+name+' '+[...files.values()].reduce((a,b)=>a+b,0)+' 处 —— '+[...files].map(([f,n])=>f+' '+n).join('，'))
}

const out=process.argv[2]
if(out){
 const dest=path.resolve(out)
 if(!path.relative(root,dest).startsWith('..'))throw new Error('导出目录必须在仓库外')
 if(existsSync(dest)&&readdirSync(dest).length)throw new Error('导出目录不是空的')
 if(blocked)throw new Error('扫描有必须处理的命中，没有写出')
 for(const [f,data] of blobs){const p=path.join(dest,...f.split('/'));mkdirSync(path.dirname(p),{recursive:true});writeFileSync(p,data)}
 writeFileSync(path.join(dest,'.gitignore'),PUBLIC_GITIGNORE)
 console.log('已写出到 '+dest)
}else if(blocked)process.exitCode=1
