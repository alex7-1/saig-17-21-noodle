import {esc,modal,icon,cost,toast} from './shared.js'
import {weigh} from './serving.js'

const button=(key,t,active=false)=>'<button type="button" class="btn sm '+(active?'alt':'ghost')+'" data-play="'+key+'" aria-pressed="'+active+'">'+t+'</button>'
const unit=(r,amount)=>esc((amount/1000)+' '+r.unit)
const roles={counter:'点单员',stock:'备料员',care:'口碑管家',poster:'宣传员',card:'街坊管家'}
const images={counter:'utensils',stock:'package-check',care:'messages-square',poster:'palette',card:'ticket'}
function outcome(p,d,board){
 const missing=p.missing.length?'未登记用量，先核对'+p.missing.join('、')+'。':''
 const shortage=p.short.map(r=>r.name+'少 '+r.short/1000+' '+r.unit)
 if(p.menuShort)shortage.unshift(d.soldout?'已停售或售罄':'菜单份数少 '+p.menuShort+' 份')
 const stock=[shortage.length?shortage.join('，')+'。':'',missing,p.watch.length?'做完后要留意'+p.watch.join('、')+'。':''].filter(Boolean).join('')
 let title=!p.open?'门店已休息':d.soldout?'这道菜已停售':p.menuShort||p.short.length?'还不够做':!p.complete?'先核对用量':p.watch.length?'够做，要补料':'这一桌够做'
 const count=p.limit===null?'可做份数待核对':'当前约够 '+p.limit+' 份'
 const tips={
  counter:p.open?d.name+'，'+p.count+' 份原价 '+cost(p.total)+(d.back?'。'+d.back+' 人跨天再点过。':'。'):'暂不接新单，先核对营业状态。',
  stock:stock||count+'，已扣待做单。',
  care:p.bad?board.tasks?'先完成后厨整改，再看是否推广。':board.bad?'还有待处理的差评，先跟进顾客问题。':'汤盒漏了。先检查盒盖和封口，请后厨复核。':'没有待处理的差评或后厨整改。',
  poster:p.promote?'这道菜有人复点，也够做，可以准备海报草稿。':p.bad?'等口碑管家核实，再考虑推广。':!p.open?'休息中，暂不推广。':!p.enough||p.watch.length?'等备料员确认，再考虑推广。':'先观察复点情况，暂不主推。',
  card:!p.open?'休息中，暂停到店提醒。':!p.batch?'暂无符合条件的订阅面卡。':p.bad||!p.enough||p.watch.length?'有 '+p.batch+' 张符合条件。建议先处理问题，再决定是否提醒。':'有 '+p.batch+' 张面卡符合条件。只由店主预览确认。'
 }
 const order=[p.focus,...Object.keys(roles).filter(r=>r!==p.focus)]
 const rows=p.ingredients.map(r=>'<tr><th scope="row">'+esc(r.name)+'</th><td>'+unit(r,r.balance)+'</td><td>'+unit(r,r.need)+'</td><td class="'+(r.short?'is-short':'')+'">'+(r.short?'缺 ':'余 ')+unit(r,Math.abs(r.left))+'</td></tr>').join('')
 const pending=p.ingredients.filter(r=>r.pending).map(r=>r.name+' '+r.pending/1000+' '+r.unit).join('、')
 const stockHint=d.stock>=0?'菜单还可点 '+d.stock+' 份。':''
 const alt=p.other?'<section class="mt-alt"><p>可改选 '+esc(p.other.name)+'，原价 '+cost(p.other.total)+'。先征得客人同意。</p>'+button('other','试算这道')+'</section>':''
 const html='<div class="mt-result '+(!p.enough||!p.open?'warn':'')+'"><div class="between"><strong>'+title+'</strong><b>'+cost(p.total)+'</b></div><p>'+count+' · '+p.count+' 份 · 优惠前</p>'+
  (stock?'<p>'+esc(stock)+'</p>':'')+'<div class="mt-lead">'+icon(images[p.focus],17)+'<b>先找'+roles[p.focus]+'</b></div></div>'+
  alt+'<section class="mt-trial-list"><h3>五人接力</h3>'+order.map(k=>'<div class="mt-job"><b>'+icon(images[k],16)+roles[k]+'</b><p>'+esc(tips[k])+'</p></div>').join('')+'</section>'+
  '<section class="mt-trial-list"><h3>备料明细</h3>'+(rows?'<table><thead><tr><th>原料</th><th>可用</th><th>本桌</th><th>做完后</th></tr></thead><tbody>'+rows+'</tbody></table>':'')+
  '<p class="note">'+esc(stockHint+(pending?'已预留待做单用料，'+pending+'。':'按已登记的配方估算。')+(missing?'只算已登记的用料。':''))+'</p></section>'
 return {html,title,tips}
}
export function tableTrial(first){
 let board=first,count=10,index=0,flags={},dish=board.dishes.find(x=>x.back&&!x.soldout)||board.dishes.find(x=>!x.soldout)||board.dishes[0],p,summary
 if(!dish)return toast('请先上架菜品')
 const modalBox=modal('突然来十位','<div class="mt-try"></div>')
 const el=modalBox.el.querySelector('.mt-try')
 modalBox.el.classList.add('mt-trial-dialog')
 const item=(x,key,active)=>'<option value="'+key+'" '+(active?'selected':'')+'>'+esc(x)+'</option>'
 function draw(){
  el.innerHTML='<div class="between mt-head"><b>'+(board.sample?'模拟早市':'本店试算')+'</b><span>不下单 · 不扣料 · 不发送</span></div>'+
   '<div class="mt-select"><label>菜品<select data-food>'+board.dishes.map(d=>item(d.name+(d.soldout?' · 暂停':''),d.id,d.id===dish.id)).join('')+'</select></label>'+
   '<label>每份加选<select data-extra '+(!dish.opts.length?'disabled':'')+'>'+item('标准份',0,index===0)+dish.opts.map((o,i)=>item(o.name+' '+cost(o.price),i+1,index===i+1)).join('')+'</select></label></div>'+
   '<div class="between mt-count"><b>一人一份</b><div class="mt-step"><button type="button" aria-label="减一份" data-play="minus">−</button><input type="number" min="1" max="99" inputmode="numeric" aria-label="份数" data-count value="'+count+'"><button type="button" aria-label="加一份" data-play="plus">＋</button></div></div>'+
   (board.sample?'<div class="mt-flags" aria-label="试试突发情况">'+button('short',flags.short?'补足鱼籽酱':'酱剩三份',!!flags.short)+button('leak',flags.leak?'已查包装':'汤盒漏了',!!flags.leak)+button('stop',flags.stop?'恢复样本':'街坊退订',!!flags.stop)+'</div>':'')+
   '<div data-results aria-live="polite"></div><div class="mt-footer">'+button('reset','重新试算')+(board.sample?'':button('list','备料清单'))+'</div><div data-list></div>'
  calculate()
 }
 function calculate(){
  const raw=el.querySelector('[data-count]'),v=raw.valueAsNumber,wrap=el.querySelector('[data-results]')
  p=null;el.querySelector('[data-list]').replaceChildren()
  if(!Number.isInteger(v)||v<1||v>99){
   raw.setAttribute('aria-invalid','true')
   wrap.innerHTML='<p class="mt-error">请填 1 至 99 的整数</p>';return
  }
  raw.removeAttribute('aria-invalid');count=v
  p=weigh(board,dish,count,dish.opts[index-1],flags)
  summary=outcome(p,dish,board);wrap.innerHTML=summary.html
  el.querySelector('[data-play="minus"]').disabled=count<=1
  el.querySelector('[data-play="plus"]').disabled=count>=99
 }
 function fromTop(){draw();modalBox.el.querySelector('.modal-body').scrollTop=0;modalBox.el.scrollTop=0}
 el.addEventListener('change',e=>{
  if(e.target.matches('[data-food]')){dish=board.dishes.find(d=>d.id===+e.target.value);index=0;draw()}
  else if(e.target.matches('[data-extra]')){index=+e.target.value;calculate()}
 })
 el.addEventListener('input',e=>{if(e.target.matches('[data-count]'))calculate()})
 el.addEventListener('click',e=>{
  const b=e.target.closest('[data-play]')
  if(!b)return
  const key=b.dataset.play
  if(key==='minus'||key==='plus'){
   el.querySelector('[data-count]').value=Math.max(1,Math.min(99,count+(key==='plus'?1:-1)))
   calculate()
  }else if(key==='reset'){
   flags={};index=0;count=10
   dish=board.dishes.find(x=>x.back&&!x.soldout)||board.dishes.find(x=>!x.soldout)||board.dishes[0];fromTop()
  }else if(key==='other'&&p?.other){
   dish=board.dishes.find(v=>v.id===p.other.id);index=0;fromTop()
  }else if(key==='list'&&p&&!board.sample){
   const lines=['备料试算 · '+dish.name+(index?' · '+dish.opts[index-1].name:'')+' × '+count,summary.title,
    ...p.ingredients.map(r=>r.name+' 需 '+r.need/1000+r.unit+(r.short?'，缺 '+r.short/1000+r.unit:'')),
    ...p.missing.map(m=>'未登记用量 · '+m),p.menuShort?'菜单份数不足，先核对能否接单。':'','只供核对，未下单。'].filter(Boolean).join('\n')
   const box=el.querySelector('[data-list]')
   box.innerHTML='<textarea rows="6" readonly aria-label="备料清单"></textarea><button type="button" class="btn sm" data-copy>复制清单</button>'
   const field=box.querySelector('textarea');field.value=lines
   box.querySelector('[data-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(lines);toast('清单已复制')}catch{field.focus();field.select();toast('请长按复制')}}
   field.scrollIntoView({block:'nearest'})
  }else if(board.sample&&['short','leak','stop'].includes(key)){
   flags[key]=!flags[key]
   if(key==='short'&&flags.short&&dish.id!==1){dish=board.dishes.find(x=>x.id===1);index=0}
   draw();el.querySelector('[data-play="'+key+'"]').focus({preventScroll:true})
  }
 })
 draw()
 return {...modalBox,refresh(next){
  if(!modalBox.el.open||board.sample)return
  if(next.sample||JSON.stringify(next)!==JSON.stringify(board)){
   modalBox.close();toast('店况有变化，请重新试算')
  }
 }}
}
