import {tasks} from './astra.js'
import {banned,sensitive} from './base.js'
import {cash} from './meal-plan.js'
const offer=d=>({编号:d.id,菜名:d.name,口味:d.desc,类别:d.category,单价:cash(d.price),加料:(d.opts||[]).map(o=>[o.name,cash(o.price)])})
const noteText=(note,chosen,all)=>{
 if(typeof note!=='string')return ''
 const s=note.normalize('NFKC').trim().replace(/\s+/g,' ')
 // 推荐文字不可另报价格、承诺食安或推荐方案以外的菜品。
 if(!s||s.length>550||sensitive.test(s)||banned.test(s)||/[\d一二三四五六七八九十百千万零两.]+\s*(?:元|块|折)|[¥￥$]|https?:|www\.|免费|返现|过敏|不过敏|放心吃|治病|保证|零风险|免单|代付|减免|优惠券|已下单|已支付|已收款|(?:已|会)扣款|微信号/.test(s))return ''
 if(all.some(d=>d.name&&s.includes(d.name)&&!chosen.some(c=>c.id===d.id)))return ''
 return s
}
export async function suggest({ask,query,result,all}){
 const choosing=!!result.plan
 const task=choosing?'plan':'menu'
 const input={用餐意图:query,菜单:(choosing?result.eligible:result.choices).map(offer)}
 if(choosing)Object.assign(input,{人数:result.plan.people,预算上限:result.plan.budget==null?undefined:cash(result.plan.budget),
  方案:result.plans.map((p,id)=>({编号:id,...p}))})
 const raw=await ask(tasks[task],JSON.stringify(input),{task})
 const parsed=JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0]||'null')
 if(!parsed)return null
 let selected
 if(choosing){
  const valid=Number.isInteger(parsed.index)&&parsed.index>=0&&parsed.index<result.plans.length
  const self=result.custom?.(parsed.lines,valid?parsed.index:0)
  if(!self&&!valid)return null
  selected=self||result.describe(parsed.index)
  if(self&&self.plan.total!==result.plan.total&&parsed.index!==undefined&&!parsed.lines?.length)return null
 }else{
  if(!Array.isArray(parsed.ids))return null
  const choices=[...new Set(parsed.ids)].map(i=>result.choices.find(d=>d.id===i))
  if(!choices.length||choices.some(d=>!d))return null
  selected={...result,choices}
 }
 const note=noteText(parsed.note,selected.choices,all)
 if(note)selected.message=choosing?selected.message+' '+note:note
 return selected
}
