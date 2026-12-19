import {randomUUID} from 'node:crypto'
import {parseReceipt,quantityRe,moneyRe,numeric,commodityAliases} from './ledger-parse.js'
import {WAKE,privateWords} from './buddy-facts.js'
import {digest} from './base.js'
import {dayAt} from './ledger-weather.js'

// Only an explicit, fully parsed arrival can change stock. Never use model output.
const arrival=/到货了?|送到了?|收到了?|进货了?|进了|购入了?|买进了?|买了|采购了?|补货了?|补料了?|补了|入库了?|新到了?|到了|^(?:补|进)(?=.*[半零一二两三四五六七八九十百千万\d])/
const bare=new RegExp('^(?:合计|总共|一共|共计|总计|花了|付了|共)'+numeric+'$')
const pricePrefix=/(?:合计|总共|一共|共计|总计|花了|付了|共|支出|支付|单价|(?:每一?|(?<![0-9零一二两三四五六七八九十百千万])一)(?:公斤|千克|毫升|[升斤克碗份杯瓶件袋只条把箱个包盒盘]))$/
const common=['猪肉','鸡肉','羊肉','五花肉','排骨','食用油','大米','豆腐','生姜','大蒜','白菜','番茄','土豆','芝麻酱']
const clarify=(text,draft)=>({label:'没记入',text,draft})
const unclear=()=>clarify('这次到了什么料、多少？')
const show=n=>Number(n.toFixed(6))

