import {randomUUID} from 'node:crypto'
import {rateLimit} from 'express-rate-limit'
import {clean,fail,digest} from './base.js'
import {voicePath,voiceToText} from './ledger-voice.js'
import {answer,compact,WAKE,lineSafe,privateWords} from './buddy-facts.js'
import {tasks} from './astra.js'
import {ready} from '../personal.mjs'
import {installWake} from './wake.js'
import {guestThreads,converse,confidential} from './guest-dialogue.js'

const throttle=limit=>rateLimit({windowMs:60000,limit,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'请稍等再问'}})
const topics=['热干面','面条','芝麻酱','过早','筷子']
const rooms=['kitchen','guest']
const nonce=()=>randomUUID()
const size=768
const age=120000
const cleanUp=m=>{
 const now=Date.now()
 for(const [key,item] of m){if(item.until>now&&m.size<size)break;m.delete(key)}
}
export function normalizeWake(heard){
 return compact(heard).replace(WAKE,'').replace(/^(?:啊|哎|喂|诶|嘿|嗯|那个)/,'')
}
// A near-sounding word can wake the local detector. Never forward that clip
// to the chat model when the speech recognizer didn't hear the name.
export function addressed(heard){
 return WAKE.test(compact(heard))
}
export function buddy(ctx){
 const {app,only}=ctx
 const wake=installWake(ctx)
 // Spoken cards and ephemeral, single-page guest conversations are kept separately.
 const threads=guestThreads()
 ctx.clearGuestThreads=threads.clear
 app.post('/api/buddy/guest/forget',throttle(40),(req,res)=>{
  threads.forget(req.body.turn)
  res.json({ok:true})
 })
 const cards=new Map()
 const askLimit=throttle(120),readLimit=throttle(150),audioLimit=throttle(90)
 const stamp=chef=>{
  const plan=ctx.plan()
  return digest(JSON.stringify(chef?[plan.summary,plan.stock(),ctx.db.prepare("SELECT stage,count(*) n FROM orders WHERE stage IN ('new','cooking','ready') GROUP BY stage").all(),ctx.reviews.kitchenTips().length,ctx.members.interest().map(x=>[x.wait,x.watching])]:[ctx.meta('menuVer'),plan.paused]))
 }
 const saved=(req,chef)=>{
  const card=cards.get(req.body.id)
  if(!card||card.until<Date.now()||card.chef!==chef||card.scope!==(chef?req.sessionID:null))fail(404,'请再问一次')
  if(card.stamp&&card.stamp!==stamp(chef))fail(409,'店里有变化，请重新问')
  return card
 }
 const remember=(req,chef,value,smart=true)=>{
  const {text,action,label,scene,mood,topic,stop,variant,assisted}=value
  if(stop||!text)return {text,label,stop:!!stop}
  const owner=chef&&req.user.role==='owner'
  const actor=chef?owner?'owner':'cook':'guest'
  const paired=ready()
  const request=chef&&smart&&mood&&ctx.ai.permission(actor)&&(owner||paired)&&(!paired||ctx.ai.permission('cook'))?{
   对象:chef?'师傅':'顾客',情景:scene,语气:mood,话题:topic||topics[Math.floor(Math.random()*topics.length)]
  }:null
  const id=nonce()
  cleanUp(cards)
  cards.set(id,{chef,scope:chef?req.sessionID:null,text,request,paired,until:Date.now()+age,
   stamp:!['说笑','鼓劲','问候'].includes(mood)&&label!=='我在'||label==='师傅辛苦了'?stamp(chef):null})
  return {id,label,text,action,variant,assisted:!!assisted,chat:!!request,replace:!!request&&['说笑','问候','鼓劲'].includes(mood)&&label!=='师傅辛苦了',spoken:ctx.narratorReady}
 }
 const guard=(req,chef)=>{
  if(!chef)return
  const u=ctx.resolveSession(req.sessionID)
  if(!u||u.id!==req.user?.id||u.role!==req.user?.role)fail(401,'请重新登录')
 }
 for(const room of rooms){
  const chef=room==='kitchen',base='/api/buddy/'+room
  const protect=chef?[only('owner','kitchen','prep')]:[]
  app.get(base+'/state',...protect,(req,res)=>res.json({voice:!!voicePath(),wake,spoken:ctx.narratorReady}))
  const ask=async(req,res,spoken)=>{
   const mode=spoken?'question':req.body.mode??'question'
   if(!['question','greet','rush'].includes(mode)||mode==='rush'&&!chef)fail(400,'请重新提问')
   let q='',original=''
   if(spoken){
    const audio=req.body.audio
    if(!voicePath())fail(503,'语音不可用，请用文字提问')
    if(typeof audio!=='string'||audio.length>555000)fail(400,'请说一句短一些的话')
    const heard=await voiceToText(audio,fail)
    if(res.destroyed)return
    guard(req,chef)
    // The local wake word detector starts the clip. A short follow-up needs no second keyword.
    if(req.body.woken===true&&!addressed(heard)){
     res.set('Cache-Control','private, no-store')
     return res.json({label:'没听清',text:'请再喊一声“豚豚”，或点“点一下说”。',spoken:false})
    }
    original=heard
    q=normalizeWake(original)
    if(q.length>(chef?150:960))fail(400,'请说一句短一些的话')
   }else if(mode==='question'){
    clean(req.body.question,chef?150:960,true)
    original=req.body.question
    if(original.length>1920)fail(400,'问题太长，请分开问')
    q=normalizeWake(original)
   }
   if(chef){
    const prep=req.user.role==='prep'
    const receipt=mode==='question'&&q&&req.body.key&&ctx.ledger.receive(req,original,spoken)
    if(receipt){
     const {undo,received,clarification}=receipt
     return res.json({...remember(req,true,receipt,false),undo,received,clarification})
    }
    if(prep&&(mode!=='question'||q&&!/关麦|关掉麦克风|别听/.test(q))){
     const item=mode==='question'&&ctx.plan().stock().find(s=>q.includes(s.name))
     return res.json(remember(req,true,item?{label:'库存',text:item.name+' 现在 '+item.balance+' '+item.unit}:
      {label:'记补料',text:'告诉我到了什么料、多少。'},false))
    }
   }
   const guest=!chef&&mode==='question'&&!!q
   const history=guest?threads.take(req.body.turn):null
   try{
    if(history?.check)req.body.check=true
    const privateInput=guest&&confidential(original)
    const a=privateInput?{label:'保护隐私',text:'不用报个人资料，换个问题吧。'}:
     await answer(ctx,req,res,q,chef,mode,Number(req.body.variant),history?.context)
    if(res.destroyed)return
    guard(req,chef)
    const chat=guest&&!a.stop&&!privateInput&&a.label!=='保护隐私'
    const before=chat?stamp(false):null
    const reply=chat?await converse(ctx,req,res,original,history,a):a
    if(res.destroyed)return
    if(chat&&before!==stamp(false))fail(409,'菜单已更新，请再问一次')
    const result=remember(req,chef,reply,req.body.smart!==false)
    if(reply.source)result.source=reply.source
    if(reply.engine)result.engine=reply.engine
    if(a.check)result.check=true
    if(!chef&&reply.action?.key==='ask'&&!privateWords(q))result.menuQuestion=original
    if(chat)threads.next(req.body.turn,history,original,result,a.context??history.context)
    res.set('Cache-Control','private, no-store')
    res.json(result)
   }finally{if(history)history.busy=false}
  }
  app.post(base+'/ask',...protect,askLimit,(req,res)=>ask(req,res,false))
  app.post(base+'/hear',...protect,audioLimit,(req,res)=>ask(req,res,true))
  // Model output cannot change the measured figures or perform any business action.
  app.post(base+'/reply',...protect,askLimit,async(req,res)=>{
   const card=saved(req,chef),input=card.request
   if(!input)fail(409,'本次已回答')
   card.request=null
   let line=''
   try{
    if(card.paired!==ready())return res.json({assisted:false})
    const ask=ctx.chefAsk(req,res,card.paired)
    line=lineSafe(await ask(tasks.buddy,JSON.stringify(input),{task:'buddy'}))
   }catch{}
   if(res.destroyed)return
   guard(req,chef);saved(req,chef)
   if(!line)return res.json({assisted:false})
   res.json(remember(req,chef,{label:'Claude',text:line,assisted:true,mood:input.语气},false))
  })
  // Keep credentials out of URLs. Each private reply belongs to exactly one staff session.
  app.post(base+'/read',...protect,readLimit,async(req,res)=>{
   const card=saved(req,chef)
   const file=await ctx.buddyAudio(card.text)
   if(res.destroyed)return
   guard(req,chef);saved(req,chef)
   res.set('Cache-Control','private, no-store').type('audio/wav').send(file)
  })
 }
}
