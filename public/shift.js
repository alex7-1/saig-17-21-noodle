import {api,esc,icon,cost,modal,toast,confirmBox,busy} from './shared.js'
import {actionMark} from './action-marks.js'

const qty=(n,unit)=>Number(n).toLocaleString('zh-CN',{maximumFractionDigits:3})+' '+esc(unit)
const act=(key,text,cl='ghost sm',extra='')=>'<button type="button" class="btn '+cl+'" data-shift="'+key+'" '+extra+'>'+text+'</button>'
const filter=(key,text,id=0)=>act(key,text,'sm ghost','data-dish="'+id+'"')
const steps=(state,count)=>'<span class="sh-count '+state+'">'+count+'</span>'
const advice=()=>act('advice',icon('sparkles',16)+' 问店长','alt sm')
export function kitchenHead(p,owner){
 if(!p?.count)return ''
 const item=p.singles.find(g=>g.waiting&&g.count>1)||p.singles.find(g=>g.count>1)
 const gap=item?.gap||null,first=p.missing[0]
 const showGroup=!!item&&(!!gap||!first)
 const part=showGroup?item:p
 const id=showGroup?item.id:0
 const headline=showGroup?esc(item.name)+' · 单点 '+item.count+' 单':'待做 '+p.count+' 单'
 const main=gap||first
 const stats=steps('good',part.can)+' 单可做'+(part.checks?'　'+steps('checking',part.checks)+' 单核对':'')+(part.waiting?'　'+steps('hold',part.waiting)+' 单等料':'')
 const hint=main?esc(main.name)+' 缺 '+qty(main.short,main.unit):p.checks?'还有用量待核对':'原料够做'
 const details=main?(gap?'每份 '+qty(gap.amount,gap.unit)+' · 这批可用 '+qty(gap.available,gap.unit)+'，需 '+qty(gap.required,gap.unit):
  '现存 '+qty(main.balance,main.unit)+' · 待做需 '+qty(main.required,main.unit)):''
 const other=showGroup&&item.count<p.count?'另有 '+(p.count-item.count)+' 单'+(gap?.elsewhere?'，已留 '+qty(gap.elsewhere,gap.unit)+esc(gap.name):''):''
 const title=part.can?'先做 '+part.can+' 单':''
 const check=p.unknown.map(q=>esc(q.option||q.name)).join('、')
 const count=part.count
 const dots=count<=24?'<div class="sh-dots" aria-hidden="true">'+Array.from({length:count},(_,i)=>'<i class="'+(i<part.can?'good':i<part.can+part.checks?'checking':'hold')+'"></i>').join('')+'</div>':''
 return '<section class="sh-kitchen '+(main?'sh-lack':'')+'" aria-label="备料员排单">'+
  '<div class="sh-main"><div class="sh-num"><div class="sh-role">'+icon('package-check',17)+'备料员 <em>18</em><span>'+headline+'</span></div>'+
  '<div class="sh-totals">'+stats+'</div>'+dots+
  (showGroup&&item.first.length?'<small>先做 '+item.first.map(x=>esc(x)).join('、')+(item.can>3?' 等':'')+'</small>':'')+'</div>'+
  '<div class="sh-sum"><strong>'+hint+'</strong>'+(details?'<p>'+details+'</p>':'')+(other?'<small>'+other+'</small>':'')+
  (p.missing.length>1?'<small>全店还缺 '+p.missing.filter(q=>q.id!==main.id).map(q=>esc(q.name)+' '+qty(q.short,q.unit)).join('、')+'</small>':'')+
  '</div><div class="sh-tools">'+(main?owner?act('supply',actionMark('supply')+'去补料','sun sm','data-bin="'+main.id+'"'):
  p.missing.find(x=>x.id===main.id)?.requested?'<span class="pill">已报缺料</span>':act('request','报缺料','sun sm','data-bin="'+main.id+'"'):'')+
  (title?filter('ok',title,id):'')+(part.waiting?filter('wait','等料 '+part.waiting+' 单',id):'')+
  (owner?advice():'')+'</div></div>'+
  (check?'<div class="sh-foot">'+icon('clipboard-list',16)+'<span>'+check+' 未填用量，需核对实物</span>'+filter('check','查看核对')+'</div>':'')+
  '</section>'
}

export function frontHead(p){
 if(!p?.waiting)return ''
 return '<div class="sh-line warn"><div>'+icon('utensils',18)+' <b>点单员 · '+p.waiting+' 单等料</b><p>先和顾客确认等候或换菜，再收款。</p></div>'+filter('wait','去沟通')+'</div>'
}

