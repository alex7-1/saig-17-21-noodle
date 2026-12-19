import {intent} from './meal-plan.js'

// 只续用点餐条件，不存对话，也不把上次的自由文本拼进新问题。
const preferences=[
 ['不辣',/不(?:想|要|能|爱|太)?吃辣|别放辣|不辣|不要辣|免辣|少辣|清淡|忌辣|无辣/],
 ['吃素',/吃素|素食|素的|素面|全素|素菜|不吃肉|不要肉|不要荤/],
 ['不吃猪',/不吃猪|不要猪|忌猪/],['不吃牛',/不吃牛|不要牛|忌牛/],
 ['不吃鱼',/不吃鱼|不要鱼|海鲜不要|不吃海鲜/],['不吃蛋',/不吃鸡?蛋|不要鸡?蛋/],
 ['不喝酒',/不要酒|不能喝酒|不含酒|不喝酒|无酒精|忌酒/],
 ['不要葱',/不吃葱|不要葱|去葱|免葱/],['不要芝麻',/不吃芝麻|不要芝麻/],
 ['不要饮料',/不要饮料|不要喝的|不喝饮料|不要汤饮/],['不要小吃',/不要小吃|不要配菜|不要凉菜/],
 ['只要主食',/只要主食|只(?:要|吃|来|点).{0,6}面/],['省钱',/便宜|省钱|实惠|划算|省点/]
]
const valid=(n,max)=>Number.isSafeInteger(n)&&n>0&&n<=max
export function menuTurn(text,prior,people){
 const now=intent(text)
 const carry=prior&&typeof prior==='object'&&(
  /^(?:那|再|改为|改成|换成|如果|还是|不对|预算|人均|一共|能不能|能再|算上|我们改|调整|另外|来个|换个|加上|少点|不要|不吃|不喝|别放|去掉|也|还要|只要|能省)/.test(now.s)||
  now.people||now.amount!==null||preferences.some(([,rule])=>rule.test(now.s))
 )&&!/^(?:重新|从头|换个问题)|过敏|几点|营业|多少钱|什么价|配料|分开算|新一单/.test(now.s)
 const head=carry&&valid(prior.people,99)?prior.people:null
 const count=people??now.people??head
 const keep=carry&&now.amount===null&&valid(prior.amount,5000000)&&!/(不限|不管)预算|预算不限/.test(now.s)
 const amount=keep?prior.amount:now.amount,scope=keep&&prior.scope==='person'?'person':now.scope
 const selected=preferences.filter(([name,rule])=>rule.test(now.s)||carry&&Array.isArray(prior.flags)&&prior.flags.includes(name))
 const flags=selected.map(([name])=>name)
 const parts=[]
 if(keep)parts.push((scope==='person'?'人均':'整单预算')+amount/100+'元')
 if(count&&now.people===null)parts.push(count+'人')
 for(const [name,rule] of selected)if(!rule.test(now.s))parts.push(name)
 const query=[...parts,text].join('，')
 return {query,context:{people:count,amount,scope,flags}}
}
