import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'

export const modelRoot='https://huggingface.co/onnx-community/Erlangshen-Roberta-110M-Sentiment-ONNX/resolve/8cbfb8bfc81a8f5afa6a84b50d3a04a88f483d9f/'
export const files=[
 ['vocab.txt',109540,'45bbac6b341c319adc98a532532882e91a9cefc0329aa57bac9ae761c27b291c'],
 ['onnx/model_int8.onnx',103485808,'5e0e07161a093d7134f0a3293ae6c3c6e9bae2d73c6bfbba65ae26e3a512f466']
]
export const modelDir=()=>process.env.NOODLE_SENTIMENT_DIR||fileURLToPath(new URL('../reviews/model/',import.meta.url))
const file=(k)=>path.join(modelDir(),path.basename(files[k][0]))
export function available(){
 try{return files.every(([,size],i)=>fs.statSync(file(i)).size===size)}catch{return false}
}
let model,engine,pending,cooling,dictionary,active=0
async function load(){
 engine=await import('onnxruntime-node')
 for(const [idx,[,,sum]] of files.entries()){
  const hash=createHash('sha256')
  for await(const d of fs.createReadStream(file(idx)))hash.update(d)
  if(hash.digest('hex')!==sum)throw Error('checksum')
 }
 dictionary=new Map(fs.readFileSync(file(0),'utf8').trimEnd().split(/\r?\n/).map((s,i)=>[s,i]))
 model=await engine.InferenceSession.create(file(1),{executionMode:'sequential',intraOpNumThreads:1,interOpNumThreads:1,logSeverityLevel:3})
}
const encode=s=>[dictionary.get('[CLS]'),...Array.from(s.toLowerCase().replace(/\s+/gu,'')).slice(0,124).map(c=>dictionary.get(c)??100),dictionary.get('[SEP]')]
async function batch(input,scores){
 const ids=input.map(x=>encode(x.text)),n=Math.max(...ids.map(a=>a.length))
 const feed={}
 for(const name of model.inputNames){
  const buffer=new BigInt64Array(ids.length*n)
  ids.forEach((v,i)=>v.forEach((c,j)=>buffer[i*n+j]=BigInt(name==='input_ids'?c:name==='attention_mask'?1:0)))
  feed[name]=new engine.Tensor('int64',buffer,[ids.length,n])
 }
 const result=await model.run(feed)
 const y=result[model.outputNames[0]].data
 input.forEach(({fingerprint},i)=>{
  const value=1/(1+Math.exp(y[i*2]-y[i*2+1]))
  if(Number.isFinite(value))scores.set(fingerprint,value)
 })
 for(const t of [...Object.values(feed),...Object.values(result)])t.dispose()
}
// 专属小模型只提供好坏倾向；中评、建议、混合表达、星级和风险仍需逐项判断。
export async function sentimentScores(rows){
 const scores=new Map()
 if(!available()||!rows.length||active>=2)return scores
 active++;clearTimeout(cooling)
 try{
  if(!model)await (pending??=load().finally(()=>{pending=null}))
  const list=rows.filter(x=>!x.masked&&x.text.length<=250).sort((a,b)=>a.text.length-b.text.length)
  for(let i=0;i<list.length;i+=12)await batch(list.slice(i,i+12),scores)
 }catch{
  console.warn('评价模型不可用，已切换店内规则')
 }finally{
  if(--active===0)cooling=setTimeout(()=>{const m=model;model=null;dictionary=null;if(m)m.release().catch(()=>{})},240000).unref()
 }
 return scores
}
export function combine(profile,row,score,second){
 const {text,rating}=row
 const strongNegative=profile.sentiment==='bad'&&(['safe','cook'].includes(profile.action)||rating&&rating<=2||/过敏|忌口未落实/.test(profile.topic))
 if(strongNegative||rating&&rating<3||profile.reason==='收款待核')return
 if(second&&['bad','good','neutral'].includes(second)){
  if(['餐具用量建议','口味或包装有保留','认可送达与保温','认可分餐与配料','认可备注执行','认可口味并推荐','明确认可补救'].includes(profile.reason))return
  if(second==='neutral'&&profile.sentiment==='bad'&&score<0.10&&profile.action!=='check')return {sentiment:'bad',reason:'差评风险复核'}
  if(second==='bad'&&profile.sentiment==='good'&&score>0.98&&!/但是|却|白写|结果|怎么|还得|就是|失望/.test(text))return {sentiment:'good',reason:'语气与口味复核'}
  if(second==='neutral'&&profile.sentiment==='good'&&/照做|省事|挺好|感谢|仔细|热情|开心|多亏|幸好/.test(text))return {sentiment:'good',reason:'明确认可'}
  return {sentiment:second,reason:'店主智能复核'}
 }
 if(!Number.isFinite(score)||rating===3||profile.sentiment!=='neutral'||profile.reason!=='语气平和')return
 if(/建议|希望|可否|能否|能不能|能不|最好|要是|会不会|想问|正常|平常|普通|一般|还可以|还行|及格|见仁见智|没习惯|没吃习惯|跟想象|没什么|没.{0,4}印象|不太一样|相比|比(?:以前|之前|上次)|适应|可以.{0,14}吗|上来吗|试试.{0,6}吗|惯例|没有特别/.test(text))return
 if(score<0.16)return {sentiment:'bad',reason:'文字显露不满'}
 if(score>0.84)return {sentiment:'good',reason:'文字表达认可'}
}
