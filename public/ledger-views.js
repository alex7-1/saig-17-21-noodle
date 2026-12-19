import {esc,money,icon} from './shared.js';
import {actionMark} from './action-marks.js';
import {canRecord} from './ledger-audio.js';

const tags={order:'订单',voice:'语音',text:'文字',manual:'手记',demo:'模拟'};
const week=['一','二','三','四','五','六','日'];
export const dayShift=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const clock=t=>new Date(t).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hour12:false});
const short=d=>d?.slice(5).replace('-','/');
const cnDay=d=>Number(d.slice(5,7))+'月'+Number(d.slice(8))+'日';
export const qtyText=n=>Number(Number(n).toFixed(3)).toLocaleString('zh-CN',{maximumFractionDigits:3});
export const amountText=(n,u)=>{
  const amount=Math.abs(n)>=1000&&['克','毫升'].includes(u)&&Math.round(n)===n;
  return qtyText(amount?n/1000:n)+esc(amount?u==='克'?'公斤':'升':u);
};
const cash=n=>n<0?'−'+money(-n):money(n);
export const needWarning=s=>s.balance<0?'待盘点':s.balance<=s.warning?'存量低':'';
export function button(action,text,ico='',variant='ghost',attrs=''){
  return `<button type="button" class="btn ${variant}" data-lg="${action}" ${attrs}>${actionMark(action)||(ico?icon(ico,17):'')}${text}</button>`;
}
const help=(s,action='')=>`<div class="lg-no">${s}${action}</div>`;
export function top(d,tab){
  return `<div class="lg-top">
    <div class="lg-tabs" aria-label="账本栏目">${[['book','记账'],['daily','日报'],['week','周报'],['prep','备料'],['stock','库存']].map(([key,name])=>`<button type="button" data-lg="tab" data-tab="${key}" aria-pressed="${key===tab}">${name}</button>`).join('')}</div>
    <div class="lg-only">${icon('lock-keyhole',14)} 仅店主可见${d.demo?'<span>模拟流水</span>':''}</div>
  </div>`;
}
export function dateBar(d,isWeek=false){
  const title=isWeek?short(d.first)+' – '+short(d.last):cnDay(d.day);
  return `<div class="lg-datebar">
    <div class="lg-date">
      <button type="button" data-lg="prev" aria-label="${isWeek?'上一周':'前一天'}">${icon('chevron-left',17)}</button>
      <label><span>${title}</span>${icon('calendar-days',15)}<input type="date" value="${d.day}" max="${d.today}" min="2000-01-01" aria-label="选择日期" data-lg-date></label>
      <button type="button" data-lg="next" aria-label="${isWeek?'下一周':'后一天'}" ${(isWeek?d.last:d.day)>=d.today?'disabled':''}>${icon('chevron-right',17)}</button>
    </div>
    <div class="lg-tiny">${d.day!==d.today?button('today',isWeek?'本周':'今天','','alt'):''}${button('refresh','刷新','refresh-cw')}</div>
  </div>`;
}
export function previewRows(d,rows,{limit=0,full=false}={}){
  if (!rows.length) return help('这天还没有流水',d.demo&&d.day===d.today?button('prev','看昨日','','alt'):'');
  const items=limit?rows.slice(0,limit):rows;
  return `<div class="lg-list">${items.map(r=>`
    <button type="button" class="lg-entry ${r.voided?'lg-void':''}" data-lg="detail" data-id="${r.id}">
      <span class="lg-kind lg-k-${r.kind}">${icon(r.kind==='sale'?'arrow-down-left':r.kind==='refund'?'undo-2':'arrow-up-right',17)}</span>
      <span class="lg-entry-left">
        <strong>${esc(r.item)}</strong>
        <small>${clock(r.created)} · ${r.voided?'已撤销':tags[r.source]||'手记'}${r.code?' '+esc(r.code):''}${r.original?' · 已更正':''}</small>
      </span>
      <span class="lg-entry-right"><b>${r.kind==='sale'?'+':'−'}${money(r.cents)}</b><small>${qtyText(r.qty)}${esc(r.unit)} · ${r.kind==='sale'?'销售':r.kind==='refund'?'退款':'进货'}</small></span>
      ${icon('chevron-right',15)}
    </button>`).join('')}</div>
    ${limit&&rows.length>limit?button('daily','全部流水','arrow-right','alt lg-all'):''}`;
}
export function book(d,state){
  const {recording,auto,status,last}=state;
  const wave=[8,15,10,25,12,32,14,38,20,10,25,12,20,9,5];
  return `<div class="lg-board">
    <div class="lg-dark">
      <div class="lg-between"><small>${d.day===d.today?'今日':cnDay(d.day)}实收</small><button data-lg="daily" type="button">看日报 ${icon('arrow-up-right',15)}</button></div>
      <strong class="lg-grand">${cash(d.daily.income)}</strong>
      <div class="lg-pair"><span>进货支出<b>${money(d.daily.expense)}</b></span><span>收支差<b>${cash(d.daily.net)}</b></span></div>
      <div class="lg-tape">${button('week','查看周报','chart-no-axes-combined','ghost')}${button('prep','明日备料','wheat','ghost')}</div>
    </div>
    <section class="panel lg-input">
      <div class="lg-between"><h3>语音记账</h3><label class="lg-auto"><input type="checkbox" data-lg-auto ${auto?'checked':''}>自动入账</label></div>
      <div class="lg-mic-row">
        <button type="button" data-lg="mic" class="lg-mic ${recording?'lg-recording':''}" ${!d.voice||state.busy?'disabled':''}>
          ${icon(recording?'square':'mic',22)}
          <span>${recording?'说完了':'说一笔'}</span>
          <span class="lg-wave" aria-hidden="true">${wave.map(v=>`<i style="height:${v}px"></i>`).join('')}</span>
        </button>
        ${recording?button('cancel','取消','','ghost'):button('audio','导入录音','file-audio','ghost',!d.voice||state.busy?'disabled':'')}
      </div>
      <input type="file" accept="audio/*,.m4a,.wav,.mp3,.aac,.ogg,.webm" hidden data-lg-audio>
      <input type="file" accept="audio/*" capture="user" hidden data-lg-capture>
      <div class="lg-speech" role="status" data-lg-status>${esc(status||(!d.voice?'语音未接通，请用文字记账':!canRecord()?'当前浏览器可从录音机选文件记账':'比如“进了三公斤面条，花了十八元”'))}</div>
      <form class="lg-input-line" data-lg-say>
        <input aria-label="文字记账" name="text" maxlength="400" placeholder="输入一句话" required autocomplete="off">
        <button type="submit" class="btn" ${state.busy||recording?'disabled':''}>识别</button>
      </form>
      <div class="lg-foot">${button('entry','手动记账','plus','ghost')}${button('stock','查库存','package','ghost')}</div>
    </section>
  </div>
  ${last?`<div class="lg-success">${icon('check-check',18)}<span>${esc(last)}</span></div>`:''}
  <section class="panel lg-slab"><div class="lg-between"><h3>最近流水</h3><span class="lg-small">${d.daily.count} 笔</span></div>${previewRows(d,d.rows,{limit:6})}</section>`;
}
export function figures(r){
  return `<div class="lg-metrics">${[['实收',r.income],['进货支出',r.expense],['收支差',r.net]].map(([label,amt],i)=>`<section class="lg-metric ${i===0?'lg-primary':''}"><small>${label}</small><b>${cash(amt)}</b></section>`).join('')}</div>
    <div class="lg-basis"><span>销售 ${money(r.sales)}</span><span>退款 ${money(r.refunds)}</span><span>有效流水 ${r.count} 笔</span><span>收支差未扣房租及人工</span></div>`;
}
function salesChart(sales){
  return `<section class="panel lg-slab"><h3>菜品销量</h3>${sales.length?`<div class="lg-ranking">${sales.map(s=>`<div><span>${esc(s.name)}</span><progress aria-label="${esc(s.name)}" max="${sales[0].qty}" value="${s.qty}"></progress><b>${qtyText(s.qty)}</b></div>`).join('')}</div>`:help('暂无销售记录')}</section>`;
}
export function daily(d){
  return `${figures(d.daily)}
    <div class="lg-split">
      <section class="panel lg-slab"><div class="lg-between"><h3>当天流水</h3>${button('entry','补一笔','plus','alt')}</div>
        ${previewRows(d,d.rows,{full:true})}
      </section>
      ${salesChart(d.sales)}
    </div>`;
}
export function weekly(d){
  const peak=Math.max(1,...d.days.flatMap(v=>[Math.abs(v.income),v.expense]));
  return `${figures(d.weekly)}
    <div class="lg-split">
      <section class="panel lg-slab"><div class="lg-between"><h3>每日收支</h3><div class="lg-legend"><i></i>实收<i></i>支出</div></div>
        <div class="lg-days">${d.days.map((v,i)=>`<button type="button" data-lg="day" data-day="${v.day}" class="lg-weekday" ${v.day>d.today?'disabled':''}>
          <span>周${week[i]}<small>${short(v.day)}</small></span>
          <div><progress value="${Math.abs(v.income)}" max="${peak}"></progress><progress value="${v.expense}" max="${peak}"></progress></div>
          <span>${v.day>d.today?'—':cash(v.income)}<small>${v.day>d.today?'—':money(v.expense)}</small></span>${icon('chevron-right',14)}
        </button>`).join('')}</div>
      </section>
      ${salesChart(d.weekSales)}
    </div>`;
}
export function ledgerDetail(r){
  const kind=r.kind==='buy'?'进货':r.kind==='refund'?'退款':'销售';
  const details=[['品名',r.item],['类别',kind],['数量',qtyText(r.qty)+r.unit],['金额',money(r.cents)],['入账日',r.day],
    ['来源',tags[r.source]||'手记'],['登记时间',new Date(r.created).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})],
    ...(r.code?[['订单号',r.code]]:[]),...(r.memo?[['备注',r.memo]]:[]),...(r.original?[['原流水','第 '+r.original+' 笔']]:[]),...(r.voided?[['状态','已撤销']]:[])];
  return `<div class="lg-modal">
    <dl>${details.map(x=>`<div><dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd></div>`).join('')}</dl>
    ${r.orderId?' <div class="lg-note">关联订单如需退款，请前往订单页。</div>':r.voided?'':`<div class="lg-modal-actions">${button('void','撤销此笔','','ghost')}${button('edit','更正','pencil','')}</div>`}
    <p role="alert" class="lg-error"></p></div>`;
}
function weatherBlock(d,state) {
  const p=d.prep,f=p.forecast,k=f?.kind;
  const weatherIcon={rain:'cloud-rain',snow:'snowflake',sun:'sun',cloud:'cloud',hot:'thermometer-sun'}[k]||'cloud';
  return `<section class="panel lg-weather"><div class="lg-weather-face">${icon(weatherIcon,30)}
    <div><small>${esc(p.city||'未选城市')} · ${cnDay(p.day)}</small><strong>${f?esc(d.weatherWords[k]):'暂无预报'}${f?.lo!=null&&f?.hi!=null?'　'+f.lo+' 至 '+f.hi+'℃':''}</strong></div>
    </div>
    <div class="lg-weather-action">
      ${button('manualWeather','手动填写','pencil','ghost')}
      ${button('weather',state.fetching?'查询中':'查预报','cloud-sun','alt',state.fetching?'disabled':'')}
    </div>
    <div class="lg-source">
      ${f?.source==='met'?`<span>${new Date(f.stamp).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})} 获取 · 据 <a href="https://api.met.no/weatherapi/locationforecast/2.0/documentation" rel="noreferrer" target="_blank">MET Norway</a> 小时预报汇总 · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></span>`:f?.source==='manual'?'店主手填':'未取到天气时按已有销量估算'}
      ${state.weatherError?`<span class="lg-warning">${esc(state.weatherError)}</span>`:''}
    </div>
  </section>`;
}
export function prepare(d,state){
  const p=d.prep;
  const count=p.needs.filter(s=>s.order>0).length;
  const why=p.basis==='weather'?'按近 28 天同天气日均量向上取整。近期未售菜品不计。':p.basis==='paired'?'近 7 天日均与近 28 天同天气日均各占一半，向上取整。':p.basis==='none'?'还没有天气预报，按近期营业日均量向上取整。':'同类天气样本不足两天。暂按营业日均量的 '+Math.round(p.fallback*100)+'% 估算，这是经验值。';
  const canEstimate=p.recorded>0;
  const recommended=p.demand.reduce((n,r)=>n+r.estimate,0);
  return `${weatherBlock(d,state)}<div class="lg-prep-grid">
    <section class="panel lg-slab">
      <div class="lg-between"><h3>明日采购</h3><span class="lg-small">${canEstimate?count+' 项待补':'等待销量'}</span></div>
      <div class="lg-block-note">${canEstimate?'预计共售 '+recommended+' 份，按每份配方减去现存量。负库存请先盘点。':'最近 7 天还没有菜品销量。记一笔销售即可估算明日用量。'}</div>
      ${canEstimate?`<div class="lg-needs">${p.needs.map(n=>`<details class="lg-need">
        <summary>
          <span class="lg-n-left"><strong>${esc(n.name)} ${n.balance<0?'<i>待盘点</i>':''}</strong><small>需 ${amountText(n.required,n.unit)} · 存 ${amountText(n.balance,n.unit)}</small></span>
          <b class="${n.order?'lg-warning':'lg-ok'}">${n.order?'补 '+amountText(n.order,n.unit):'已够用'}</b>
          ${icon('chevron-down',16)}
        </summary>
        <div class="lg-formula">
          ${n.used.map(u=>`<div><span>${esc(u.name)}　${u.count}份 × ${amountText(u.amount,n.unit)}</span><b>${amountText(u.amount*u.count,n.unit)}</b></div>`).join('')}
          <div><span>${n.balance<0?'请先盘点库存':'采购缺口'}</span>
          ${n.balance<0?button('adjust','盘点','','alt','data-id="'+n.id+'"'):n.order?button('purchase','登记进货','plus','alt','data-id="'+n.id+'"'):'<b>无需新增</b>'}</div>
        </div>
      </details>`).join('')||help('尚未设置每份用量',button('recipes','配方管理','','alt'))}</div>`:''}
    </section>
    <section class="panel lg-slab">
      <div class="lg-between"><h3>备料依据</h3><span class="lg-small">${short(p.recentFrom)} 至 ${short(p.recentTo)}</span></div>
      ${p.matched.length>=2?button('switch-basis',p.basis==='weather'?'综合估算':'按同天气','','alt'):''}
      <div class="lg-block-note">${why} 近 7 天有 ${p.recorded} 天有销售${p.kind?'，同类天气有 '+p.matched.length+' 天':''}。${d.demo?'演练期历史销量和天气均为模拟。':''}</div>
      ${p.matched.length?`<div class="lg-chips">同类天气 ${p.matched.map(t=>`<button type="button" data-lg="day" data-day="${t}">${short(t)}</button>`).join('')}</div>`:''}
      <div class="lg-math">
        <div><span>菜品</span><span>日均</span><span>同天气</span><span>明日</span></div>
        ${[...p.demand,...p.extras].map(r=>`<div><span>${esc(r.name)}${r.soldout?' <i>售罄</i>':''}</span><span>${qtyText(r.daily)}</span><span>${r.similar==null?'—':qtyText(r.similar)}</span><strong>${r.estimate}</strong></div>`).join('')}
      </div>
      <div class="lg-block-note">${p.includeToday?'含今日累计销量':'使用截至昨日的销量'}，已出餐后的退款不扣份数。建议仅供备料参考。</div>
    </section></div>`;
}
export function stockPage(d,state){
  const recipeMode=state.recipes;
  const affected=d.menu.filter(m=>!m.soldout&&d.recipes.some(r=>r.menuId===m.id&&d.stock.some(s=>s.id===r.stockId&&s.balance<r.amount)));
  return `<section class="panel lg-slab">
    <div class="lg-between">
      <div class="lg-subtabs"><button type="button" data-lg="supplies" aria-pressed="${!recipeMode}">原料库存</button><button type="button" data-lg="recipes" aria-pressed="${recipeMode}">每份用量</button></div>
      ${recipeMode?'':button('newStock','加原料','plus','alt')}
    </div>
    ${recipeMode?`<div class="lg-block-note">按每份用量扣减原料。调整配方只影响之后的出餐。</div>
      <div class="lg-stock-list">${d.menu.map(m=>{
        const recipe=d.recipes.filter(r=>r.menuId===m.id).map(r=>{
          const s=d.stock.find(x=>x.id===r.stockId);
          return s?esc(s.name)+' '+amountText(r.amount,s.unit):'';
        });
        return `<button class="lg-stock-row" type="button" data-lg="recipe" data-id="${m.id}">
          <span><strong>${esc(m.name)}</strong><small>${recipe.join(' · ')||'尚未设置'}</small>${m.options?.length?`<small>加料　${m.options.map(o=>esc(o)+(d.extra.some(a=>a.menuId===m.id&&a.optionName===o)?'':'（待设）')).join(' · ')}</small>`:''}</span>
          ${icon('pencil',16)}
        </button>`;
      }).join('')||help('请先添加菜单菜品')}</div>`:
      `<div class="lg-block-note">后厨出餐按配方扣料。进货自动补库存，点原料名查变动。</div>
        ${affected.length?`<div class="lg-low lg-between"><span>存量不足一份 · ${affected.slice(0,4).map(m=>esc(m.name)).join('、')}${affected.length>4?'等':''}</span>${button('menu','去停售','utensils','ghost')}</div>`:''}
        <div class="lg-stock-list">${d.stock.map(s=>`<div class="lg-stock-row">
        <button type="button" data-lg="moves" data-id="${s.id}">
          <strong>${esc(s.name)} ${needWarning(s)?'<i>'+needWarning(s)+'</i>':''}</strong>
          <small>存量 ${amountText(s.balance,s.unit)} · 预警 ${amountText(s.warning,s.unit)}</small>
        </button>
        <div class="lg-tiny">
          ${button('adjust','盘点','','ghost','data-id="'+s.id+'"')}
          ${button('purchase','进货','','alt','data-id="'+s.id+'"')}
        </div>
      </div>`).join('')||help('没有原料')}</div>`}
  </section>`;
}
export function entryForm(d,entries,text){
  return `<form class="lg-modal" data-lg-form>
    ${text?`<div class="lg-transcript">${icon('quote',16)}<span>${esc(text)}</span></div>`:''}
    <datalist id="lg-products">${d.menu.map(x=>`<option value="${esc(x.name)}"></option>`).join('')}</datalist>
    <datalist id="lg-ingredients">${d.stock.map(x=>`<option value="${esc(x.name)}"></option>`).join('')}</datalist>
    <datalist id="lg-units">${['碗','份','杯','个','公斤','斤','克','升','毫升','瓶','箱','袋','盒'].map(u=>'<option value="'+u+'"></option>').join('')}</datalist>
    ${entries.map((r,i)=>{
      const stock=d.stock.find(s=>s.name===r.item);
      return `<fieldset data-lg-row="${i}">
        ${entries.length>1?`<legend>第 ${i+1} 笔</legend>`:''}
        <div class="lg-fields">
          <label>类型<select name="kind"><option value="sale" ${r.kind==='sale'?'selected':''}>销售收入</option><option value="buy" ${r.kind==='buy'?'selected':''}>进货支出</option></select></label>
          <label>入账日期<input class="lg-d" name="day" type="date" required value="${esc(r.day||d.day)}" max="${d.today}"></label>
          <label class="lg-span">品名<input name="item" required maxlength="50" list="${r.kind==='sale'?'lg-products':'lg-ingredients'}" placeholder="输入或选择品名" value="${esc(r.item||'')}" autocomplete="off"></label>
          <label>数量<input type="number" required name="qty" min="0.001" step=".001" inputmode="decimal" placeholder="0" value="${r.qty||''}"></label>
          <label>单位<input required name="unit" maxlength="8" list="lg-units" placeholder="如 碗、斤" value="${esc(r.unit||'')}" autocomplete="off"></label>
          <label class="lg-span">总金额（元）<input type="number" required name="price" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" value="${r.cents?(r.cents/100).toFixed(2):''}"></label>
          <label class="lg-span">备注<input name="memo" maxlength="100" value="${esc(r.memo||'')}" placeholder="选填" autocomplete="off"></label>
        </div>
        <div class="lg-mini-note" data-lg-hint>${esc([r.method,...r.flags||[]].filter(Boolean).join(' · '))}</div>
        ${r.source==='demo'?'<div class="lg-mini-note">更正模拟流水不调整现存量</div>':`<label class="lg-checkbox"><input type="checkbox" name="skipStock" ${r.skipStock?'checked':''}> 仅记账，不调库存</label>`}
      </fieldset>`;
    }).join('')}
    <div data-lg-match hidden class="lg-duplicate"></div><p role="alert" class="lg-error"></p>
    <div class="lg-modal-actions"><button type="button" data-lg="close" class="btn ghost">取消</button><button type="submit" class="btn">确认入账</button></div>
  </form>`;
}
export function duplicateNote(matches){
  return `<b>发现相似流水</b><div>${matches.map(r=>`<div>${esc(r.code?'订单 '+r.code:tags[r.source]||'流水')} · ${esc(r.item)}${r.cents==null?'':' · '+money(r.cents)}</div>`).join('')}</div>已记过请取消，另一笔请单独确认。`;
}