export function parseArrival(input,stock,prior,spoken=false){
 const raw=input.normalize('NFKC')
 let s=raw.replace(/\s+/g,'').replace(/[,。！!、：:]/g,'').replace(WAKE,'')
 if(!prior&&!arrival.test(s)&&!(spoken&&s.startsWith('倒了')))return null
 if(/[\d一二两三四五六七八九十][,、。:～~至到\s]+[\d一二两三四五六七八九十]/.test(raw))return unclear()
 // A spill and an arrival sound alike. Only a clear answer can turn this into an arrival.
 if(spoken&&s.startsWith('倒了')){
  const check=parseArrival('到了'+s.slice(2),stock)
  if(!check?.row)return unclear()
  const {item,qty,unit}=check.row
  return clarify(item+' '+qty+' '+unit+' 是新到的吗？',{confirm:s.slice(2)})
 }
 const intent=arrival.test(s)
 if(/关麦|别听|关掉麦克风/.test(s))return null
 if(prior?.confirm&&!intent){
  if(!/^(?:对|是|是的|对的|是新到的|是到货)$/.test(s))return {label:'没记入',text:'没改库存。'}
  return parseArrival('到了'+prior.confirm,stock)
 }
 if(/^(?:算了|取消|不记了?|不用了?|别记了?|不要了?)$/.test(s))return {label:'没记入',text:'没改库存。'}
 if(privateWords(s)||/[?？;；\-+负]|多少|几斤|吗|没有|没到|未到|还没|如果|预计|大约|大概|计划|准备|明天|后天|取消|撤销|不要|别记|不对|或者说|卖了|退货|退款/.test(s))
  return clarify('要补什么料？')
 if(intent){
  prior=null
  s=s.replace(/^(?:请|帮我|给我|记一下|记一笔|记下|今天|刚刚|刚才|刚|又|已经|再)+/,'').replace(arrival,'').replace(/^(?:了|一批)/,'')
  if(!s)return clarify('到了什么料、多少？',{})
 }
 const when=s.match(/^(昨天|昨日|前天)/)?.[0]||prior?.when||''
 s=s.replace(/^(昨天|昨日|前天)/,'').replace(/^(?:是|就是)/,'')
 // Keep decimal points and the original price expression for the ledger parser.
 const prices=[...s.matchAll(moneyRe)]
 if(prices.length>1)return clarify('请把品名、数量和总价再说一遍？')
 let price=prior?.price||''
 if(prices.length){
  const m=prices[0],left=s.slice(0,m.index),right=s.slice(m.index+m[0].length)
  let prefix=left.match(pricePrefix)?.[0]||''
  if(prefix.startsWith('一')&&prefix!=='一共'&&![...left.slice(0,-prefix.length).matchAll(quantityRe)].length)prefix=''
  const tail=right.match(/^(?:一|1)(?:公斤|千克|毫升|[升斤克碗份杯瓶件袋只条把箱个包盒盘])$/)?.[0]||''
  price=prefix.replace(/^一(?!共)/,'每')+m[0]+tail
  s=left.slice(0,left.length-prefix.length)+right.slice(tail.length)
 }else{
  const i=s.search(/合计|总共|一共|共计|总计|花了|付了|共/)
  if(i>=0&&bare.test(s.slice(i))){price=s.slice(i);s=s.slice(0,i)}
 }
 const amounts=[...s.matchAll(quantityRe)]
 if(amounts.length>1)return clarify('先记哪一种、多少？')
 const amount=amounts[0]?.[0]||prior?.amount||''
 if(amounts.length)s=s.replace(amounts[0][0],'')
 let name=s.replace(/^的|的$/g,'')||prior?.name||''
 const names=new Set([...stock.map(x=>x.name),...common,...commodityAliases.map(([n])=>n)])
 const alias=commodityAliases.find(([,re])=>name.match(re)?.[0]===name)
 if(!names.has(name)&&alias)name=alias[0]
 const draft={when,amount,price}
 const choices=name==='肉'?['猪肉','牛肉']:name.split(/还是|或者|或/)
 if(choices.length===2&&choices.every(n=>names.has(n)))return clarify(choices.join('还是')+'？',draft)
 if(!name)return clarify('到的是什么料？',draft)
 if(!names.has(name)){
  const number=name.match(new RegExp(numeric))?.[0]
  if(number&&names.has(name.replace(number,'')))return clarify(number+' 什么单位？',{...draft,name:name.replace(number,''),number})
  if(!amounts.length&&prior?.number&&new RegExp('^'+quantityRe.source+'$','i').test(prior.number+name))
   return parseArrival(prior.number+name,stock,{...prior,number:null})
  // Unknown names must be stated in isolation after the clarification.
  if(!/^[\u4e00-\u9fa5]{2,12}$/.test(name)||/还是|以及|还有|和|或|共|斤|元|块|了|不|没|算|问|查|取消|别|等|改|谢谢|好的|知道|库存|收款|下单|多少|通知|能做|出餐/.test(name))return unclear()
  if(prior?.newName!==name)return clarify('原料叫什么？',amount?{...draft,newName:name}:undefined)
 }
 if(!amount)return clarify(name+' 到了多少？',{...draft,name})
 const rows=parseReceipt(when+'进货'+name+amount+price,[],[...stock,{name}])
 const row=rows[0]
 if(rows.length!==1||row.kind!=='buy'||row.item!==name||!row.qty||row.flags.some(f=>f!=='核对金额')||price&&!row.cents)return unclear()
 return {row,details:{when,price,name}}
}

