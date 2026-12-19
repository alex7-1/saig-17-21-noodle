import {api,esc,money,toast,icon,modal,confirmBox,makeKey} from './shared.js';
import {canRecord,decodeClip,openRecorder} from './ledger-audio.js';
import {button,top,dateBar,dayShift,book,daily,weekly,prepare,stockPage,ledgerDetail,entryForm,duplicateNote,amountText,qtyText} from './ledger-views.js';

const read=(day,compare)=>api('/api/ledger?'+new URLSearchParams({...(day?{day}:{}),...(compare?{basis:'weather'}:{})}));
const send=(op,data)=>api('/api/ledger/'+op,data,'POST');
const key=makeKey;
const primaryButton=t=>`<button class="btn" type="submit">${t}</button>`;
const endButtons=t=>`<p role="alert" class="lg-error"></p><div class="lg-modal-actions">${button('close','取消')}${primaryButton(t)}</div>`;
const unitOptions=['克','毫升','个','份','瓶','盒','包','袋','箱','件','杯','把'];
function formNumber(form,k) {
  return Number(form.querySelector('[name="'+k+'"]').value);
}
const readMoney=(form)=>Math.round(formNumber(form,'price')*100);

export async function mount(el,ctx){
  const life=new AbortController();
  const state={tab:(ctx.from?.stock||ctx.from?.inventory)?'stock':'book',auto:true,busy:false,recording:null,recipes:false,status:'',last:'',weatherError:'',fetching:false};
  let d,dialog,disposed=false,serial=0;
  const active=()=>!disposed&&!ctx.signal?.aborted;
  const ui=(selector)=>el.querySelector(selector);
  function closeDialog(){
    const current=dialog;
    dialog=null;
    current?.close();
  }
  function popup(title,html){
    closeDialog();
    const next=modal(title,html);
    dialog=next;
    next.el.addEventListener('close',()=>{if(dialog===next)dialog=null;},{once:true});
    next.el.querySelectorAll('[data-lg="close"]').forEach(b=>b.addEventListener('click',closeDialog));
    return next.el;
  }
  function liveNeeds(){
    const p=d.supply;
    if(!p?.count||!['stock','prep','book'].includes(state.tab))return '';
    const missing=p.missing.map(s=>`<div class="between sh-gap"><div>
     <strong>${s.requested?'后厨已报 · ':''}${esc(s.name)} 还缺 ${amountText(s.short,s.unit)}</strong>
     <p>现存 ${amountText(s.balance,s.unit)} · 排队需 ${amountText(s.required,s.unit)} · ${s.waiting} 单受影响</p>
    </div><div class="row">${button('replenish','店内补料','package-plus','sm','data-id="'+s.id+'"')}${button('order-supply','去进货','shopping-bag','ghost sm','data-id="'+s.id+'"')}</div></div>`).join('');
    const unknown=p.unknown.map((x,i)=>`<div class="between sh-gap"><span>${esc(x.name)}${x.option?' · '+esc(x.option):''} 未填用量 · ${x.count} 单</span>${button('complete-recipe','填用量','','ghost sm','data-id="'+i+'"')}</div>`).join('');
    if(!missing&&!unknown&&state.tab==='book')return '';
    return `<section class="sh-standby"><div class="between"><h3>${icon('package-check',19)}备料员 · 待做 ${p.count} 单</h3><a href="#kitchen" class="btn ghost sm">看后厨 ${icon('arrow-right',16)}</a></div>
      ${missing||'<p>已登记的用量够做当前订单。</p>'}${unknown}</section>`;
  }
  function render(){
    if(!active()||!d)return;
    const content={book,daily,week:weekly,prep:prepare,stock:stockPage}[state.tab];
    el.innerHTML=`<div class="lg-root">
      ${top(d,state.tab)}
      ${liveNeeds()}
      ${['book','daily','week'].includes(state.tab)?dateBar(d,state.tab==='week'):''}
      ${content(d,state)}
    </div>`;
  }
  async function refresh(day=d?.day){
    const n=++serial;
    const data=await read(day,!!state.compare);
    if(!active()||n!==serial)return;
    d=data;
    render();
  }
  async function go(tab,day=d.day){
    if(state.recording||state.busy){toast('请先结束录音');return;}
    state.tab=tab;
    state.last='';
    state.weatherError='';
    await refresh(day);
    if(tab==='prep'&&(!d.prep.forecast||d.prep.forecast.source==='met'&&d.prep.forecast.expires<Date.now()))await weather();
  }
  async function weather(kind){
    if(state.fetching)return;
    state.fetching=true;
    state.weatherError='';
    render();
    try{
      const response=await send('weather',kind?{kind}:{});
      if(!active())return;
      state.weatherError=response.error||'';
      if(response.cached)toast('已是最近一次预报');
      await refresh();
    } catch(e){ state.weatherError=e.message; }
    finally { state.fetching=false; if(state.tab==='prep')render(); }
  }
  function manualWeather(){
    const box=popup('明天天气',`<form class="lg-modal">
      <div class="lg-note">${esc(d.prep.city)} · ${d.prep.day}</div>
      <label>天气<select name="kind">${Object.entries(d.weatherWords).map(([k,v])=>`<option value="${k}" ${d.prep.kind===k?'selected':''}>${esc(v)}</option>`).join('')}</select></label>
      ${endButtons('按此估算')}</form>`);
    submit(box,async form=>{const k=form.elements.kind.value;closeDialog();await weather(k);});
  }
  function submit(box,fn){
    const form=box.querySelector('form'),button=form.querySelector('[type="submit"]');
    const error=form.querySelector('.lg-error');
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(button.disabled)return;
      button.disabled=true;
      error.textContent='';
      try { await fn(form,button); }
      catch(ex){error.textContent=ex.message||'暂时未能保存';}
      finally{button.disabled=false;}
    });
  }
  function detail(id){
    const r=d.rows.find(v=>v.id===id);
    if(!r)return;
    const box=popup('流水详情',ledgerDetail(r));
    box.querySelector('[data-lg="edit"]')?.addEventListener('click',()=>draft([r],'',id));
    box.querySelector('[data-lg="void"]')?.addEventListener('click',async()=>{
      closeDialog();
      try{
        if(await confirmBox('撤销这笔流水并还原相应库存吗？')){
          await send('void',{id});state.last='';await refresh();toast('已撤销');
        }
      }catch(e){toast(e.message);}
    });
  }
  async function afterWrite(entries){
    if(!active())return;
    const sum=entries.reduce((s,r)=>s+(r.kind==='sale'?r.cents:-r.cents),0);
    const last=entries.length===1?`已记${entries[0].kind==='sale'?'销售':'进货'} · ${entries[0].item} ${qtyText(entries[0].qty)}${entries[0].unit} · ${money(entries[0].cents)}`
      :`已记 ${entries.length} 笔 · 收支差 ${sum<0?'−':''}${money(Math.abs(sum))}`;
    state.last=last;
    state.status='';
    await refresh(entries[0].day);
    toast(last);
  }
  function draft(entries,text='',revises=null,existing=[]){
    if(!active())return;
    const box=popup(revises?'更正流水':text?'核对流水':'记一笔',entryForm(d,entries,text));
    const form=box.querySelector('form');
    const match=box.querySelector('[data-lg-match]');
    const apply=box.querySelector('button[type="submit"]');
    let requestId=key(),approved=false;
    const fieldsets=[...form.querySelectorAll('fieldset')];
    function duplicates(rows){
      approved=true;
      match.hidden=false;
      match.innerHTML=duplicateNote(rows);
      apply.textContent='确认另记';
      match.scrollIntoView({block:'nearest'});
    }
    const known=existing.length?existing:entries.flatMap(r=>r.duplicates||[]);
    if(known.length)duplicates(known);
    if(revises)apply.textContent='确认更正';
    fieldsets.forEach((field,i)=>{
      const control=name=>field.querySelector('[name="'+name+'"]');
      let freePrice=Boolean(entries[i].cents);
      const calc=(event)=>{
        const kind=control('kind').value,item=control('item').value.trim();
        const dish=kind==='sale'?d.menu.find(m=>m.name===item):null;
        const stock=kind==='buy'?d.stock.find(s=>s.name===item):null;
        if(event.target===control('price'))freePrice=Boolean(control('price').value);
        if(event.target===control('kind')){
          control('item').setAttribute('list',kind==='sale'?'lg-products':'lg-ingredients');
          control('unit').value=kind==='sale'?'份':'';
        }
        if(stock&&event.target===control('item')&&!control('unit').value)control('unit').value=stock.unit;
        if(!freePrice&&dish&&formNumber(field,'qty')>0) {
          control('price').value=(Math.round(dish.price*formNumber(field,'qty'))/100).toFixed(2);
        }
        field.querySelector('[data-lg-hint]').textContent=dish?'菜单单价 '+money(dish.price):stock?'库存单位 '+stock.unit:'';
      };
      field.addEventListener('input',calc);
      field.addEventListener('change',calc);
    });
    form.addEventListener('input',()=>{
      requestId=key();
      approved=false;
      match.hidden=true;
      apply.textContent=revises?'确认更正':'确认入账';
    });
    submit(box,async()=>{
      const rows=fieldsets.map((f,i)=>{
        const val=k=>f.querySelector('[name="'+k+'"]').value;
        return {kind:val('kind'),item:val('item').trim(),day:val('day'),unit:val('unit').trim(),qty:formNumber(f,'qty'),cents:readMoney(f),memo:val('memo').trim(),source:entries[i].source||'manual',skipStock:Boolean(f.querySelector('[name="skipStock"]')?.checked)};
      });
      const res=await send('entries',{entries:rows,key:requestId,allowDuplicate:approved,revises});
      if(res.duplicates)return duplicates(res.duplicates);
      closeDialog();
      await afterWrite(rows);
    });
  }
  function setStatus(msg){
    state.status=msg;
    const span=ui('[data-lg-status]');
    if(span)span.textContent=msg;
  }
  async function parse(body){
    const result=await send('parse',body);
    if(!active())return;
    const entries=result.entries;
    const only=entries.length===1?entries[0]:null;
    const auto=Boolean(body.audio&&state.auto&&only&&!only.flags.length&&!only.duplicates.length&&
      (only.kind==='sale'?only.menuId:d.stock.some(s=>s.name===only.item)));
    if(auto) {
      const entry={kind:only.kind,item:only.item,unit:only.unit,qty:only.qty,day:only.day,cents:only.cents,source:'voice'};
      try{
        const out=await send('entries',{entries:[entry],key:key()});
        if(out.ids){await afterWrite(entries);return;}
        draft(entries,result.text,null,out.duplicates);
        return;
      } catch(err) {toast(err.message);}
    }
    state.status='';
    draft(entries,result.text);
  }
  async function importFile(file){
    if(!file||!active())return;
    state.recording=null;state.busy=true;state.status='正在听录音…';render();
    try{
      const audio=await decodeClip(file);
      if(active())await parse({audio});
    }catch(err){state.status=err.message;toast(err.message);}
    finally{state.busy=false;if(state.status==='正在听录音…')state.status='';render();}
  }
  async function mic(){
    if(!d.voice||state.busy)return;
    if(state.recording){state.recording.stop();return;}
    if(!canRecord()){ui('[data-lg-capture]').click();return;}
    state.busy=true;state.status='请允许使用话筒';render();
    try{
      const r=await openRecorder(importFile,sec=>setStatus('录音中 · '+sec+' 秒'),err=>{
        state.recording=null;state.status=err.message;render();
      });
      if(!active()){r.stop(true);return;}
      state.recording=r;
      state.status='录音中 · 0 秒';
    }catch(e){state.status=e.message;}
    finally{state.busy=false;render();}
  }
  function stockEdit(s){
    const choices=Array.from(new Set([s?.unit,...unitOptions].filter(Boolean)));
    const box=popup(s?'盘点库存':'新增原料',`<form class="lg-modal">
      <div class="lg-fields">
        <label>原料名<input name="name" required maxlength="32" value="${esc(s?.name||'')}" ${s?'readonly':''} placeholder="如 芝麻酱"></label>
        <label>单位<select name="unit" ${s?'disabled':''}>${choices.map(u=>`<option ${s?.unit===u?'selected':''}>${esc(u)}</option>`).join('')}</select></label>
        <label>实际存量<input type="number" name="balance" min="0" step="0.001" required value="${Math.max(0,s?.balance||0)}" inputmode="decimal"></label>
        <label>预警数量<input type="number" name="warning" min="0" step="0.001" required value="${s?.warning||0}" inputmode="decimal"></label>
      </div>
      <div class="lg-note">盘点只校准存量，不改变收支。采购请用“进货”登记。</div>
      ${endButtons('保存')}</form>`);
    submit(box,async f=>{
      await send('stock',{id:s?.id,before:s?.balance,name:f.elements.name.value.trim(),unit:f.elements.unit.value,balance:formNumber(f,'balance'),warning:formNumber(f,'warning')});
      closeDialog();await refresh();toast('已保存');
    });
  }
  async function moves(s){
    const {changes}=await api('/api/ledger/moves?id='+s.id);
    if(!active())return;
    popup('库存记录',`<div class="lg-modal"><div class="lg-note">${esc(s.name)} · 现存 ${amountText(s.balance,s.unit)}</div>
      <dl>${changes.map(c=>`<div><dt>${esc(c.day)} · ${esc(c.reason)}</dt><dd>${c.delta>0?'+':''}${amountText(c.delta,s.unit)}</dd></div>`).join('')||'<span class="lg-small">暂无变动</span>'}</dl>
    </div>`);
  }
  function replenish(s){
    const p=d.supply,need=p.missing.find(x=>x.id===s.id);
    if(!need)return toast('缺口已变，请刷新');
    const item=p.singles.find(g=>g.gap?.id===s.id),portion=item?.gap.amount;
    const box=popup('店内补料',`<form class="lg-modal">
      <div class="sh-brief"><b>${esc(s.name)} · ${need.waiting} 单在等</b>
        <p>现有 ${amountText(s.balance,s.unit)}，排队共需 ${amountText(need.required,s.unit)}。</p>
        ${portion?'<p>补齐后正好用完。再备一份'+esc(item.name)+'需多补 '+amountText(portion,s.unit)+'。</p>':''}</div>
      <label>实际补入量（${esc(s.unit)}）<input name="amount" type="number" step="0.001" min="0.001" max="100000000" inputmode="decimal" value="${need.short}" required></label>
      ${portion?'<div class="row"><button type="button" class="btn ghost sm" data-extra="0">刚好补齐</button><button type="button" class="btn alt sm" data-extra="1">再备一份</button></div>':''}
      <p class="lg-note" data-balance></p>
      <label class="switchline"><input type="checkbox" required name="confirmed">已核对补入量，只加库存，不记支出</label>
      ${endButtons('确认补入')}</form>`);
    const amount=box.querySelector('[name="amount"]');
    const preview=()=>{
      const left=Math.round((Number(amount.value)-need.short)*1000)/1000;
      box.querySelector('[data-balance]').textContent=left<0?'还差 '+amountText(-left,s.unit):'为排队订单留足后，剩 '+amountText(left,s.unit);
      box.querySelector('[name="confirmed"]').checked=false;
    };
    preview();amount.oninput=preview;
    box.querySelectorAll('[data-extra]').forEach(b=>b.onclick=()=>{amount.value=Number((need.short+portion*Number(b.dataset.extra)).toFixed(3));preview();});
    submit(box,async f=>{
      const r=await send('replenish',{id:s.id,stamp:need.stamp,amount:formNumber(f,'amount'),confirmed:f.elements.confirmed.checked});
      closeDialog();await refresh();
      toast(r.freed?'已补料，'+r.freed+' 单不用再等':'已补料，请看剩余缺口',4000);
    });
  }
  function purchase(s,shortfall){
    const n=d.prep.needs.find(n=>n.id===s.id);
    const q=shortfall??(state.tab==='prep'?n?.order||0:0);
    const large=q>=1000&&Number.isInteger(q)&&['克','毫升'].includes(s.unit);
    draft([{kind:'buy',item:s.name,day:d.today,unit:large?s.unit==='克'?'公斤':'升':s.unit,qty:large?q/1000:q}]);
  }
  function recipe(id,option=''){
    const item=d.menu.find(m=>m.id===id);
    if(!item)return;
    const rows=option?d.extra.filter(r=>r.menuId===id&&r.optionName===option):d.recipes.filter(r=>r.menuId===id);
    const box=popup('每份用量',`<form class="lg-modal">
      <div class="lg-note">${esc(item.name)} · 一份</div>
      ${item.options.length?`<label>配方范围<select name="recipeScope"><option value="">菜品本身</option>${item.options.map(o=>`<option value="${esc(o)}" ${o===option?'selected':''}>${esc(o)} · 额外用量</option>`).join('')}</select></label>`:''}
      <div class="lg-ingredients"></div>
      ${button('plus','添加原料','plus','alt')}
      ${endButtons('保存配方')}</form>`);
    const area=box.querySelector('.lg-ingredients');
    let dirty=false;
    area.addEventListener('input',()=>{dirty=true;});
    box.querySelector('[name="recipeScope"]')?.addEventListener('change',async e=>{
      const next=e.target.value;
      if(dirty&&!await confirmBox('当前用量没有保存，仍要切换吗？','切换')){
        e.target.value=option;return;
      }
      if(active())recipe(id,next);
    });
    const add=(row={})=>{
      const used=new Set([...area.querySelectorAll('select')].map(s=>Number(s.value)));
      const fallback=d.stock.find(s=>!used.has(s.id));
      if(!fallback&&!row.stockId){toast('原料均已添加');return;}
      const line=document.createElement('div');
      line.innerHTML=`<select name="stock" aria-label="原料">${d.stock.map(s=>`<option value="${s.id}" ${(row.stockId||fallback?.id)===s.id?'selected':''}>${esc(s.name)}（${esc(s.unit)}）</option>`).join('')}</select>
        <input type="number" min="0.001" step="0.001" name="amount" placeholder="用量" value="${row.amount||''}" inputmode="decimal" aria-label="用量" required>
        <button type="button" aria-label="移除原料">${icon('x',16)}</button>`;
      line.querySelector('button').addEventListener('click',()=>{dirty=true;line.remove();});
      area.append(line);
    };
    rows.forEach(add);
    box.querySelector('[data-lg="plus"]').addEventListener('click',()=>{dirty=true;add();});
    submit(box,async f=>{
      const items=[...area.children].map(row=>({stockId:formNumber(row,'stock'),amount:formNumber(row,'amount')}));
      if(!items.length&&rows.length&&!f.dataset.empty){f.dataset.empty='1';throw new Error('将清空此菜品的配方，确认请再点一次保存');}
      await send('recipe',{menuId:id,items,option});closeDialog();await refresh();toast('配方已保存');
    });
  }
  async function click(e) {
    const btn=e.target.closest('[data-lg]');
    if(!btn||btn.disabled)return;
    const a=btn.dataset.lg;
    const id=Number(btn.dataset.id);
    if((state.recording||state.busy)&&!['mic','cancel'].includes(a)){toast('请先结束录音');return;}
    try{
      if(a==='tab')return await go(btn.dataset.tab);
      if(a==='day')return await go('daily',btn.dataset.day);
      if(a==='daily'||a==='week'||a==='stock'||a==='prep')return await go(a);
      if(a==='supplies'||a==='recipes'){state.recipes=a==='recipes';return await go('stock');}
      if(a==='refresh')return await refresh();
      if(a==='today')return await go(state.tab,d.today);
      if(a==='prev'||a==='next'){
        const day=dayShift(d.day,(a==='prev'?-1:1)*(state.tab==='week'?7:1));
        return await go(state.tab,day>d.today?d.today:day);
      }
      if(a==='audio')return ui('[data-lg-audio]').click();
      if(a==='mic')return await mic();
      if(a==='cancel'){
        state.recording?.stop(true);state.recording=null;state.status='';render();return;
      }
      if(a==='entry')return draft([{day:d.day,kind:'sale',unit:'份'}]);
      if(a==='detail')return detail(id);
      if(a==='manualWeather')return manualWeather();
      if(a==='menu')return ctx.go('menu');
      if(a==='switch-basis'){state.compare=!state.compare;return await refresh();}
      if(a==='weather')return await weather();
      if(a==='recipe')return recipe(id);
      if(a==='complete-recipe'){const item=d.supply.unknown[id];if(item)return recipe(item.id,item.option);}
      if(a==='newStock')return stockEdit();
      const s=d.stock.find(v=>v.id===id);
      if(!s)return;
      if(a==='replenish')return replenish(s);
      if(a==='order-supply')return purchase(s,d.supply.missing.find(v=>v.id===s.id)?.short);
      if(a==='adjust')return stockEdit(s);
      if(a==='moves')return await moves(s);
      if(a==='purchase')return purchase(s);
    }catch(err){toast(err.message);}
  }
  const listen=(name,fn)=>el.addEventListener(name,fn,{signal:life.signal});
  let reloadTimer;
  function changed(){
    clearTimeout(reloadTimer);
    reloadTimer=setTimeout(()=>{
      if(!active())return;
      if(state.recording||state.busy||state.fetching||dialog||ui('[data-lg-say] input')?.value||el.querySelector('input:focus')){
        reloadTimer=setTimeout(changed,2000);
        return;
      }
      refresh().catch(()=>{});
    },350);
  }
  const cleanup=()=>{
    if(disposed)return;
    disposed=true;
    clearTimeout(reloadTimer);life.abort();closeDialog();state.recording?.stop(true);
  };
  ctx.signal?.addEventListener('abort',cleanup,{once:true});
  await refresh(undefined);
  if(!active())return cleanup;
  if(ctx.from?.assistantText)await parse({text:ctx.from.assistantText});
  if(ctx.from?.stock){
    const target=d.stock.find(x=>x.id===ctx.from.stock);
    if(target&&d.supply?.missing.some(n=>n.id===target.id))replenish(target);
    else toast('这项已补齐，请核对最新库存');
  }
  window.addEventListener('change:supply',changed,{signal:life.signal});
  window.addEventListener('connected',changed,{signal:life.signal});
  window.addEventListener('change:ledger',changed,{signal:life.signal});
  window.addEventListener('change:catalog',changed,{signal:life.signal});
  listen('click',click);
  listen('change',e=>{
    const t=e.target;
    if(t.matches('[data-lg-date]')&&t.value&&!state.recording&&!state.busy)go(state.tab,t.value).catch(err=>toast(err.message));
    if(t.matches('[data-lg-audio],[data-lg-capture]')){const f=t.files?.[0];t.value='';if(f)importFile(f);}
    if(t.matches('[data-lg-auto]'))state.auto=t.checked;
  });
  listen('submit',async e=>{
    if(!e.target.matches('[data-lg-say]'))return;
    e.preventDefault();
    if(state.busy||state.recording)return;
    const input=e.target.elements.text;
    if(!input.value.trim())return;
    state.busy=true;
    try{await parse({text:input.value.trim()});input.value='';}
    catch(err){toast(err.message);}
    finally{state.busy=false;}
  });
  return cleanup;
}
