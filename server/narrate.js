import {fork} from 'node:child_process'
import {resolve} from 'node:path'
import {statSync} from 'node:fs'
import {rateLimit} from 'express-rate-limit'
import {ROOT,digest,fail} from './base.js'
import {talkFiles} from './talk-files.js'

const digits='零一二三四五六七八九'
function count(value){
 let n=Number(value)
 if(!Number.isInteger(n)||n<0||n>9999)return [...String(value)].map(d=>digits[d]||'').join('')
 if(n<10)return digits[n]
 let s='',needZero=false
 for(let i=3;i>=0;i--){
  const v=Math.floor(n/10**i)%10
  if(!v){if(s)needZero=true;continue}
  if(needZero)s+='零'
  if(!(i===1&&v===1&&!s))s+=digits[v]
  s+=['','十','百','千'][i];needZero=false
 }
 return s
}
export function sayPrice(cents){
 const y=Math.floor(cents/100),j=Math.floor(cents/10)%10,f=cents%10
 return (y||!cents?count(y)+'元':'')+(j?digits[j]+'角':'')+(f?(!j&&y?'零':'')+digits[f]+'分':'')
}
export function sayItem(item){
 const unit=/(?:凉面|拌面|牛肉面|炸酱面|干面|面条|汤面|粉|粥|面|藕汤|排骨汤)$/.test(item.name)?'一碗':/(?:奶茶|咖啡|茶|豆浆|蛋酒|酸梅汤|果汁)$/.test(item.name)?'一杯':'一份'
 return item.name+'，'+(item.wait?'需要等补料，':'')+(item.soldout?'已售罄':unit+sayPrice(item.price))+'。'
}
export function readText(value){
 return String(value).replace(/(\d\d?):(\d\d)/g,(_,h,m)=>count(h)+'点'+(+m?count(m)+'分':'整'))
  .replace(/[¥￥]\s*(\d+(?:\.\d+)?)/g,(_,n)=>sayPrice(Math.round(Number(n)*100)))
  .replace(/(\d+(?:\.\d+)?)\s*元/g,(_,n)=>sayPrice(Math.round(Number(n)*100)))
  .replace(/\d+/g,n=>count(n)).replace(/[·,，、]+/g,'，').replace(/[–—~-]/g,'到')
  .replace(/[^\p{Script=Han}A-Za-z！。，？]/gu,'').slice(0,210)
}
function audioBuffer(pcm,rate){
 const b=Buffer.alloc(44)
 b.write('RIFF');b.writeUInt32LE(pcm.length+36,4);b.write('WAVEfmt ',8)
 b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22)
 b.writeUInt32LE(rate,24);b.writeUInt32LE(2*rate,28);b.writeUInt16LE(2,32)
 b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(pcm.length,40)
 return Buffer.concat([b,pcm])
}
function sendRange(req,res,body){
 res.set({'Content-Type':'audio/wav','Accept-Ranges':'bytes','Cache-Control':'private, no-store'})
 const range=req.range(body.length)
 if(range===-1)return res.status(416).set('Content-Range','bytes */'+body.length).end()
 if(Array.isArray(range)&&range.type==='bytes'&&range.length===1){
  const {start,end}=range[0]
  return res.status(206).set('Content-Range','bytes '+start+'-'+end+'/'+body.length).send(body.subarray(start,end+1))
 }
 res.send(body)
}
export const talkDir=()=>resolve(process.env.NOODLE_TTS_DIR||resolve(ROOT,'menu/voice'))
export function orderCall(order,brief=false){
 const digits=s=>s.replace(/\d/g,c=>'零一二三四五六七八九'[+c])
 const number=String(order.code).split('-')[1]||''
 const name=order.kind==='pack'?'打包，取餐号'+digits(number):digits(String(order.seat))+'号桌'
 if(order.wait)return readText(name+'，等补料，请核对。')
 return readText(brief?name+'，请制作。':'请注意，您有新订单。'+name+(order.kind==='pack'?'，':'已下单，')+'请尽快制作。')
}
export function narration(ctx){
 const {app,meta,menu}=ctx
 const dir=talkDir(),ready=talkFiles.every(([n,size])=>{try{return statSync(resolve(dir,n)).size===size}catch{return false}})
 const texts=new Map(),clips=new Map(),pending=new Map()
 let child,idle,tail=Promise.resolve(),total=0
 const dispose=()=>{clearTimeout(idle);child?.kill();child=null}
 let warm,closed=false
 ctx.stopNarrator=()=>{closed=true;clearTimeout(warm);dispose()}
 const render=async job=>{
  if(closed)fail(503,'服务已关闭')
  clearTimeout(idle)
  const worker=child??=fork(new URL('./narrator-worker.js',import.meta.url),[],{cwd:dir,execArgv:[],serialization:'advanced',windowsHide:true,stdio:['ignore','ignore','ignore','ipc']})
  worker.ref();worker.channel?.ref()
  try{
   const file=await new Promise((done,failed)=>{
    let over=false
    const end=msg=>{
     if(over)return
     over=true;clearTimeout(timer);worker.off('message',end);worker.off('error',error);worker.off('exit',error)
     if(msg?.pcm&&msg.pcm.length>1000&&msg.pcm.length<6000000&&Number.isSafeInteger(msg.rate))done(audioBuffer(msg.pcm,msg.rate))
     else failed(new Error('voice'))
    }
    const error=()=>end()
    const timer=setTimeout(error,22000)
    worker.once('message',end);worker.once('exit',error);worker.once('error',error)
    worker.send(job,e=>{if(e)error()})
   })
   worker.unref();worker.channel?.unref()
   idle=setTimeout(dispose,240000).unref()
   return file
  }catch{dispose();fail(503,'这段暂时读不了，请查看文字')}
 }
 // tone 只有豚豚用（童声）；菜单、叫号仍发原来的纯文字，声音不变。
 const clip=(text,tone='')=>{
  const key=tone?tone+':'+text:text
  if(clips.has(key))return clips.get(key)
  if(pending.has(key))return pending.get(key)
  if(pending.size>=3)fail(429,'朗读忙，请稍后再试')
  const promise=tail.then(()=>render(tone?{text,voice:tone}:text)).then(b=>{
   clips.set(key,b);total+=b.length
   while(total>22000000){const key=clips.keys().next().value;total-=clips.get(key).length;clips.delete(key)}
   return b
  }).finally(()=>pending.delete(key))
  pending.set(key,promise);tail=promise.catch(()=>{})
  return promise
 }
 const priceTip=(msg,items)=>{
  if(!items.length)return msg
  if(items.length===1&&msg.startsWith(items[0].name))return sayItem(items[0])+(msg.startsWith(items[0].name+' · ')?msg.split('。').slice(1).join('。'):'')
  return (msg==='按口味选了这些'?'':msg.replace(/。$/,'')+'。')+items.map(sayItem).join('')
 }
 // Only the server may choose the text. The browser receives a short reference to public menu content.
 const register=(msg,items)=>{
  if(!ready)return ''
  const text=readText(priceTip(msg,items)),ver=meta('menuVer')
  const key=digest(ver+':'+text).slice(0,32)
  texts.delete(key);texts.set(key,{text,ver})
  if(texts.size>384)texts.delete(texts.keys().next().value)
  return key
 }
 app.get('/api/reading/:ref',rateLimit({windowMs:60000,limit:75,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'请稍后再听'}}),async(req,res)=>{
  if(!ready)fail(503,'朗读未启用')
  const ref=req.params.ref,ver=meta('menuVer')
  const item=ref.match(/^dish-(\d{1,9})-(\d{1,16})$/)
  let text=''
  if(item){
   const dish=(ctx.plan?.().dishes()||menu()).find(d=>d.active&&d.id===Number(item[1]))
   if(dish&&Number(item[2])===ver)text=readText(sayItem(dish)+(dish.desc||''))
  }else if(texts.get(ref)?.ver===ver)text=texts.get(ref).text
  if(!text)fail(404,'请重新打开菜单')
  const file=await clip(text)
  if(meta('menuVer')!==ver)fail(409,'菜单已变化')
  sendRange(req,res,file)
 })
 // Only staff can request a call for an actual pending order. No customer fields or free text.
 app.get('/api/order-call/:id',ctx.only('owner','kitchen','cashier'),rateLimit({windowMs:60000,limit:90,standardHeaders:'draft-7',legacyHeaders:false} ),async(req,res)=>{
  if(!ready)fail(503,'朗读未启用')
  const sample=req.params.id==='sample'
  if(!sample&&!/^[1-9]\d{0,10}$/.test(req.params.id))fail(400,'订单无效')
  const order=sample?{kind:'dine',seat:'03'}:ctx.db.prepare("SELECT code,kind,seat FROM orders WHERE id=? AND stage='new'").get(Number(req.params.id))
  if(!order)fail(404,'订单已处理')
  if(!sample)order.wait=ctx.plan().tickets.get(Number(req.params.id))?.state==='wait'
  const bytes=await clip(orderCall(order,req.query.brief==='1'))
  if(!sample&&!ctx.db.prepare("SELECT 1 FROM orders WHERE id=? AND stage='new'").get(Number(req.params.id)))fail(404,'订单已处理')
  if(!sample&&order.wait!==(ctx.plan().tickets.get(Number(req.params.id))?.state==='wait'))fail(404,'备料已变化')
  sendRange(req,res,bytes)
 })
 if(ready&&process.env.NOODLE_WARM==='1'){
  const common=menu().filter(d=>d.active&&!d.soldout).slice(0,8)
  const queue=[...common.map(sayItem),...common.map(d=>sayItem(d)+(d.desc||''))].map(readText)
  const next=async()=>{
   if(closed||!queue.length)return
   if(!pending.size){
    try{await clip(queue.shift())}catch{return}
   }
   if(!closed)warm=setTimeout(next,800).unref()
  }
  warm=setTimeout(next,2800).unref()
 }
 // Only server-built answers are passed here. Private clips never enter the public reader index.
 // 豚豚的回答用门店同一合成器调成童声，不接外部付费语音。
 ctx.buddyAudio=async message=>{
  if(!ready)fail(503,'语音播放暂不可用')
  const text=readText(message.replace(/-(?=\d)/g,'负').replace(/(\d)\.(\d+)/g,(_,n,f)=>n+'点'+Array.from(f,c=>digits[c]).join('')))
  if(!text)fail(404,'请再问一次')
  return clip(text,'child')
 }
 return {register,ready}
}
