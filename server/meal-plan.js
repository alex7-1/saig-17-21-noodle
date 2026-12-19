import {cnNumber} from './ledger-parse.js'

// 客人说的总价、单价和人均是三种约束。金额一律用分，自配方案和预备方案均由门店核价。
const nums='[0-9零〇幺一二两俩三四五六七八九十百千万]+(?:[.点][零〇一二两三四五六七八九0-9]{1,2})?'
const moneyPattern=new RegExp('('+nums+')(?:元|块钱?|圆|人民币|以内|以下|左右|上下)')
const bare=new RegExp('(?:预算(?:是|有)?|不超(?:过)?|最多|不多于|一共|总共|花(?:满|到|掉)?|有|人均|每人|每份|总价|一共就|控制在|价位|[¥￥])('+nums+')(?![\\d.个位人名碗份杯桌])')
const peoplePattern=new RegExp('('+nums+')(?:个?人|名(?:顾客|大人|客人)?|位)(?!置)')
const servingPattern=new RegExp('('+nums+')(?:碗|份|杯|盘)')
const beforeDish=new RegExp('('+nums+')(?:碗|份|杯|盘)(?:的)?(?:鱼籽)?$')
const afterDish=new RegExp('^(?:来|要|点)?('+nums+')(?:碗|份|杯|盘)')
export const needsCheck=s=>/过敏|忌口|麸质|乳糖|孕妇|儿童能|花生|清真|不耐受/.test(normalize(s))
export const checkMessage='菜品可能共用厨具。有过敏或特殊忌口，请先向店员核实配料和制作方式。'
const single=/(?:每(?:一)?(?:份|道菜?|碗|杯)|单份|单碗|单价|一份不超|每个菜)(?:价格|价钱|控制在|预算|最多|不超过?|在|都|要|低于|不高于|小于|花|是|只|能|别超过|的|不多于|不能超|过|想|大约|大概)*$/
const perHead=/(?:人均|每人|每个人|一人|每位|一个人)(?:的|大约|预算|限额|不超过?|不多于|最多|不能超|过|都|想|花|吃|是|有|出|约|控制在|在)*$/
export const cash=n=>'¥'+(n/100).toFixed(2).replace(/\.00$/,'')
const int=x=>{const n=cnNumber(x);return Number.isSafeInteger(n)&&n>=0?n:null}
const normalize=s=>String(s).normalize('NFKC').replace(/\s/g,'').replace(/([鱼渔])(?:仔|子|紫|籽)(?:杂|榨|炸|渣)酱面/g,'鱼籽炸酱面').replace(/[榨杂渣]酱面/g,'炸酱面')
export function intent(raw){
 const s=normalize(raw)
 const m=s.match(moneyPattern)||s.match(bare)
 const sum=m?Math.round(cnNumber(m[1])*100):null
 const before=m?s.slice(0,m.index)+m[0].split(m[1])[0]:''
 const scope=single.test(before)?'item':perHead.test(before)&&!/(?:一共|总共|合计|整桌|整单|总预算)$/.test(before)?'person':'total'
 const p=s.replace(/一人(?=一[份碗杯盘])/g,'每人').match(peoplePattern),q=s.match(servingPattern)
 const people=p?int(p[1]):/我们俩|咱俩|两口子|两个人|我俩|俩人|我和朋友两人/.test(s)?2:/一家三口/.test(s)?3:null
 const portions=q?int(q[1]):null
 return {s,scope,amount:sum,people,portions,hasCount:!!(p||q),unit:q?.[0].slice(-1)||''}
}
export function restrictions(input){
 const rules=[]
 if(/不(?:想|要|能|爱|太)?吃辣|不想要辣|别放辣|不辣|不要辣|免辣|少辣|清淡|忌辣|无辣/.test(input))rules.push(/辣/)
 if(/吃素|素食|素的|素面|全素|素菜|不吃肉|不要肉|不要荤/.test(input))rules.push(/肉|猪|牛|鸡汤|排骨|虾|鱼|鸭/)
 if(/不吃猪|不要猪|忌猪/.test(input))rules.push(/猪|肉酱/)
 if(/不吃牛|不要牛|忌牛/.test(input))rules.push(/牛/)
 if(/不要酒|不能喝酒|不含酒|不喝酒|无酒精|忌酒/.test(input))rules.push(/(?<!不)含酒精|米酒|蛋酒/)
 if(/不吃鱼|不要鱼|海鲜不要|不吃海鲜/.test(input))rules.push(/鱼|虾|海鲜/)
 if(/不吃蛋|不要蛋|不要鸡蛋|不吃鸡蛋/.test(input))rules.push(/蛋/)
 if(/不吃葱|不要葱|去葱|免葱/.test(input))rules.push(/葱/)
 if(/不吃芝麻|不要芝麻/.test(input))rules.push(/芝麻/)
 return d=>!rules.some(r=>r.test(d.name+' '+d.desc+' '+d.category))
}
const main=d=>/面食|主食|饭类|粉面|盖饭|饭$|面$|粉$|馄饨$|水饺$/.test(d.category+' '+d.name)
const drink=d=>/饮品|汤饮|饮料|茶饮|奶茶|饮品|酒水/.test(d.category+' '+d.name)
const alcoholic=d=>/米酒|蛋酒|(?<!不)含酒精/.test(d.name+' '+d.desc)
const unit=d=>/面$|粉$|粥$|藕汤$|热汤$/.test(d.name)?'碗':drink(d)?'杯':'份'
const row=(d,q)=>({id:d.id,name:d.name,price:d.price,version:d.version,qty:q,unit:unit(d)})
const can=(d,n)=>n>=1&&n<=99&&(d.stock==null||d.stock<0||d.stock>=n)
const label=rows=>rows.map(x=>x.name+x.qty+x.unit+(x.opts?.length?'（每'+x.unit+x.opts.join('、')+'）':'')).join('、')
const cost=rows=>rows.reduce((s,r)=>s+r.qty*r.price,0)
const noPlan=message=>({choices:[],force:true,message})
function namedMeals(s,items,store){
 const exact=items.filter(d=>s.includes(d.name)&&!s.includes('不要'+d.name)&&!s.includes('不吃'+d.name))
 if(exact.length)return exact
 if(/招牌|主打/.test(s))return [items.find(d=>d.name===store.sub&&!d.soldout)||items.find(d=>!d.soldout)].filter(Boolean)
 if(/炸酱面|鱼籽/.test(s)&&!/不吃鱼|不要鱼/.test(s))return items.filter(d=>/炸酱面|鱼籽/.test(d.name))
 return []
}
function quote(s,named,people,amount,scope,ok){
 if(!named.length||!/多少钱|多少元|多钱|几块|算钱|总价|价钱|一共|[碗份杯盘]|每人|每个|总共|想吃|来|要|点|加料/.test(s))return null
 const lines=[]
 const at=d=>s.includes(d.name)?s.indexOf(d.name):s.includes('炸酱面')?s.indexOf('炸酱面'):s.search(/招牌|主打|鱼籽/)
 const dishes=named.slice().sort((a,b)=>at(a)-at(b))
 const priced=amount!==null
 const shared=s.match(new RegExp('各(?:来|要)?('+nums+')(?:碗|份|杯|盘)'))
 let consumed=0
 for(const [i,d] of dishes.entries()){
  const pos=at(d),prefix=s.slice(consumed,pos)
  const part=s.slice(pos,i+1<dishes.length?at(dishes[i+1]):s.length)
  const name=part.startsWith(d.name)?d.name:part.match(/^(?:招牌面?|主打面?|鱼籽|炸酱面)/)?.[0]
  const nFront=prefix.match(beforeDish)
  const nBack=name&&part.slice(name.length).match(afterDish)
  if(nFront&&nBack||part.indexOf(d.name,1)>0)return noPlan('同一道菜有多种数量，请分开选每一份。')
  if(shared&&(nFront||nBack))return noPlan('同一道菜有多种数量，请分开选每一份。')
  const n=nFront||nBack||shared
  consumed=pos+(name?.length||0)+(nBack?.[0].length||0)
  const each=/每(?:个)?人|每位|一人一|人手一|人均/.test(s)
  const qty=n?int(n[1]):1
  const q=(each&&people?people*qty:!n&&people&&named.length===1?people:qty)
  if(!q||q>99)return noPlan('每道菜可以点 1 到 99 份，请确认数量。')
  if(d.soldout||!can(d,q)){
   if(priced)return null
   return noPlan(d.name+(d.soldout?'已售罄。':'目前只够 '+d.stock+' 份。'))
  }
  if(q>1&&/其中|只有一|单独一|一[份碗]不?加/.test(part))return noPlan('加料不同，请分开选每一碗。')
  const chosen=(d.opts||[]).filter(opt=>part.includes(opt.name)&&!['不','不要','别','不用','去掉'].some(t=>part.includes(t+opt.name)))
  if(chosen.some(x=>!ok({name:x.name,desc:'',category:''})))return noPlan('加料和忌口有冲突，请先核对。')
  if(chosen.filter(x=>x.group==='size').length>1)return noPlan('每份只选一种规格，请分别点选。')
  if(/(?<![不别])加(?:牛肉|煎蛋|面条?|鸡蛋|蛋)/.test(part)&&!chosen.length&&!/加什么|加料|可不可以|能不能|有没有/.test(part))return noPlan(d.name+' 没有这个加料选项，请点开菜品核对。')
  const line=row(d,q)
  if(chosen.length){
   line.opts=chosen.map(x=>x.name).sort()
   line.price+=chosen.reduce((sum,o)=>sum+o.price,0)
  }
  lines.push(line)
 }
 const hasExtra=lines.some(x=>x.opts?.length)
 if(lines.length===1&&!hasExtra&&priced&&people&&/每(?:个)?人|每位|一人一|人均/.test(s))return null
 if(lines.length===1&&!hasExtra&&!servingPattern.test(s)&&(priced||lines[0].qty===1&&!people))return null
 if(priced&&!hasExtra&&(!servingPattern.test(s)||/搭配|配点|还能|再来|有什么推荐/.test(s)))return null
 if(lines.length>12||lines.reduce((n,x)=>n+x.qty,0)>150||cost(lines)>5000000)return noPlan('这单数量较多，请联系店员核对。')
 const budget=priced?amount*(scope==='person'?(people||1):1):null,total=cost(lines)
 const amountText=label(lines)+'，合计 '+cash(total)
 if(priced&&total>budget)return noPlan(amountText+'，比整单预算多 '+cash(total-budget)+'。请调整份数或加料。')
 const rest=priced?(budget===total?'，正好用完':'，还剩 '+cash(budget-total)):''
 return {message:amountText+rest+'。',choices:dishes,force:true,plan:{lines,total,people:people||null,scope,budget}}
}

