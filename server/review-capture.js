import {randomUUID} from 'node:crypto'
import {statSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import JSZip from 'jszip'
import {ROOT,fail} from './base.js'
import {analyze,refine,actions} from './reviews-engine.js'
import {clean,replyError,hasPrivacy} from './reviews-policy.js'
import {prepare} from './reviews-import.js'

// 截图只在店主设备读取。这里接收本人核对后的文字，演练店不落库、不接入发布队列。
export const visualFiles=[
 ['keys.txt',26249],['recognizer.onnx',10857958],['ort-wasm-simd-threaded.mjs',24738],
 ['ort-wasm-simd-threaded.wasm',14848852],['ort.wasm.min.mjs',53725],['license-ort.txt',1073],['license-paddle.txt',11438]
]
const files=new Map(visualFiles)
const tools=['manifest.json','popup.html','popup.js','popup.css','说明.txt']
const stopMessage='本次预览已过期，请重新获取评价'
const choices=['web','screenshot','paste','file']
export function meituan(ctx){
 const {app,only,ask}=ctx,owner=only('owner')
 const root='/api/reviews/meituan'
 const dir=resolve(process.env.NOODLE_OCR_DIR||join(ROOT,'reviews','ocr'))
 app.get(root+'/tool.zip',owner,async(req,res)=>{
  const zip=new JSZip()
  for(const name of tools)zip.file(name,readFileSync(join(ROOT,'server','capture',name)))
  const data=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'})
  res.type('application/zip').attachment('meituan-reviews.zip').send(data)
 })
 app.get(root+'/vision/:file',owner,(req,res)=>{
  const name=req.params.file
  if(!files.has(name))fail(404,'识别文件不存在')
  const path=join(dir,name)
  if(statSync(path,{throwIfNoEntry:false})?.size!==files.get(name))fail(503,'识别组件未就绪，请先粘贴评价')
  res.set('Cache-Control','private, max-age=86400').sendFile(path,{cacheControl:false})
 })
 app.get(root+'/scanner.js',owner,(req,res)=>{
  // 仅本地识图线程可运行本站的 WebAssembly，后台页面保留原来的脚本限制。
  res.set('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'; frame-ancestors 'none'")
  res.type('text/javascript').sendFile(join(ROOT,'server','review-scanner.js'))
 })
 const previews=new Map()
 const forget=()=>{
  const now=Date.now()
  for(const [id,p] of previews)if(p.expire<=now)previews.delete(id)
  while(previews.size>500)previews.delete(previews.keys().next().value)
 }
 const lookup=req=>{
  forget()
  const p=previews.get(req.body?.ref)
  if(!p||p.session!==req.sessionID)fail(409,stopMessage)
  return p
 }
 app.post(root+'/preview',owner,(req,res)=>{
  if(!choices.includes(req.body?.source))fail(422,'请注明评价来源')
  if(!Array.isArray(req.body.rows)||req.body.rows.length>100)fail(422,'请分批核对评价')
  let rows
  try{rows=prepare(req.body.rows.map(r=>({text:r?.text,rating:r?.rating})))}
  catch(e){fail(422,e.message)}
  const items=[],seen=new Set()
  let masked=0,duplicates=0
  for(const r of rows){
   if(r.masked||hasPrivacy(r.text)||r.text==='部分内容已隐藏'){masked++;continue}
   if(seen.has(r.fingerprint)){duplicates++;continue}
   seen.add(r.fingerprint)
   const profile=analyze(r.text,r.rating),ref=randomUUID()
   const {sentiment,draft,topic,reason,action}=profile
   // 不留评价原文、订单号、昵称或截图，仅短时持有规则产生的标签与草稿。
   previews.set(ref,{session:req.sessionID,expire:Date.now()+45*60000,profile,variant:0})
   items.push({key:items.length,ref,index:rows.indexOf(r),sentiment,topic,reason,draft,method:'local',advice:actions[action]})
  }
  forget()
  items.sort((a,b)=>['bad','neutral','good'].indexOf(a.sentiment)-['bad','neutral','good'].indexOf(b.sentiment))
  res.json({items,masked,duplicates,source:req.body.source,posted:false})
 })
 app.post(root+'/suggest',owner,async(req,res)=>{
  const entry=lookup(req)
  if(entry.busy)fail(409,'正在生成建议，请稍等')
  entry.busy=true
  try{
   const result=await refine(entry.profile,ctx.askFor?.(req,res)||ask)
   if(ctx.resolveSession&&!ctx.resolveSession(req.sessionID))fail(401,'请重新登录')
   if(lookup(req)!==entry)fail(409,stopMessage)
   if(replyError(result.draft))fail(422,'未通过回复检查，请修改后再试')
   res.json({...result,posted:false})
  }finally{entry.busy=false}
 })
 app.post(root+'/approve',owner,(req,res)=>{
  const p=lookup(req)
  if(req.body?.confirm!==true||p.busy)fail(409,'请核对后确认')
  const draft=clean(req.body.draft)
  const err=replyError(draft)
  if(err)fail(422,err)
  res.json({draft,confirmed:true,posted:false})
 })
}
