import fs from 'node:fs'
import {join} from 'node:path'
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
import {voicePath,voiceToText} from './ledger-voice.js'
import {cash,intent,mealPlan,restrictions,needsCheck,checkMessage} from './meal-plan.js'
import {menuTurn} from './menu-turn.js'
import {available as hasSentiment} from './review-sentiment.js'
import {clean,fail,sensitive,number} from './base.js'
import {shopAI} from './shop-ai.js'
import {suggest} from './menu-suggestions.js'
import {rateLimit} from 'express-rate-limit'
import {narration} from './narrate.js'
function vault(dir){
 const keyfile=join(dir,'private','device.bin'),file=join(dir,'private','model.enc')
 if(!fs.existsSync(keyfile))fs.writeFileSync(keyfile,randomBytes(32),{flag:'wx',mode:0o600})
 const key=fs.readFileSync(keyfile)
 return {
  read(){
   if(!fs.existsSync(file))return null
   const data=fs.readFileSync(file)
   const cipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
   cipher.setAuthTag(data.subarray(12,28))
   return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString('utf8'))
  },
  save(obj){
   if(!obj){fs.rmSync(file,{force:true});return}
   const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
   const data=Buffer.concat([cipher.update(JSON.stringify(obj)),cipher.final()])
   fs.writeFileSync(file+'.next',Buffer.concat([iv,cipher.getAuthTag(),data]),{mode:0o600});fs.renameSync(file+'.next',file)
  }
 }
}
export function localPicker(s,all,store,control={}){
 const active=all.filter(d=>d.active),on=active.filter(d=>!d.soldout)
 const top=on.find(d=>d.name===store.sub)??on[0]
 const exact=active.filter(d=>s.includes(d.name))
 const named=exact.length?exact:/招牌|主打/.test(s)&&top?[top]:active.filter(d=>s.includes('鱼籽')&&d.name.includes('鱼籽')||s.includes('炸酱')&&d.name.includes('炸酱')||s.includes('牛肉')&&d.name.includes('牛肉')&&!/不吃牛/.test(s))
 const max=intent(s).amount
 let options=on.slice(),message='',avoid=[],types=[],force=false
 if(needsCheck(s))return {message:checkMessage,choices:[],force:true}
 if(/几点|营业|开门|打烊/.test(s))return {message:store.hours+'，'+(store.open?'现在可点餐。':'现在暂停接单。'),choices:[],force:true}
 if(/^(?:你好|您好|嗨|在吗|你是谁|你会什么|你能干什么|哈喽)[啊呀吗！？!?。\s]*$/.test(s))return {message:'我帮你挑菜、算总价。几位吃？有什么不吃的？',choices:[],force:true}
 if(/怎么点餐|怎么下单|如何点餐|怎么点单|能打包吗|可以打包吗|怎么打包|能外带吗|怎么选桌|怎么换桌|几号桌/.test(s))return {message:'堂食请扫座位上的码，带走选“打包自取”。选好菜，打开餐袋确认下单。',choices:[],force:true}
 if(/我的订单|取餐号|催单|多久能好|还要等多久|查订单/.test(s))return {message:'点“查看进度”看出餐状态。具体时间请问店员。',choices:[],force:true}
 const planned=mealPlan(s,all,store,control)
 if(planned)return planned
 if(named.length===1&&/(?:怎么做|原料|含有|有没有|里面|有什么|放了|配料|食材|味道|是什么|口味|辣不辣|加什么|加料|规格)/.test(s)){
  const food=named[0]
  const more=food.opts?.map(o=>o.name+' '+cash(o.price)).join('、')
  return {message:food.name+' · '+(food.soldout?'已售罄':cash(food.price))+'。'+(food.desc||'具体配料请问店员')+(more?'。可选 '+more:''),choices:food.soldout?[]:[food],force:true}
 }
 if(/不吃辣|不辣|不要辣|清淡|不能吃辣/.test(s))avoid.push(/辣/)
 else if(/辣/.test(s))types.push(/辣/)
 if(/素|不吃肉|不要肉/.test(s))avoid.push(/肉|猪|牛|鸡汤|排骨|鱼|虾/)
 if(/不吃猪|不要猪/.test(s))avoid.push(/猪/)
 if(/不吃牛|不要牛/.test(s))avoid.push(/牛/)
 if(/不要酒|不能喝酒|不含酒|不喝酒|无酒精/.test(s))avoid.push(/(?<!不)含酒精|米酒|蛋酒/)
 if(/不吃鱼|不要鱼|海鲜不要/.test(s))avoid.push(/鱼|虾|海鲜/)
 if(/不吃蛋|不要蛋/.test(s))avoid.push(/蛋/)
 if(/热饮|喝热的/.test(s))types.push(/温热|热汤/)
 else if(/喝|饮品|饮料|汤水/.test(s))types.push(/汤饮|饮品/)
 if(/凉快|冰的|冰饮|冷饮/.test(s))types.push(/冰/)
 if(/推荐.+面|吃面|想吃面|有哪些面|什么面|面条|的面|一碗面|款面/.test(s))types.push(/面食/)
 if(/小吃|点心/.test(s))types.push(/小吃/)
 if(/凉菜/.test(s))types.push(/凉菜/)
 if(named.length&&!avoid.length&&(!types.length||exact.length||/多少钱|价钱|价格|几块/.test(s))){
  const focus=named.filter(d=>!d.soldout)
  if(!focus.length)return {message:named[0].name+' 已售罄，看看其他在售菜品吧。',choices:on.slice(0,2),force:true}
  options=focus;force=true
  if(focus.length===1)message=focus[0].name+' 每份 '+cash(focus[0].price)
 }
 const content=d=>d.name+' '+d.desc+' '+d.category
 const allowed=restrictions(s)
 options=options.filter(d=>(max===null||d.price<=max)&&allowed(d)&&!avoid.some(r=>r.test(content(d)))&&types.every(r=>r.test(content(d))))
 if(/便宜|省钱|实惠|最低/.test(s))options.sort((a,b)=>a.price-b.price)
 if(max!==null)message='单份上限 '+cash(max)
 if(!options.length)return {message:'暂时没有符合条件的在售菜品，可以换个预算或请店员帮忙。',choices:[],force:true}
 if((/搭配|套餐|一餐|一起吃|配什么|一碗.+一杯/.test(s))&&!avoid.length){
  const mains=named.length?named.filter(d=>!d.soldout):on.filter(d=>d.category.includes('面'))
  for(const a of mains){
   const b=on.find(x=>x.id!==a.id&&/饮|凉菜/.test(x.category)&&(max===null||a.price+x.price<=max))
   if(b)return {message:'这两样各一份，共 '+cash(a.price+b.price)+'。',choices:[a,b],force:true}
  }
 }
 if(!message){
  const first=options[0]
  if(!named.length&&!types.length&&!avoid.length&&!/吃|喝|饿|推荐|实惠|省钱|便宜|口味|菜|点啥|主食|过早|特色|选|尝|试试|面|点什么|清爽|酸甜/.test(s)){
   return {message:'我没听明白。想看哪道菜，还是按人数和预算搭配？',choices:[],force:true}
  }
  message=(/便宜|实惠|省钱/.test(s)?'想省点，可以选':'可以试试')+first.name+'，每份 '+cash(first.price)+'。'+(first.desc||'')
 }
 return {message,choices:options,force:force||!options.length}
}
export function services(ctx){
 const {app,dataDir,only,meta,store,menu}=ctx
 const readerVoice=narration(ctx)
 ctx.narratorReady=readerVoice.ready
 const vaultStore=vault(dataDir)
 ctx.integration=name=>{
  if(name==='reviews')return null
  return null
 }
 ctx.serviceDetails=()=>({reader:!!ctx.reviewReader,scorer:hasSentiment(),voice:!!voicePath(),narration:readerVoice.ready,reviews:false,demo:ctx.demo})
 ctx.ai=shopAI(ctx,vaultStore,ctx.aiOptions)
 const menuReply=async(req,res,personal,body)=>{
  const text=clean(body.question,960,true)
  if(sensitive.test(text)||/\d{6}/.test(text))fail(400,'请勿填写个人信息')
  if(needsCheck(text)||body.context?.check===true){
   return {message:checkMessage,items:[],assisted:false,source:'menu',context:{check:true},speech:checkMessage,reading:readerVoice.register(checkMessage,[])}
  }
  const opts={people:body.people==null?undefined:number(body.people,1,99)}
  const baseIntent=intent(text)
  const continued=baseIntent.amount===null&&baseIntent.people&&body.previousTotal!=null&&
   (/^(那|不对|要是|如果|改成|改为|换成|追加|算上)|预算不变|原来预算|够不够|还够吗|还是这些钱/.test(baseIntent.s)||/^(?:我们|一共|共|现在)?[零〇一二两俩三四五六七八九十百0-9]+(?:个?人|位)(?:吃|用餐|来|呢|了|呀|[?？。])*$/.test(baseIntent.s))
  const prior=body.context??(continued?{amount:number(body.previousTotal,1,5000000),scope:'total'}:null)
  const {query,context}=menuTurn(text,prior,opts.people)
  const supply=ctx.plan(),catalog=supply.dishes(true)
  let result=localPicker(query,catalog,store(),opts)
  let assisted=false,source='menu',revision=meta('menuVer'),engine
  if(!result.force&&body.smart!==false){
   try{
    const ask=personal?ctx.askFor(req,res):ctx.guestAsk(req,res)
    const next=await suggest({ask,query,result,all:catalog})
    // engine：这次实际由 Claude 还是门店开发者余额（GPT）回答，页面据此标来源。
    if(next){result=next;assisted=true;source='astra';engine=ask.engine==='claude'?'claude':'gpt'}
    else source='rejected'
   }catch(e){source=e?.aiCode==='disabled'?'paused':['account','auth','expired'].includes(e?.aiCode)?'disconnected':'unavailable'}
  }
  const current=ctx.plan()
  if(meta('menuVer')!==revision||JSON.stringify(catalog)!==JSON.stringify(current.dishes(true))){result=localPicker(query,current.dishes(true),store(),opts);assisted=false}
  const held=current.paused.find(d=>query.includes(d.name)||/招牌|主打/.test(query)&&store().sub===d.name||query.includes('炸酱面')&&d.name.includes('炸酱面'))
  if(held&&!/过敏|忌口|孕妇|儿童能|花生|清真|麸质|乳糖|营业|打烊|几点|开门/.test(query)){
   const alt=current.alternate(held.id,opts.people||intent(query).people||1)
   const original=current.dishes().find(d=>d.id===held.id)
   const prefix=held.name+' 每份 '+cash(original.price)+'，正在等补料。'
   if(alt&&!/不要|不吃|不辣|不能|素|过敏|配料|食材|不想|不喝|有没有|含有|口味/.test(query)){
    const swapped=query.replaceAll(held.name,alt.name).replace(/招牌面?|主打面?|炸酱面/g,alt.name)
    const option=localPicker(swapped,current.dishes(true),store(),opts)
    if(option.plan&&option.plan.lines.some(d=>d.id===alt.id)&&!current.delays(option.plan.lines)){
     result={...option,message:prefix+'如果愿意换菜，'+option.message}
    }else if(!result.plan&&!/预算|元|块|人|位|碗|份/.test(query)){
     result={message:prefix+'现在可以做'+alt.name+'，每份 '+cash(alt.price)+'。',choices:[current.dishes().find(d=>d.id===alt.id)]}
    }else result.message=prefix+(result.plan?result.message:option.message)
   }else result.message=prefix+result.message.replaceAll('已售罄','需等补料')
   assisted=false
  }
  if(result.plan&&current.delays(result.plan.lines)){
   result={message:'这份搭配的原料或加料需要等，试试减少份数或换一种加料。',choices:[]}
   assisted=false
  }
  const original=new Map(menu().map(d=>[d.id,d]))
  const list=(result.plan||assisted?result.choices:result.choices.slice(0,3)).map(d=>original.get(d.id)).filter(Boolean)
  const plain=result.plan||!list.length||list.length===1&&result.message.startsWith(list[0].name)
  const speech=plain?result.message:[result.message,...list.map(i=>i.name+'，'+i.price/100+'元')].join('。')
  if(!assisted&&source==='astra')source='menu'
  const follow=result.plan?{...context,people:result.plan.people||context.people}:null
  return {message:result.message,items:list,plan:result.plan,assisted,source,...(assisted&&engine?{engine}:{}),context:follow,reading:speech.length<=390?readerVoice.register(result.message,result.plan?[]:list):'',speech}
 }
 const askMenu=personal=>async(req,res)=>res.json(await menuReply(req,res,personal,req.body))
 ctx.buddyMenu=(req,res,question,context)=>menuReply(req,res,false,{question,context,smart:false})
 // 公开问答使用门店通道，店主的私人试问必须通过岗位验证。
 app.post('/api/ask',rateLimit({windowMs:10000,limit:20,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'请稍后再问'}}),askMenu(false))
 app.post('/api/services/ask',only('owner'),askMenu(true))
 app.post('/api/menu-voice',rateLimit({windowMs:60000,limit:8,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'请稍后再说，或直接输入'}}),async(req,res)=>{
  const audio=req.body.audio
  if(typeof audio!=='string'||audio.length>860000)fail(400,'请录一段 20 秒以内的语音')
  if(!voicePath())fail(503,'语音暂时不可用，请输入问题')
  const text=clean(await voiceToText(audio,fail),960,true)
  if(sensitive.test(text)||/\d{6}/.test(text))fail(400,'请只讲人数、口味和预算')
  res.json({text})
 })
 app.post('/api/bag-reading',rateLimit({windowMs:60000,limit:20,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'请稍后再听'}}),(req,res)=>{
  const rows=req.body.items,items=menu()
  if(!Array.isArray(rows)||!rows.length||rows.length>60)fail(400,'请先选菜')
  let total=0
  const lines=rows.map(r=>{
   const d=items.find(m=>m.id===r?.id&&m.active&&!m.soldout)
   if(!d||d.version!==r.version||!Array.isArray(r.opts)||r.opts.length>10||new Set(r.opts).size!==r.opts.length)fail(409,'请重新核对餐袋')
   const opts=r.opts.map(n=>d.opts.find(o=>o.name===n))
   if(opts.some(o=>!o)||opts.filter(o=>o.group==='size').length>1)fail(409,'请核对加料')
   const price=d.price+opts.reduce((a,x)=>a+x.price,0),qty=number(r.qty,1,99)
   if(price!==r.price)fail(409,'价格有变，请重新核对')
   total+=price*qty
   return d.name+(opts.length?'，'+opts.map(x=>x.name).join('，'):'')+'，'+qty+'份，'+cash(qty*price)
  })
  const q=ctx.members.quote(req,total)
  const speech=(q.value?'菜品合计'+cash(total)+'，优惠'+cash(q.value)+'，应付'+cash(q.total):'整单合计'+cash(total))+'。'+(ctx.plan().delays(rows)?'这单需要等补料。':'')+lines.join('。')+'。'
  total=q.total
  res.json({speech,reading:speech.length<=138?readerVoice.register(speech,[]):'',total})
 })
}