export function related(p){
 if(!p?.waiting||!p.paused)return ''
 const f=p.follow,held=p.paused[0],alt=held?.alternative
 const watchers=(p.watch||[]).filter(w=>w.wait).reduce((n,w)=>n+w.watching,0)
 const action=(key,ico,role,msg,label)=>'<button data-shift="'+key+'">'+icon(ico,17)+'<span><b>'+role+'</b><small>'+msg+'</small></span><i>'+label+icon('chevron-right',14)+'</i></button>'
 return '<div class="sh-related">'+
  action('counter','utensils','点单员',alt?'可商量换'+esc(alt.name)+' '+cost(alt.price):'先确认是否愿意等','看订单')+
  action('review','messages-square','口碑管家',f?(f.sample?'演练评价 · ':'')+(f.state==='done'?'待复查':f.delay?'等候问题':'打包问题'):'别让顾客白等','看评价')+
  (held?action('poster','palette','宣传员',esc(held.name)+' 暂不主推','换主推'):'')+
  action('member','ticket','街坊管家',watchers+' 张面卡等补料，暂不提醒','看面卡')+'</div>'
}

export function ticketNote(o,kitchen){
 if(!o.prep)return ''
 const p=o.prep
 if(!kitchen)return o.wait?'<div class="sh-ticket wait">等补料'+(o.swap?' · 可换 '+esc(o.swap.name)+' '+cost(o.swap.price)+'，少收 '+cost(o.total-o.swap.price):' · 请先和顾客沟通')+'</div>':''
 const hidden=p.unchecked?.map(x=>esc(x.option||x.name)).join('、')
 return '<div class="sh-ticket '+p.state+'">'+(p.state==='ok'?icon('circle-check',16)+' 原料已留':
  (p.short.length?'本单缺 '+p.short.map(q=>esc(q.name)+' '+qty(q.amount,q.unit)).join('、'):'')+
  (hidden?(p.short.length?' · ':'')+'核对 '+hidden:''))
  +'</div>'
}

export async function consultHere(ctx,span=30){
 const report=await api('/api/members/report?span='+span)
 if(ctx.signal.aborted)return
 const lead=report.crew.leaders.find(l=>l.id===report.crew.first)
 const d=modal('店长建议','<div class="stack"><div class="sh-brief"><b>近 '+report.span+' 天 · '+esc(lead.role)+'</b><p>'+esc(lead.text)+'</p></div>'+
  '<div class="sh-answer" aria-live="polite">按本店订单、库存和已授权的汇总判断。</div>'+
  '<button class="btn" id="sh-ask">'+icon('sparkles',17)+'请店长分析</button></div>')
 d.el.querySelector('#sh-ask').onclick=e=>busy(e.currentTarget,async()=>{
  if(!await confirmBox('使用店主已连接的模型分析五个岗位汇总。不会发出顾客原话或面卡资料。','开始分析')||ctx.signal.aborted||!d.el.open)return
  const out=d.el.querySelector('.sh-answer')
  out.textContent='正在核对本店情况…'
  try{
   const v=await api('/api/members/consult',{span:report.span,stamp:report.crew.stamp})
   out.textContent=v.assisted?'店长建议 · '+v.tip:'模型未返回有效建议，请按上方的本店数据处理。'
  }catch(e){out.textContent=e.message}
 })
}

export async function swapOffer(o,perform){
 const alt=o.swap
 if(!o.wait||!alt)return
 const d=modal('和顾客商量','<div class="stack"><div class="sh-brief"><b>'+esc(o.code.split('-').at(-1))+' · '+esc(o.items[0].name)+'</b>'+
  '<p>不好意思，您点的'+esc(o.items[0].name)+'还在等补料。您愿意等一会儿，还是换成现在能做的'+esc(alt.name)+'？换了少收 '+cost(o.total-alt.price)+'。</p></div>'+
  '<div class="between"><b>换菜后应收</b><strong>'+cost(alt.price)+'</strong></div>'+
  '<label class="switchline"><input type="checkbox">顾客同意换菜，已核对口味和差价</label>'+
  '<div class="between">'+act('keep','继续等料','ghost')+'<button class="btn" disabled data-change>确认换菜</button></div></div>')
 const ok=d.el.querySelector('[data-change]'),ack=d.el.querySelector('input')
 d.el.querySelector('[data-shift="keep"]').onclick=d.close
 ack.onchange=()=>{ok.disabled=!ack.checked}
 ok.onclick=()=>busy(ok,async()=>{
  if(!ack.checked)return
  const {menu}=await api('/api/menu'),dish=menu.find(x=>x.id===alt.id)
  if(!dish||dish.soldout||dish.wait||dish.price!==alt.price||dish.name!==alt.name)throw Error('供应已变，请刷新后再确认')
  const result=await perform(o,'edit',{seat:o.seat,kind:o.kind,note:o.note,total:alt.price,reason:'顾客同意换菜，已核对差价',agreed:true,swap:true,
    items:[{id:dish.id,price:alt.price,version:dish.version,opts:[],qty:1}]})
  if(result){d.close();toast('已换菜，后厨已更新')}
 })
}
