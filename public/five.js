import {opening,shift,advance} from './market-shift.js'

let state=opening()
const find=q=>document.querySelector(q)
const cash=n=>'¥'+n/100
const teams={
 counter:['17','点单员','M5 5h14v16l-3-2-4 2-4-2-3 2z M9 10h6 M9 14h4 M9 3v4 M15 3v4'],
 stock:['18','备料员','m3 8 9-5 9 5-9 5z M3 8v9l9 5 9-5V8 M12 13v9 M8 5l9 5'],
 care:['19','口碑管家','M20 5H4v12h4v4l5-4h7z M8 11h0 M12 11h0 M16 11h0'],
 poster:['20','宣传员','M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M15 8a1 1 0 1 0 .1 0'],
 card:['21','街坊管家','M3 5h18v14H3z M3 9h18 M7 14h3 M16 13v3 M14.5 14.5h3']
}
const icon=key=>'<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+teams[key][2]+'"/></svg>'
const steps=['点菜','备料','核价','口碑','复查','退订','收尾']
function paint(focus=false){
 const {part,dish,watched,choice}=state,{plate,count,p,need,other,original}=shift(state)
 const names=Object.keys(teams),price=cash(p.total),alt=dish===2
 const b=(key,text)=>'<button type="button" data-key="'+key+'">'+text+'</button>'
 const moments=[
  ['counter','十碗老样子，能接吗？','05 桌想要十碗鱼籽炸酱面。按账上余量，最多做十二碗。后厨刚盘完货。',b('short','看后厨盘点')],
  ['stock','酱只够三碗','一碗用 28 克，十碗要 280 克，手头只有 84 克。备料员算出还差 '+need+' 克。',b('swap','客人同意换面')+b('stock','补足酱料')],
  ['counter',alt?'整桌省下 '+cash(original-p.total):'招牌面照旧',alt?'客人同意整桌改吃热干面。十碗合计 '+price+'，菜和价都已重新核对。':'后厨补足鱼籽酱，十碗都够做了。整桌 '+price+'，按原价。',b('leak','看外卖评价')],
  ['care','有人说汤盒漏了','另一单的外卖评价提到漏汤。口碑管家请后厨检查封口，宣传员先放下海报。',b('check','后厨复查完毕')],
  ['poster',alt?'给回头菜留个位置':'海报可以接着做了','后厨已试装并复核封口。宣传员再看配方和复点记录。两张面卡已订阅到店提醒。',b('stop','一位街坊退订')],
  ['card','原来的名单失效了','有一位街坊刚退订。即使店主早已打开预览，也得按最新意愿重算。',b('preview','重新预览')],
  ['card','只剩一张可以提醒','到店提醒只在面卡里看。演练到预览为止，点开下方复盘，看看五位搭档做了什么。',b('recap','看早市复盘')+b('reset','换个选法')]
 ]
 const [lead,title,body,actions]=moments[part]
 const notes={
  counter:part===1?'先问客人。十碗'+other.name+'共 '+cash(other.total)+'，不能擅自换菜。':plate.name+' × '+count+'，整桌 '+price+'。'+(alt?'已征得客人同意。':''),
  stock:part===1?'十碗差 '+need+' 克鱼籽酱。热干面原料够十份。':part===3?'先查汤盒和盖子，装汤后再试一次。':part>3?'试装复核完毕，反馈给口碑管家。':'扣掉待做单，按配方约够 '+p.limit+' 份。',
  care:p.bad?'先核实漏汤原因，交给后厨复查。':part>3?'后厨已复核，回复留给店主确认。':'未发现待处理的差评。',
  poster:p.bad?'等漏汤问题查清，再谈宣传。':!p.enough?'酱料不足，暂停推荐招牌面。':p.promote?'有人跨天复点。可准备一张草稿，等店主决定。':'先观察这道菜的复点情况，暂不主推。',
  card:part>=5?'重新核对订阅，2 张变 '+watched+' 张。退订的街坊不再收到提醒。':p.bad?'先处理顾客反馈，今天先别催人再来。':'有 '+watched+' 张已订阅面卡。提醒要单独预览确认。'
 }
 find('nav').innerHTML=steps.map((s,i)=>'<span class="'+(part>i?'done':part===i?'now':'')+'"'+(part===i?' aria-current="step"':'')+'><i>'+(part>i?'✓':i+1)+'</i>'+s+'</span>').join('')
 const ticket=find('.ticket')
 ticket.innerHTML='<div class="head"><b>05 桌 · 堂食</b><span>模拟小票</span></div><div class="lines"><span>'+plate.name+'</span><span>'+cash(plate.price)+' × '+count+'</span></div><div class="sum"><span>整桌原价</span><strong>'+price+'</strong></div><div class="bowls" role="img" aria-label="十碗中原料够做 '+Math.min(count,p.limit)+' 碗">'+Array.from({length:count},(_,i)=>'<i class="'+(i<p.limit?'filled':'')+'"></i>').join('')+'</div><p>'+(!p.enough?'还差 '+(count-p.limit)+' 碗的酱料':alt?'客人同意换面，原料足够':'十碗面，原料足够')+'</p>'
 const choicePanel=find('.choice')
 choicePanel.innerHTML='<div class="voice">'+icon(lead)+'<b>'+teams[lead][1]+'接手</b><span>第 '+(part+1)+' 幕</span></div><h2 tabindex="-1">'+title+'</h2><p>'+body+'</p><div class="actions">'+actions+'</div>'
 find('ol').innerHTML=[lead,...names.filter(n=>n!==lead)].map((name,i)=>'<li class="'+(i===0?'first':'')+'"><div class="icon">'+icon(name)+'</div><div><h3>'+teams[name][1]+'<small>'+teams[name][0]+' 号</small></h3><p>'+notes[name]+'</p></div></li>').join('')
 find('#finish').hidden=true
 if(focus){
  const room=find('.desk').getBoundingClientRect()
  if(room.top<0||room.bottom>innerHeight)find('.desk').scrollIntoView({block:room.height>innerHeight?'end':'center'})
 }
}
find('main').addEventListener('click',e=>{
 const k=e.target.closest('button')?.dataset.key
 if(k==='recap'&&state.part===6){
  const done=find('#finish')
  done.hidden=false
  done.innerHTML='<div class="voice">早市复盘<span>05 桌</span></div><h2>这桌 '+cash(state.paid)+'，十碗都够做</h2><p>原先差 '+state.missing+' 克酱。'+(state.choice==='swap'?'经客人同意，改吃热干面，整桌省下 ¥100。':'你选择补足酱料，保留了原来的口味。')+'收到差评先查包装。预览时排除了退订者，没有给任何人发消息。</p><div class="score"><div><strong>10 碗</strong>按需备料</div><div><strong>1 张</strong>可预览</div><div><strong>0 条</strong>对外发送</div></div><button data-key="reset" type="button">再开一次</button>'
  done.scrollIntoView({block:'center'})
  return
 }
 const next=advance(state,k)
 if(!k||next===state)return
 state=next;paint(true)
 if(k==='reset')document.querySelector('header').scrollIntoView({block:'start'})
 else if(e.detail===0)find('.choice h2').focus({preventScroll:true})
})
paint()
