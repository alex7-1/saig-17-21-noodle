// 第二次复核由店主在导入时主动选择。只发预设线索，原文、昵称、编号和图片不离店。
import {analyze} from './reviews-engine.js'
import {hasPrivacy} from './reviews-policy.js'
import {tasks} from './astra.js'
const cues=[
 [/不[太是]|没能|并非|没有|不算|不怎么/,'否定'],
 [/但|却|反而|可惜|结果|不过/,'转折'],
 [/好吃|惊喜|辛苦了|不错|感谢|满意|夸|回购/,'认可'],
 [/糟糕|离谱|失望|不满|生气|白写|恶心|没法吃/,'不满'],
 [/建议|希望|要是|能否/,'建议'],
 [/补救|解决了|重新做|挽回/,'提到补救']
]
export function localReader(ctx){
 if(!ctx.askFor)return null
 return {
  async status(){return !!(await ctx.ai?.status())?.planReady},
  async review(items,ask){
   const data=new Map(),seen=new Set(),batch=[]
   for(const item of items){
    if(item.masked||!item.text||hasPrivacy(item.text)||seen.has(item.fingerprint))continue
    seen.add(item.fingerprint)
    const p=analyze(item.text,item.rating)
    batch.push({key:item.fingerprint,features:{星级:item.rating||null,主题:p.topic,问题:p.anchor,初判:p.sentiment,线索:cues.filter(([re])=>re.test(item.text)).map(pair=>pair[1])}})
   }
   for(let i=0;i<batch.length;i+=60){
    const group=batch.slice(i,i+60)
    try{
     const raw=await ask(tasks.check,JSON.stringify({摘要:group.map(x=>x.features)}),{task:'check'})
     const labels=JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0]||'{}').labels
     if(!Array.isArray(labels)||labels.length!==group.length||labels.some(x=>!['good','neutral','bad'].includes(x)))break
     group.forEach((v,j)=>data.set(v.key,labels[j]))
    }catch{break}
   }
   return data
  }
 }
}
