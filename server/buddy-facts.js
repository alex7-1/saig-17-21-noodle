import {cash,needsCheck,checkMessage} from './meal-plan.js'
import {sensitive,banned} from './base.js'

// Nothing said at the stove is a command to change a ticket, take payment or send a notification.
// Transcribers often write the same two syllables as 屯屯 or 屯囤.
export const WAKE=/^(?:(?:你好|喂|嘿|哎呀|哎|诶|那个|请问|来|在吗|嗨|您好|哈喽|欸|啊|[Ii]))*?(?:[豚屯囤吞臀][豚屯囤吞臀]|彤彤|统彤|分吞)(?!吐吐)/
export const compact=s=>String(s||'').normalize('NFKC').replace(/[\s，。！？、～,.!?：:；;…“”"'~·\-]/gu,'')
export const privateWords=s=>sensitive.test(s)||/[\d零一二三四五六七八九十幺]{6}|@|网址|手机号码?|电话|身份证|住址|银行卡|账号|微信号|联系人|密码|收货地址|验证码|密钥|授权码|取餐码/.test(compact(s))
const replies={
 joke:['面条去健身房，教练问它练什么。它说，我就来拉伸。','筷子为什么总是结伴来吃面？怕一个人夹不住场面。','热干面交朋友有一招，见面先拌两下，立马就熟了。','面条去面试，刚坐下就说，我最拿手的是丝丝入扣。'],
 cheer:['师傅辛苦了。你顾火候，我帮你看单，咱们稳稳来。','师傅，腾出手就喝口水。面有筋道，你也得有劲儿。','师傅，肩膀松一松。先顾好手边这锅，别急。'],
 hello:['过早好呀！想吃什么面，还是先听个笑话？','来啦，想吃点什么？我帮你搭。'],
 tip:['先看原料够的单，再核对加料，别让锅空等。']
}
const pick=xs=>xs[Math.floor(Math.random()*xs.length)]
const short=(label,text,action,extra={})=>({label,text,...(action?{action}:{}),...extra})
const act=(key,title,id=0)=>({key,title,id})
const voice=(label,text,mood,scene,action,extra={})=>({...short(label,text,action,extra),mood,scene})
function funny(chef,q,prior){
 const topics=['过早','热干面','面条','芝麻酱','筷子']
 const topic=topics.find(t=>q.includes(t))||pick(topics)
 const choices=replies.joke.map((text,id)=>({text,id})).filter(x=>x.id!==prior)
 const j=pick(choices)
 return voice('讲个笑话',j.text,'说笑',chef?'从容':'吃面',null,{topic,variant:j.id})
}
export function lineSafe(value){
 if(typeof value!=='string')return ''
 const line=value.normalize('NFKC').trim().replace(/^[「“"]|[」”"]$/g,'').trim()
  .replace(/[,!?:~]/g,c=>({',':'，','!':'！','?':'？',':':'：','~':'～'})[c])
 if(line.length<5||line.length>64||privateWords(line)||banned.test(line)||
  /[^\p{Script=Han}，。！？、～…：“”‘’— ]/u.test(line)||
  /(?:零|[一二两三四五六七八九十百千万]+)(?:单|克|斤|碗|元|块|折|分钟|小时|份|桌|人份)|(?:余量|尚余|库存|售价|单价|缺货|售罄|足够|充足|不足|补齐|保证|没问题|有货|免单|免费|折扣|赠送|过敏|到账|退款|收钱|收款|下单成功|已下单|已接|已经|已处理|已通知|已发|转账|赔偿|打折|加群|脏话|笨蛋|蠢|傻|减肥|身材|死|滚)/.test(line))return ''
 return line
}
const mainBatch=p=>p.singles.find(g=>g.waiting&&g.count>1)||p.singles.find(g=>g.count>1)||p.singles[0]
const qty=(n,s)=>n+s.unit
const join=xs=>xs.filter(Boolean).join('，')+'。'
const gapLine=s=>s.name+'缺'+qty(s.short,s)
const gapAct=(s,owner)=>s?owner?act('supply','去补料',s.id):act('wait','看等料'):null
function stockAnswer(ctx,q,owner,plan,p){
 const rows=plan.stock().sort((a,b)=>b.name.length-a.name.length)
 const text=q.replace(/[鱼与于余雨][子籽仔紫梓][酱将浆匠江]|鱼子|鱼籽/g,'鱼籽酱').replace(/鱼籽酱酱/g,'鱼籽酱')
 const matches=rows.filter(s=>text.includes(s.name)||(s.name==='香葱'&&text.includes('葱'))||(s.name==='面条'&&/面还|剩.*面$|面有多少/.test(text)))
 const s=matches[0]||(!/芝麻酱|辣酱|豆瓣酱|甜面酱|牛肉酱/.test(text)&&/酱/.test(text)&&rows.filter(v=>v.name.endsWith('酱')).length===1?rows.find(v=>v.name.endsWith('酱')):null)
 if(matches.length>1)return short('核对库存',join(matches.slice(0,5).map(x=>x.name+'现存'+qty(x.balance,x)+(x.short?'、缺'+qty(x.short,x):''))),gapAct(p.missing[0],owner))
 if(s){
  const uncertain=p.unknown.some(item=>(item.option||item.name).includes(s.name))
  const detail=join([s.name+'现存'+qty(s.balance,s),s.committed?'待做单要用'+qty(s.committed,s):'',s.short?'还缺'+qty(s.short,s):'还能用'+qty(s.free,s)])
  return short('查'+s.name,detail+(uncertain?'另有用量没填，需现场核对。':''),s.short?gapAct(s,owner):uncertain?act('check','查用量'):null)
 }
 if(/辣酱|芝麻酱|豆瓣酱|甜面酱|牛肉酱|有多少.+[菜肉蛋粉盐油酱]|(?:仓库|库存)里?的?.{2,7}(?:还有|还剩)/.test(text)&&!/(?:现在|总共|目前|今天|大概)(?:还剩|还有)/.test(text))
  return short('查原料','没查到这种原料，请说入库时的名字。')
 const [first,...rest]=p.missing
 if(first){
  const summary=join([first.name+'现存'+qty(first.balance,first),'待做需要'+qty(first.required,first),'还缺'+qty(first.short,first)])
  return short('查库存',summary+(rest.length?'另外'+join(rest.slice(0,3).map(gapLine)):''),gapAct(first,owner))
 }
 return short('查库存',join([p.count?'已配方的原料够做当前订单':'暂时没有待做单',...rows.slice().sort((a,b)=>a.id-b.id).slice(0,3).map(x=>x.name+'现存'+qty(x.balance,x)),p.unknown.length?'还有用量待核对':'']),p.unknown.length?act('check','查用量'):null)
}
function workload(p){
 return join(['后厨还有'+p.count+'单没出餐',p.can?p.can+'单可做':'',p.checks?p.checks+'单要核对':'',p.waiting?p.waiting+'单等料':''])
}
const batchAnswer=g=>short('查这批面',join([g.name+'单点'+g.count+'单','能先做'+g.can+'碗',g.checks?g.checks+'碗要核对':'',g.waiting?g.waiting+'碗等料':'',g.gap?gapLine(g.gap):'']),g.can?act('ok','看可做单',g.id):g.waiting?act('wait','看等料',g.id):act('check','查用量',g.id))
function team(ctx,q,owner,plan,p){
 const first=p.missing[0],paused=plan.paused[0],alt=paused?.alternative
 if(/打包|外带|带走/.test(q))return short('查打包',join(['待做的打包单有'+p.packing+'单',p.packing&&ctx.reviews.packingTips().length?'有打包提醒，出餐前看一下':'']))
 if(/评价|差评|口碑|投诉/.test(q)){
  const tips=ctx.reviews.kitchenTips()
  if(!owner)return short('出餐提醒',tips.length?'有'+tips.length+'条出餐提醒，请看后厨检查项。':'目前没有待检查的出餐提醒。')
  const f=ctx.reviews.followUp(p)
  return short('口碑管家',f?join([f.sample?'演练评价':'待跟进评价',f.state==='done'?'后厨已检查，等店主复查':f.delay?'有等候问题，先和后厨核对':'有打包问题，出餐前留意包装']):'目前没有关联的待处理评价。',act('review','看评价'))
 }
 if(!owner&&/会员|街坊|海报|宣传|主推|营业额|营收|利润|账本|收银/.test(q))return short('权限提醒','这项由店主查看，我可以帮你查单和查料。')
 if(/会员|街坊|提醒顾客/.test(q)){
  const n=ctx.members.interest().filter(x=>x.wait).reduce((a,c)=>a+c.watching,0)
  return short('街坊管家',n?'有'+n+'张面卡等补料，等恢复供应再由店主确认。':'目前没有面卡在等补料提醒。',act('member','看面卡'))
 }
 if(/海报|宣传|主推|引流/.test(q))
  return short('宣传员',paused?join([paused.name+'还要等料，先别主推',alt?'可以看看'+alt.name:'先检查在售菜品']):'先核对余料和评价，再决定今天主推什么。',act('poster','看宣传'))
 if(/替代|换菜|换什么|换啥|怎么跟客|怎么和客|怎么跟顾客|怎么说|顾客等|客人等/.test(q))
  return short('点单员',paused?join([paused.name+'还在等料',alt?'可以问顾客愿不愿换成'+alt.name+'，每份'+cash(alt.price):'请先问顾客是否愿意等','确认后再改']):'暂无因缺料要换的菜品。',owner&&first?act('counter','看订单'):null)
}
export function chefAnswer(ctx,q,owner,mode='question'){
 const plan=ctx.plan(),p=plan.summary,g=mainBatch(p),first=p.missing[0]
 const scene=first?'等料':p.count>=8?'高峰':p.checks?'核对':'从容'
 if(mode==='greet'||mode==='rush'){
  if(mode==='rush'&&p.count<8)return short('忙时提醒','')
  if(p.count>=8)return voice('师傅辛苦了','师傅辛苦了！'+(g?.gap?'这批面能先做'+g.can+'碗，'+gapLine(g.gap)+'。':workload(p)),'鼓劲',scene,g?.can?act('ok','看可做单',g.id):gapAct(first,owner))
  return short('师傅辛苦了','师傅辛苦了！我在，随时问我还有多少单。')
 }
 const table=q.match(/(\d{1,3}|[零〇一二两三四五六七八九十]{1,3})号?桌/)
 if(table){
  const cn=n=>'零一二三四五六七八九'.indexOf(n.replace('两','二').replace('〇','零'))
  const s=table[1],a=s.split('十')
  const seat=/^\d+$/.test(s)?Number(s):a.length===2?(a[0]?cn(a[0]):1)*10+(a[1]?cn(a[1]):0):Number([...s].map(cn).join(''))
  if(!(seat>0))return short('查桌号','请再说一遍桌号。')
  const rows=ctx.db.prepare("SELECT id,stage FROM orders WHERE kind='dine' AND seat GLOB '[0-9]*' AND seat NOT GLOB '*[^0-9]*' AND CAST(seat AS INTEGER)=? AND stage IN ('new','cooking','ready') ORDER BY id").all(seat)
  const states={wait:'等料',check:'待核对',new:'待接单',cooking:'制作中',ready:'可取餐'}
  const totals={}
  for(const row of rows){
   const state=plan.tickets.get(row.id)?.state
   const label=states[state]||states[row.stage]
   totals[label]=(totals[label]||0)+1
  }
  return short('查桌号',rows.length?join([seat+'号桌',...Object.entries(totals).map(([k,n])=>n+'单'+k)]):seat+'号桌没有进行中的单。')
 }
 if(/好难|吃不消|好累|点累|很累|累了|太累|累死|好忙|太忙|忙不来|忙不过|忙死|加油|打打?气|鼓鼓?劲|鼓励|安慰|干不动|撑不住|烦死|压力|崩溃|单太多|单子好多|好多单/.test(q)&&!/还有好多单|多少单/.test(q))
  return voice('歇口气',pick(replies.cheer),'鼓劲',scene)
 const t=team(ctx,q,owner,plan,p)
 if(t)return t
 if(/^(?:有|还有|现在有)?多少单(?:可以|能)(?:做|出餐)|待做.*可做|全店.*能做|能做几单|能先做多少单/.test(q))return short('可做单','全店有'+p.can+'单原料已留，可以做。',p.can?act('ok','看可做单'):null)
 if(/这批|这几碗|这十|这10|单点|这波|能.{0,3}(?:几|多少)碗|够.{0,3}(?:几|多少)碗|(?:炸酱面|招牌面|炸酱).*(?:多少单|几单|可做)/.test(q)){
  const named=plan.dishes().find(d=>q.includes(d.name)||/炸酱面|招牌面/.test(q)&&/炸酱面/.test(d.name))
  const hit=named?p.singles.find(s=>s.id===named.id):g
  if(named&&/再|多接|额外|新单/.test(q)){
   const n=plan.capacity(named.id).remaining
   return short('余量',n==null?'这道菜的用量还没填全。':'留好待做单的料，还够再做'+n+'碗'+named.name+'。')
  }
  return hit?batchAnswer(hit):short('查这批面','现在没有这批单点面。'+workload(p))
 }
 if(/库存|仓库|库房|余料|缺|原料|料还|酱|鱼子|鱼籽|[鱼与于余雨][子籽仔紫梓][将浆匠江]|葱|面条|还剩.*面|补多少/.test(q)||plan.stock().some(s=>q.includes(s.name)))return stockAnswer(ctx,q,owner,plan,p)
 if(/等料|等着料|等补料|卡住/.test(q))return short('等料单',join([p.waiting+'单等料',...p.missing.slice(0,3).map(gapLine)]),p.waiting?act('wait','看等料'):null)
 if(/核对|加料|配方|克数/.test(q))return short('查用量',p.unknown.length?'请核对'+[...new Set(p.unknown.map(u=>u.option||u.name))].slice(0,3).join('、')+'的实际用量。':'当前没有漏填用量的加料。',p.unknown.length?act('check','查用量'):null)
 if(/先做|先出|先忙|下一个|下一单|怎么办|怎么排|支个招|出个主意|怎么安排|忙得过来/.test(q)){
  const id=[...plan.tickets].find(([,v])=>v.state==='ok')?.[0]
  const order=id&&ctx.db.prepare('SELECT seat,kind,stage FROM orders WHERE id=?').get(id)
  const next=order?(order.kind==='pack'?'打包单':/^\d+$/.test(order.seat)?Number(order.seat)+'号桌':'排在前面的堂食单'):''
  const text=order?join([order.stage==='cooking'?'先顾好正在做的'+next:'先做'+next,'原料已经留好',first?gapLine(first):'']):p.waiting?'先补料或和顾客确认换菜。':p.checks?'先核对用量。':'还没有待做单，先歇一歇吧。'
  return voice('先做哪单',text,'支招',scene,order?act('ok','看可做单'):gapAct(first,owner))
 }
 if(/待取|取餐|已出餐|做好了|待接|刚下|新单|没接|制作中|正在做|在做/.test(q)){
  const [stage,name]=/待取|取餐|已出餐|做好了/.test(q)?['ready','待取餐']:/制作中|正在做|在做/.test(q)?['cooking','制作中']:['new','待接单']
  const n=ctx.db.prepare('SELECT count(*) n FROM orders WHERE stage=?').get(stage).n
  return short(name,name+'有'+n+'单。',n?act(stage,'看订单'):null)
 }
 if(/单|还有多少|几个活|排队|忙吗|几份|多少份|几碗|多少碗|出餐|做完|报数|进度|忙不忙/.test(q))return short('查单量',workload(p),p.can?act('ok','看可做单'):gapAct(first,owner))
 return short('后厨帮手','师傅，我能查单、查库存、排先后。也可以跟我说，来个笑话。')
}
export async function answer(ctx,req,res,q,chef,mode,prior,context){
 if(mode==='question'){
  if(/关[麦卖迈脉]|闭[麦卖迈脉]|关(?:掉|闭|一下)?(?:[麦卖]克风|话筒|语音|麦)|别听|停止监听|关了吧|不听了/.test(q))return {...short('已关麦','麦克风已关闭。'),stop:true}
  if(!chef&&(needsCheck(q)||req.body?.check===true))return {...short('请核实配料',checkMessage,act('restart','重新问')),check:true}
  if(!q||/^(在吗|在不在|你在吗|喂|听见了吗|你好啊?)$/.test(q))return short('我在',chef?'我在，师傅你说。':'我在，你说。')
  if(/^(?:你是谁|你叫什么|你叫什么名字|介绍一下自己|你能干什么|你会什么)[呀啊吗]?$/.test(q))
   return short('豚豚',chef?'我是豚豚，能帮师傅查单、看余料、排先后。':'我是豚豚，帮你搭配这顿饭，也能讲个笑话。')
  if(/下单吧|帮我下单|替我下单|改价|改库存|加库存|帮我.{0,4}(?:补料|进货|扣|取消|改|付款|退款|出餐|接单|换菜|发)|直接.{0,3}(?:出餐|通知|免单|收钱|换菜|下单)|取消订单|删除|确认收款|确认出餐|现在接单|替我|已付款/.test(q))return short('请手动确认','我只能帮你查看和出主意，实际操作请在页面上确认。')
  if(privateWords(q))return short('保护隐私','不用报个人资料，换个问题吧。')
  if(!chef&&/库存|仓库|库房|后厨|多少单|几单|剩几碗|多少克|成本|进货|缺多少|利润|收银|营业额|收入|排单|店主|管理|配方|员工|其他桌|别桌/.test(q))
   return short('店内信息','我可以帮你看在售菜单，自己的订单进度请点“我的订单”。',act('orders','我的订单'))
  if(/玩笑|幽默|逗我|逗个|好笑|搞笑|笑话|来个梗|段子|开心一下|再来一个|再讲|再说一个/.test(q))return funny(chef,q,prior)
 }
 if(chef)return chefAnswer(ctx,q,req.user.role==='owner',mode)
 if(mode!=='question')return short('你好呀','我在！想吃什么，还是听个面馆笑话？')
 if(/等了|等多久|催单|多久能|我的订单|好了吗|出餐|取餐|我点的/.test(q))
  return short('看进度','让您久等了，点我的订单可以看实时进度。',act('orders','我的订单'))
 if(/你好|谢谢|心情|聊聊|无聊|打招呼|今天开心|饿死|好饿|好累|我累/.test(q)&&!/(吃什么|点什么|多少钱|怎么选)/.test(q))
  return voice('打个招呼',pick(replies.hello),'问候','吃面')
 if(!/面|粉|喝|汤|吃|饿|口味|推荐|价格|多少钱|招牌|点啥|辣|过敏|搭配|营业|几点|开门|打烊|过早|忌口|块|元|个人|几位|不想等|还能点|点什么|菜|饮品/.test(q)&&!ctx.liveMenu().some(d=>q.includes(d.name)))return short('问问豚豚','想吃什么、怎么搭配、听个笑话，都可以问我。')
 const result=await ctx.buddyMenu(req,res,q,context)
 const d=result.items.find(x=>!x.soldout)
 const listed=result.items.length&&result.items.every(x=>result.message.includes(x.name)&&result.message.includes(cash(x.price)))
 const summary=(result.plan?result.message+(result.message.includes(cash(result.plan.total))?'':'，合计'+cash(result.plan.total)+'。'):
  listed?result.message:result.speech).replace(/。+/g,'。').replace(/\s*¥(\d+(?:\.\d+)?)\s*/g,'$1元')
 return {...short('问菜单',summary.slice(0,230),result.plan?act('ask','看搭配'):d?act('dish','看菜品',d.id):null),context:result.context,assisted:result.assisted}
}