export function receiving(ctx,ops){
 const {fail,nowDay,tx,audit,app,only}=ctx
 const {one,sql,changed,supplies,toBase,amountInput,move,checkRow,addEntry,voidEntry}=ops
 const drafts=new Map()
 const lookup=key=>one('SELECT digest,ids FROM l_requests WHERE key=?',key)
 const stockById=id=>one('SELECT * FROM l_stock WHERE id=?',id)
 const result=(record,key)=>{
  const {id,qty,unit,undone}=record,stock=stockById(id)
  const [,factor]=toBase(unit)
  const balance=show(stock.balance/1000/factor)
  return {label:undone?'已撤销':'已补料',text:stock.name+(undone?' −':' +')+qty+' '+unit+'，现在 '+balance+' '+unit,
   undo:undone?undefined:key,received:true}
 }
 const authorized=only('owner','prep')
 app.get('/api/buddy/stock',authorized,(req,res)=>res.json({stock:supplies()}))
 app.post('/api/buddy/kitchen/undo',authorized,(req,res)=>{
  const key='receipt:'+req.user.id+':'+req.body.undo
  const saved=lookup(key)
  if(!saved)fail(404,'找不到这笔补料')
  const r=JSON.parse(saved.ids)
  if(r.undone)fail(409,'这笔已撤销')
  tx(()=>{
   const original=one('SELECT * FROM l_moves WHERE id=? AND stockId=?',r.moveId,r.id)
   if(!original||original.delta<=0||one("SELECT id FROM l_moves WHERE stockId=? AND id>? AND reason='盘点'",r.id,r.moveId))
    fail(409,'已重新盘点，请找店主核对')
   if(original.entryId)voidEntry(original.entryId)
   else move(r.id,-original.delta,'撤销补料',{day:original.day})
   r.undone=true
   sql('UPDATE l_requests SET ids=? WHERE key=?',JSON.stringify(r),key)
   audit(req.user,'撤销补料','#'+r.moveId+' '+stockById(r.id).name+' −'+r.qty+r.unit)
  })
  changed()
  res.json(result(r))
 })
 return (req,input,spoken)=>{
  const {key,clarification}=req.body
  if(!['owner','prep'].includes(req.user.role))return null
  if(typeof key!=='string'||!/^[\w-]{12,80}$/.test(key))fail(400,'请刷新后再试')
  const uid=req.user.id,requestKey='receipt:'+uid+':'+key
  const hash=digest(JSON.stringify([input,spoken,clarification]))
  const saved=lookup(requestKey)
  if(saved){
   if(saved.digest!==hash)fail(409,'这笔已提交，请核对')
   return result(JSON.parse(saved.ids),key)
  }
  const previous=drafts.get(req.sessionID)
  let prior
  if(clarification){
   if(previous?.clarification===clarification&&previous.until>=Date.now())prior=previous.draft
   else if(!arrival.test(input))return unclear()
  }
  drafts.delete(req.sessionID)
  const parsed=parseArrival(input,supplies(),prior,spoken)
  if(!parsed)return null
  const {row,draft}=parsed
  function askAgain(text,draft){
   const clarification=randomUUID()
   for(const [sid,v] of drafts)if(v.until<Date.now())drafts.delete(sid)
   drafts.set(req.sessionID,{clarification,draft,until:Date.now()+120000})
   return {label:'没记入',text,clarification}
  }
  if(!row)return draft?askAgain(parsed.text,draft):parsed
  const {item,qty,unit,cents}=row,[base,factor]=toBase(unit)
  const known=one('SELECT * FROM l_stock WHERE name=?',item)
  if(known&&known.unit!==base){
   return askAgain(item+' 按'+known.unit+'算，到了多少？',parsed.details)
  }
  if(qty>1000000||cents>1e9)return unclear()
  amountInput(qty)
  const day=dayAt(nowDay(),row.offset),source=spoken?'voice':'text'
  const record=tx(()=>{
   sql('INSERT OR IGNORE INTO l_stock(name,unit) VALUES(?,?)',item,base)
   const id=one('SELECT id FROM l_stock WHERE name=?',item).id
   let moveId
   if(cents){
    const entryId=addEntry(checkRow({...row,day,source,memo:'豚豚补料'}))
    moveId=one('SELECT id FROM l_moves WHERE entryId=?',entryId).id
   }else moveId=move(id,Math.round(qty*factor*1000),'豚豚补料',{day})
   const record={id,moveId,qty,unit,source}
   sql('INSERT INTO l_requests(key,digest,ids) VALUES(?,?,?)',requestKey,hash,JSON.stringify(record))
   audit(req.user,'豚豚补料','#'+moveId+' '+item+' +'+qty+unit+(cents?' '+cents/100+'元':'')+(spoken?' 语音':' 文字'))
   return record
  })
  changed()
  return result(record,key)
 }
}