// 汤饮和配菜只分配合理的份数。先给每位顾客一份主食，不能为凑金额塞入多余的主食。
export function mealPlan(input,all,store,control={}){
 const q=intent(input),{s,amount,scope}=q
 const people=control.people??q.people
 if(q.hasCount&&((q.people!==null&&q.people<1)||q.portions===0)||people!=null&&(!Number.isInteger(people)||people<1||people>99))return noPlan('请告诉我 1 到 99 人中的实际人数。')
 if(amount!==null&&(!Number.isSafeInteger(amount)||amount<=0||amount>5000000))return noPlan('请说一个有效的用餐预算。')
 if(scope==='item')return null
 const active=all.filter(d=>d.active),ok=restrictions(s)
 const named=namedMeals(s,active,store)
 if(named.some(d=>!ok(d)))return noPlan('点名的菜和忌口有冲突，先和店员核对配料吧。')
 if(named.some(d=>d.soldout))return noPlan(named.find(d=>d.soldout).name+' 已售罄，换一道试试。')
 if(named.length===1&&amount===null&&/(加料|规格|配料)(有|要|多少|价格|是|怎么|哪些|可以)/.test(s))return null
 const bill=quote(s,named,people,amount,scope,ok)
 if(bill)return bill
 if(amount===null&&!people&&!/搭配|套餐|一餐|一起吃|配什么|一碗.+一杯|^今天有什么推荐[呀啊呢吗？?]*$|^推荐点什么[呀啊呢吗？?]*$/.test(s))return null
 if(amount===null&&named.length===1&&/配料|原料|成分|辣不辣|怎么做|加什么/.test(s))return null
 const asDrink=/只喝|光喝|只要饮|饮料|喝点|喝什么/.test(s)&&!/搭配|再来|一起|加一|吃面/.test(s)
 const asSide=/只要小吃|只要凉菜|只吃小吃/.test(s)
 const eligible=active.filter(d=>!d.soldout&&d.price>0&&can(d,1)&&ok(d)&&(!alcoholic(d)||/蛋酒|米酒|想喝酒/.test(s)))
 const requested=named.find(main)||named[0]
 let mains=eligible.filter(d=>asDrink?drink(d):asSide?(!main(d)&&!drink(d)):main(d))
 if(requested&&!mains.includes(requested))mains=[requested,...mains]
 if(!mains.length)return noPlan('在售菜单中没有符合条件的菜，请换个口味或问店员。')
 const per=scope==='person',max=amount===null?null:amount*(per?(people||1):1)
 let guests=people||(!/每(?:个)?人|每位|人均/.test(s)&&q.unit==='碗'&&q.portions?q.portions:null)
 if(guests>99)return noPlan('这单人数较多，请联系店员核对。')
 const center=mains.find(d=>d.name===store.sub)||mains[0]
 const guess=amount!==null&&!guests&&!per
 const suggest=guess?Math.min(10,Math.max(1,Math.round(amount/(center.price+700)))):1
 const counts=guests?[guests]:guess?[...new Set([suggest,Math.max(1,suggest-1),Math.min(10,suggest+1),1])]:[1]
 const sides=eligible.filter(d=>!main(d)&&!drink(d)).slice(0,8)
 const drinks=eligible.filter(drink).slice(0,8)
 const pair=!asDrink&&!asSide&&!/只(?:要|吃|来|点).{0,6}面|不搭配|不要其他|不要别的|只要主食/.test(s)
 const onlyDish=!!requested&&(amount===null||q.portions||/每(?:个)?人|每位|各吃/.test(s))&&!/搭配|套餐|加个|配什么|再加|再配/.test(s)
 const pickCount=d=>d?d.stock>=0?Math.min(99,d.stock):99:0
 const economy=/便宜|省钱|实惠|划算|省点/.test(s)&&!/花满|用完|尽量花/.test(s)
 const rank=(a,b)=>economy?a.total-b.total||b.score-a.score:max===null?b.score-a.score||a.total-b.total:b.total-a.total||b.score-a.score
 const plans=[]
 let shortage=''
 const eachQty=(/每(?:个)?人|每位|人均/.test(s)&&q.unit==='碗'&&q.portions)||1
 if(requested&&guests){
  const needed=guests*eachQty*requested.price
  if(!can(requested,guests*eachQty))shortage=requested.name+'目前不足 '+guests*eachQty+' 份。'
  else if(max!==null&&needed>max)shortage=requested.name+guests*eachQty+unit(requested)+'需 '+cash(needed)+'，比整单预算多 '+cash(needed-max)+'。'
 }
 const pool=requested&&!shortage?[requested]:[...new Set([center,...mains])].slice(0,20)
 for(const n of counts){
  const parts=n*eachQty,bases=pool.filter(x=>can(x,parts)).map(x=>[row(x,parts)])
  if(!requested&&!asDrink&&!asSide&&n>=2&&n<=20&&eachQty===1&&max!==null&&!/都要一样|同一种|一样的/.test(s)){
   for(const other of pool.slice(0,7)){
    if(other.id===center.id)continue
    for(let k=1;k<n;k++)if(can(center,n-k)&&can(other,k))bases.push([row(center,n-k),row(other,k)])
   }
  }
  for(const base of bases){
   const d=pool.find(x=>x.id===base[0].id),left=max===null?Infinity:max-cost(base)
   if(left<0)continue
   const pairable=pair&&!onlyDish&&main(d)
   const extra=named.filter(x=>x.id!==d.id&&x!==requested)
   const drinksAllowed=pairable&&!/不要饮料|不要喝的|不喝饮料|不要汤饮/.test(s)?drinks:[]
   const extrasAllowed=pairable&&!/不要小吃|不要配菜|不要凉菜/.test(s)?sides:[]
   const candidates=[]
   for(const drinkItem of [null,...drinksAllowed])for(const side of [null,...extrasAllowed]){
    if(drinkItem===d||side===d)continue
    const capDrink=drinkItem?Math.min(pickCount(drinkItem),n,150-parts):0
    const capSide=side?Math.min(pickCount(side),Math.ceil(n/2),150-parts):0
    const nDrinks=drinkItem?[...new Set([capDrink,Math.min(capDrink,Math.floor(left/drinkItem.price)),Math.floor(n/2),1])]:[0]
    for(const c of nDrinks){
     if(c<0||c>capDrink||(drinkItem&&!c))continue
     const room=left-(drinkItem?.price||0)*c
     const h=side?Math.min(capSide,Math.floor(room/side.price)):0
     if(room<0||side&&!h||parts+c+h>150)continue
     const lines=[...base,...(c?[row(drinkItem,c)]:[]),...(h?[row(side,h)]:[])]
     if(extra.some(x=>!lines.find(y=>y.id===x.id)))continue
     const total=cost(lines)
     if(total>5000000||max!==null&&total>max)continue
     const score=(d.name===store.sub?18:0)+(c===n?12:0)+(base.length===2?3:0)+(pairable&&lines.length>1?6:0)+(h?2:0)-(guess?Math.abs(n-suggest)*10:0)-(c&&c!==n?4:0)
     candidates.push({lines,total,people:n,score})
    }
   }
   candidates.sort(rank)
   plans.push(...candidates.slice(0,4))
  }
 }
 if(!plans.length){
  const least=Math.min(...mains.map(d=>d.price))*(guests||1)*eachQty
  if(shortage)return noPlan(shortage+'请调整份数或预算。')
  if(max!==null&&least>max)return noPlan('整单预算 '+cash(max)+' 不够，'+(guests||1)+' 人按每人 '+eachQty+' 份计算，至少需要 '+cash(least)+'。')
  return noPlan('当前份数、库存和口味暂时配不齐，请调整条件。')
 }
 plans.sort(rank)
 const eligiblePlans=plans.filter(x=>max===null&&!economy?x.score>=plans[0].score-10:x.total===plans[0].total&&x.score>=plans[0].score-20).slice(0,24)
 const describe=index=>{
  const selected=eligiblePlans[index]||eligiblePlans[0],{lines,total,people:n}=selected
  const rest=max===null?'':max>total?'，还剩 '+cash(max-total):'，正好用完'
  const head=amount===null?(n+' 人，'):per?'人均预算 '+cash(amount)+'，'+n+' 人共可用 '+cash(max)+'，':'整单预算 '+cash(max)+'，'+(guess?'先按 ':'按 ')+n+' 人，'
  const sentence=(shortage?shortage+'可换成这套。':'')+head+label(lines)+'，合计 '+cash(total)+rest+'。'+(guess?'几位用餐？可按人数重算。':'')
  const plan={lines,total,people:n,scope,budget:max,assumed:!!guess,alternate:!!shortage}
  return {message:sentence,plan,choices:lines.map(x=>active.find(d=>d.id===x.id)),force:false,plans:eligiblePlans.map(x=>({搭配:label(x.lines),总价:cash(x.total),人数:x.people})),describe}
 }
 // 允许模型自行搭配。重建价格、份数和菜品版本，模型输出不能覆盖门店的金额与库存。
 const normal=describe(0)
 const validPool=eligible.filter(d=>mains.includes(d)||pair&&!onlyDish&&(
  drink(d)?!/不要饮料|不要喝的|不喝饮料|不要汤饮/.test(s):!main(d)&&!/不要小吃|不要配菜|不要凉菜/.test(s)))
 const custom=(proposed,index)=>{
  if(!Array.isArray(proposed)||!proposed.length||proposed.length>60||shortage||onlyDish||!pair)return null
  const lines=[],ids=new Set()
  for(const entry of proposed){
   const dish=validPool.find(d=>d.id===entry?.id)
   if(!dish||ids.has(dish.id)||!Number.isInteger(entry.qty)||!can(dish,entry.qty))return null
   ids.add(dish.id);lines.push(row(dish,entry.qty))
  }
  if(named.some(x=>!ids.has(x.id)))return null
  const p=eligiblePlans[index]||eligiblePlans[0],n=p.people
  const count=fn=>lines.reduce((t,line)=>t+(fn(validPool.find(d=>d.id===line.id))?line.qty:0),0)
  if(count(d=>mains.includes(d))!==n*eachQty||count(()=>true)>150||count(drink)>n||!asSide&&count(d=>!drink(d)&&!main(d))>n)return null
  const total=cost(lines)
  if(economy&&total>eligiblePlans[0].total)return null
  if(total>5000000||max!==null&&(total>max||total<eligiblePlans[0].total&&(/花满|用完|尽量花|正好|刚好/.test(s)||guess&&eligiblePlans[0].total===max)))return null
  eligiblePlans.push({lines,total,people:n,score:0})
  return describe(eligiblePlans.length-1)
 }
 return {...normal,custom,eligible:validPool}
}
