import {api,esc,toast,icon,modal,confirmBox} from './shared.js';

import {capture} from './review-capture.js';
const route='/api/reviews';
const tones={all:'全部',bad:'差评',neutral:'中评',good:'好评'};
const stages={all:'全部状态',draft:'待确认',approved:'待发布',tasks:'整改中',pending:'待处理',done:'已处理'};
const states={draft:'待确认',approved:'已确认',skipped:'暂不回复',manual:'人工登记',simulated:'模拟完成',sent:'已发送',unknown:'待核对',rejected:'未受理',sending:'等待回执'};
const labels={open:'后厨处理中',done:'待复查',closed:'复查通过'};
const sourceName={demo:'模拟评价',manual:'外卖导入',gateway:'授权同步'};
const methodName={owner:'手动编辑',model:'智能润色',shop:'店内模型润色',local:'本地起草'};
const attrs=state=>'data-rv="'+state+'"';
const svg=(name,size=17)=>icon(name,size);
const cleanErr=err=>toast(err?.message||'暂时没能完成');
const time=ms=>new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Shanghai'}).format(new Date(ms));
const btn=(id,label,symbol,kind='ghost')=>`<button type="button" class="btn ${kind}" ${attrs(id)}>${symbol?svg(symbol):''}${label}</button>`;
const opt=(obj,selected)=>Object.entries(obj).map(([id,name])=>`<option value="${esc(id)}" ${id===selected?'selected':''}>${esc(name)}</option>`).join('');
const isFinal=state=>['simulated','sent','manual'].includes(state);
function badge(type) {
  return `<span class="rv-tone rv-${type}"><i></i>${tones[type]}</span>`;
}
function download(result){
  const quote=val=>{
    let s=String(val);
    if(/^[\s=+@-]/u.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  const heading=['本店编号','分类','问题','进度','店主确认时间','确认稿'];
  const lines=result.rows.map(r=>[r.id,tones[r.sentiment],r.topic,states[r.status],time(r.approvedAt),r.draft]);
  const body=[heading,...lines].map(row=>row.map(quote).join(',')).join('\r\n');
  const link=document.createElement('a');
  const url=URL.createObjectURL(new Blob(['\ufeff',body],{type:'text/csv;charset=utf-8;'}));
  link.href=url;link.download=(result.demo?'模拟评价':'门店评价')+'-已确认回复.csv';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function copyReply(text){
  const fallback=()=>{
    const box=modal('复制回复',`<div class="rv-pop"><textarea aria-label="已确认的回复" class="rv-copy" readonly rows="6">${esc(text)}</textarea><p>长按文字，选择复制。</p></div>`);
    const input=box.el.querySelector('.rv-copy');input.focus();input.select();
  };
  if(navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(()=>toast('已复制回复')).catch(fallback);
  }
  const tmp=document.createElement('textarea');
  tmp.value=text;tmp.className='rv-clipboard';tmp.readOnly=true;document.body.append(tmp);tmp.select();
  let copied=false;
  try{copied=document.execCommand('copy');}finally{tmp.remove();}
  if(copied)toast('已复制回复');else fallback();
}
function getStats(data){
  const count=data.summary.bad;
  const text=count?'<strong>'+count+'</strong> 条差评待处理':'暂无待处理差评';
  return `<div class="rv-top">
    <button type="button" ${attrs('urgent')} class="rv-attention ${count?'is-alert':''}">
      ${svg(count?'bell-ring':'circle-check',19)}<span>${text}</span>${svg('chevron-right',16)}
    </button>
    <div class="rv-tools">
      ${data.connected?btn('sync','同步评价','refresh-cw'):''}
      ${btn('export','导出确认稿','download')}
      ${btn('import','导入评价','plus')}
      ${btn('mt','获取评价','messages-square','')}
    </div>
  </div>`;
}
function getFilters(data,selection,stage,search) {
  return `<div class="rv-filters">
    <div class="rv-tones" role="group" aria-label="评价分类">${Object.entries(tones).map(([tone,label])=>`<button type="button" aria-pressed="${selection===tone}" class="rv-filter rv-${tone}" data-rv="filter" data-tone="${tone}">${label}<b>${data.counts[tone]}</b></button>`).join('')}</div>
    <div class="rv-find">
      <label>${svg('search',16)}<input type="search" maxlength="60" placeholder="搜关键词" aria-label="搜评价" value="${esc(search)}" autocomplete="off" data-f="search"></label>
      <select aria-label="处理状态" data-f="stage">${opt(stages,stage)}</select>
    </div>
  </div>`;
}
function getRows(data,selected,filtering){
  if(!data.items.length)return `<div class="rv-empty">${svg('messages-square',30)}<strong>${filtering?'暂无匹配评价':'还没有评价'}</strong>${filtering?btn('reset','显示全部'):btn('import','导入评价','plus','')}</div>`;
  return data.items.map(r=>`<button type="button" data-rv="select" data-id="${r.id}" class="rv-line" aria-current="${r.id===selected}">
    <span class="rv-line-head">${badge(r.sentiment)}<b>${esc(r.topic)}</b><time>${time(r.receivedAt)}</time></span>
    <span class="rv-line-text">${esc(r.text)}</span>
    <span class="rv-line-foot"><span>${states[r.status]}</span>${r.task?'<span class="rv-small-task">'+labels[r.task.state]+'</span>':''}
      <span class="rv-next-label">${sourceName[r.channel]}${svg('chevron-right',14)}</span></span>
  </button>`).join('');
}
function getPager(data) {
  if(data.pages<=1)return '';
  return `<div class="rv-pages"><button type="button" data-rv="prevpage" ${data.page===1?'disabled':''}>上一页</button><span>${data.page} / ${data.pages}</span><button type="button" data-rv="nextpage" ${data.page>=data.pages?'disabled':''}>下一页</button></div>`;
}
function buildDraft(r){
  if(r.status==='draft')return `<div class="rv-editor">
    <div class="rv-edit-head"><h3>回复草稿</h3>
      <div class="rv-edit-actions"><button type="button" ${attrs('rewrite')}>${svg('refresh-cw',15)}换一句</button>
      <button type="button" ${attrs('smart')}>${svg('sparkles',15)}智能润色</button></div>
    </div>
    <textarea data-f="draft" aria-label="回复草稿" rows="4" maxlength="220" spellcheck="false">${esc(r.draft)}</textarea>
    <div class="rv-wordline"><span>${svg('shield-check',15)}${methodName[r.method]} · 未发送</span><span data-count>${r.draft.length} / 220</span></div>
    <p data-hint class="rv-error" role="alert" hidden></p>
    <div class="rv-buttons"><button class="rv-link" type="button" data-rv="skip">暂不回复</button>
      ${btn('save','存草稿','save')+btn('approve','店主确认','check','')}</div>
  </div>`;
  const ready=r.status==='approved'||r.status==='rejected';
  const message={
    rejected:'平台明确未受理，请核对后再试。',
    unknown:'没有收到明确回执。请核对状态，避免重复发送。',
    sending:'正在等待服务商回执。',
    simulated:'已完成演练，没有对外发送。',
    manual:'由店主登记，未收到平台回执。',
    sent:'已核对平台回执。',
    skipped:'只留在店内，没有对外发送。'
  };
  const readyTitle=r.channel==='manual'?'待人工发布':r.channel==='demo'?'待模拟发送':'待店主发送';
  const actions=[];
  if(ready||isFinal(r.status))actions.push(btn('copy','复制回复','copy',ready&&r.channel==='manual'?'':'ghost'));
  if(ready||r.status==='skipped')actions.push(btn('reopen',ready?'退回修改':'重新处理','undo-2'));
  if(ready)actions.push(r.channel==='manual'?btn('manual','登记发布','check','alt'):btn('send',r.channel==='demo'?'模拟发送':r.status==='rejected'?'重试发送':'发送回复','send',''));
  if(r.status==='unknown')actions.push(btn('check','核对回执','refresh-cw',''));
  return `<div class="rv-editor">
    <div class="rv-edit-head"><h3>${r.status==='skipped'?'保留草稿':'已确认回复'}</h3><span class="rv-release">${r.approvedAt?time(r.approvedAt):''}</span></div>
    <div class="rv-readonly">${esc(r.draft)}</div>
    <div class="rv-state ${['rejected','unknown'].includes(r.status)?'is-alert':''}">${svg('info',15)}<span>${message[r.status]||readyTitle}${r.receipt?' · 回执标记 '+esc(r.receipt):''}</span></div>
    <div class="rv-buttons">${actions.join('')}</div>
  </div>`;
}

function buildTask(r,actions) {
  const amounts=r.ownerCheck?'<section class="rv-task"><div class="rv-task-body"><span class="rv-task-icon">'+svg('receipt',21)+'</span><div><h3>店主核对</h3><p>请核对订单和收款凭证。账本不会自动扣款或退款。</p></div></div><div class="rv-action-area"><a class="btn" href="#ledger">查看账本</a></div></section>':'';
  if(!r.task&&r.ownerCheck&&r.suggested!=='safe')return amounts;
  if(!r.task && r.sentiment==='good')return '';
  const task=r.task;
  const name=task?labels[task.state]:'后厨整改';
  return amounts+`<section class="rv-task">
    <div class="rv-task-body">
      <span class="rv-task-icon">${svg(task?.state==='closed'?'circle-check':'chef-hat',21)}</span>
      <div><h3>${name}</h3><p>${esc(task?.text || actions[r.suggested])}</p></div>
    </div>
    <div class="rv-action-area">
      ${task ? task.state==='done' ?btn('return','退回','','ghost')+btn('closeTask','通过复查','check','alt'):
      '<small>'+time(task.closed||task.created)+'</small>'+(task.state==='closed'&&task.packable?btn('packing',task.packing?'关打包提醒':'开打包提醒','package','ghost'):'') : btn('task','交给后厨','arrow-up-right','alt')}
    </div>
  </section>`;
}

function buildDetail(r,data){
  if(!r) return `<div class="rv-invite">${svg('message-circle-more',34)}<strong>选择一条评价</strong></div>`;
  return `<article class="rv-sheet">
    <div class="rv-meta">
      <span>${sourceName[r.channel]} · #${r.id} · ${time(r.receivedAt)}</span>
      <button ${attrs('history')} type="button">${svg('history',15)}处理记录</button>
    </div>
    <div class="rv-original">
      <div class="rv-cat">${badge(r.sentiment)} <strong>${esc(r.topic)}</strong>
        ${r.rating?'<small>'+r.rating+' 星</small>':''}
        ${r.masked?'<small>隐私已隐藏</small>':''}
        ${['draft','approved','rejected'].includes(r.status)?'<button type="button" data-rv="category">'+svg('pencil',14)+'改分类</button>':''}
      </div>
      <blockquote>${esc(r.text)}</blockquote>
    </div>
    ${buildDraft(r)}
    ${buildTask(r,data.actions)}
  </article>`;
}

export async function mount(el,ctx) {
  let sentiment='all',filter='all',page=1,q='',selected=0,data=null;
  let seq=0,busy=false,queue=false,searchTimer,refreshTimer,inDetail=false,stale=false;
  const signal=ctx.signal;
  const openCapture=capture(signal);
  const active=()=>!signal?.aborted&&el.isConnected;
  const by=s=>el.querySelector(s);
  const row=()=>data?.items.find(i=>i.id===selected);
  const dirty=()=>!!by('[data-f="draft"]')&&by('[data-f="draft"]').value!==row()?.draft;
  const keep=async()=>!dirty()||await confirmBox('草稿还没保存，确定放弃修改吗？');
  const taskBase=()=>route+'/tasks/'+row().task.id;
  const selectPath=()=>route+'/'+selected;
  const say=text=>{
    if(!active())return;
    const dialog=document.querySelector('dialog[open] .rv-pop')?.closest('dialog');
    if(dialog)dialog.addEventListener('close',()=>{if(active())toast(text);},{once:true});
    else toast(text);
  };
  const logProblem=err=>{
    if(!active())return;
    const hint=by('[data-hint]');
    if(hint){
      hint.hidden=false;
      hint.textContent=err?.message||'暂时没能完成';
    }
    cleanErr(err);
  };
  async function guard(f){
    if(busy)return;
    busy=true;el.setAttribute('aria-busy','true');
    try{await f();}
    catch(err){logProblem(err);}
    finally{
      busy=false;el.removeAttribute('aria-busy');
      if(queue&&active()){queue=false;schedule();}
    }
  }
  function schedule() {
    clearTimeout(refreshTimer);
    refreshTimer=setTimeout(async()=>{
      if(!active())return;
      if(busy){queue=true;return;}
      try{await refresh({background:true});}catch(err){logProblem(err);}
    },140);
  }
  function display(on) {
    inDetail=on&&!!row();
    by('.rv')?.classList.toggle('rv-open',inDetail);
  }
  function detail(focus=false) {
    const pane=by('.rv-detail');
    if(!pane)return;
    const header=`<div class="rv-phone"><button type="button" data-rv="back">${svg('chevron-left',17)}评价列表</button>
      <button type="button" data-rv="next">下一条${svg('chevron-right',17)}</button></div>`;
    pane.innerHTML=header+buildDetail(row(),data);
    stale=false;
    by('.rv-stale').hidden=true;
    if(focus){
      display(true);
      if(matchMedia('(max-width: 850px)').matches || pane.getBoundingClientRect().top<0)
        pane.scrollIntoView({block:'start'});
    }
  }
  function showList(refreshFilters=true,resetScroll=false){
    const rows=by('.rv-rows'),scroll=rows.scrollTop;
    const search=by('[data-f="search"]');
    const restore=document.activeElement===search;
    const pos=search?.selectionStart;
    const content=restore ? search.value : q;
    const f=data.follow;
    by('.rv-topslot').innerHTML=(f?'<div class="sh-line warn sh-spot"><div><b>'+svg('messages-square',17)+' 口碑管家 · '+(f.delay?f.count+' 单在等补料':f.count+' 笔打包单')+'</b>'+
      '<p>'+(f.sample?'演练评价':'相关评价')+' #'+f.id+' · '+esc(f.action)+'</p></div>'+
      btn('follow',f.state==='done'?'去复查':f.state==='open'?'看整改':'看这条','arrow-right','ghost')+'</div>':'')+getStats(data);
    if(refreshFilters)by('.rv-filter-slot').innerHTML=getFilters(data,sentiment,filter,content);
    rows.innerHTML=getRows(data,selected,!!q||filter!=='all'||sentiment!=='all');
    rows.scrollTop=resetScroll?0:scroll;
    by('.rv-pager-slot').innerHTML=getPager(data);
    if(restore&&refreshFilters) {
      const target=by('[data-f="search"]');
      target.focus({preventScroll:true});
      if(Number.isInteger(pos))target.setSelectionRange(pos,pos);
    }
  }
  async function refresh({focus=false,background=false,id=null,resetScroll=false}={}) {
    const n=++seq;
    const query={sentiment,filter,page,q,focus:id};
    const result=await api(route+'/find',query);
    if(n!==seq||!active())return;
    const original=row(),editing=background&&dirty();
    const savedItem=result.items.find(r=>r.id===selected);
    let inconsistent=false;
    if(editing&&original){
      inconsistent=!savedItem || original.version!==savedItem.version;
      if(savedItem)result.items[result.items.indexOf(savedItem)]=original;
      else result.items.unshift(original);
    }
    data=result;page=result.page;
    if(id!==null)selected=id;
    if(!row())selected=data.items[0]?.id||0;
    showList(true,resetScroll);
    if(!editing) {
      if(!background || !original || !row() || original.id!==selected || original.version!==row().version || original.task?.state!==row().task?.state)detail(focus);
    } else if(inconsistent){
      stale=true;
      by('.rv-stale').hidden=false;
    }
    if(!selected)display(false);
  }
  function reset(){
    clearTimeout(searchTimer); sentiment='all';filter='all';q='';page=1;selected=0;
  }
  async function hydrate(result,tracking=false){
    const old=row();
    if(result && old && old.id===result.id){
      data.items[data.items.indexOf(old)]=result;
      showList();detail();
    }
    await refresh({id:result?.id??null});
    if(tracking&&result?.id!==selected)display(false);
  }
  function showDialog(title,html,click,label='确定',kind=''){
    const dialog=modal(title,`<div class="rv-pop">${html}
      <p class="rv-error" role="alert" hidden></p>
      <div class="rv-pop-btns"><button class="btn ghost" type="button" data-pop="cancel">取消</button>
      <button class="btn ${kind}" type="button" data-pop="ok">${label}</button></div></div>`);
    const ok=dialog.el.querySelector('[data-pop="ok"]');
    const hint=dialog.el.querySelector('.rv-error');
    const closing=()=>{if(dialog.el.open && !ok.disabled)dialog.close();};
    signal?.addEventListener('abort',closing,{once:true});
    dialog.el.addEventListener('close',()=>signal?.removeEventListener('abort',closing),{once:true});
    dialog.el.querySelector('[data-pop="cancel"]').onclick=closing;
    ok.onclick=async()=>{
      if(ok.disabled||!active())return;
      ok.disabled=true;hint.hidden=true;
      await guard(async()=>{
        try{
          const acted=await click(dialog.el);
          if(acted!==false)dialog.close();
        }catch(err){
          hint.textContent=err?.message||'请稍后再试';hint.hidden=false;
        }
      });
      ok.disabled=false;
    };
    return dialog;
  }
  async function received(result) {
    const note=(result.bad?'新增 '+result.bad+' 条差评，':'')+'导入 '+result.added+' 条'+(result.duplicates?'，重复 '+result.duplicates+' 条':'')+(result.masked?'，隐藏隐私 '+result.masked+' 条':'');
    if(result.added)reset();
    await refresh({focus:result.added>0,id:result.firstId||null,resetScroll:true});
    say(note+(result.scored?' · 智能分类 '+result.scored+' 条':'')+(result.reviewed!=null&&result.added?' · 智能复核 '+result.reviewed+' 条':''));
  }
  function importFile(){
    const dialog=showDialog('导入评价',`
      <label class="rv-upload">${svg('file-up',20)}<span>选择文件</span><input type="file" accept=".csv,.tsv,.txt,.json,text/csv,text/plain,application/json"></label>
      <small>可上传表格或文本。表格须有「评价内容」列，可选「评分」和「评价编号」。</small>
      <label>粘贴评价<textarea class="rv-import" rows="6" placeholder="每行一条，最多 500 条" aria-label="粘贴评价" maxlength="1200000"></textarea></label>
      ${data.localReview?'<label class="switchline"><input type="checkbox" data-local-review>店主智能复核</label><small>用店主 Claude 复核摘要。隐私行跳过。</small>':''}
      <p class="rv-disclose">${data.demo?'演练店只导入模拟评价，不对外发送。':'原文件不保存，导入前请去掉顾客资料。'}</p>`,
      async container=>{
        const text=container.querySelector('.rv-import').value.trim();
        if(!text)throw new Error('请先选择文件或粘贴评价');
        const localReview=!!container.querySelector('[data-local-review]')?.checked;
        const b=container.querySelector('[data-pop="ok"]');
        b.textContent=localReview?'正在复核…':'正在导入…';
        let result;
        try{result=await api(route+'/import',{text,localReview});}finally{b.textContent='开始导入';}
        await received(result);
      },'开始导入');
    const field=dialog.el.querySelector('[type=file]');
    const hint=dialog.el.querySelector('.rv-error');
    const area=dialog.el.querySelector('.rv-import');
    const ok=dialog.el.querySelector('[data-pop="ok"]');
    field.onchange=async()=>{
      const file=field.files[0];if(!file)return;
      ok.disabled=true;hint.hidden=true;area.value='';
      try{
        if(file.size>2_500_000)throw new Error('文件太大，请分批导入');
        const buffer=await file.arrayBuffer();
        let txt;
        try{txt=new TextDecoder('utf-8',{fatal:true}).decode(buffer);}
        catch{txt=new TextDecoder('gb18030',{fatal:true}).decode(buffer);}
        if(!txt||txt.includes('\0'))throw new Error('请选择可读文本或表格');
        area.value=txt;
        dialog.el.querySelector('.rv-upload span').textContent='已选文件';
      }catch(err){
        hint.hidden=false;hint.textContent=err instanceof TypeError?'无法读取，请另存为文本':err.message;
        field.value='';
      }finally{ok.disabled=false;}
    };
  }
  async function save(snapshot){
    const r=snapshot||row();
    const value=by('[data-f="draft"]')?.value??r.draft;
    if(r.draft===value)return r;
    if(stale)throw new Error('此稿在别处有改动，请先刷新');
    const result=await api(route+'/'+r.id+'/draft',{version:r.version,draft:value});
    await hydrate(result);
    return result;
  }
  function approve(r){
    const channel=r.channel==='manual'?'确认后可复制，需到原平台发布。':r.channel==='demo'?'确认后仅可模拟发送或导出。':'确认后仍需单独点击发送。';
    showDialog('核对回复',`<div class="rv-confirm">${esc(r.draft)}</div><p class="rv-disclose">${channel}</p>`,
      async()=>{
        const confirmed=await api(route+'/'+r.id+'/approve',{version:r.version,draft:r.draft,confirm:true});
        await hydrate(confirmed);
        say('已确认，尚未发送');
      },'确认此稿');
  }
  function execute(r,op) {
    const isDemo=r.channel==='demo',manual=op==='manual',check=op==='check';
    const title=check?'核对发送状态':manual?'登记人工发布':isDemo?'模拟发送':'发送到原平台';
    const copy=check?'仅查询回执，不会再次发送。':manual?'请确认已在原平台手动发布。本店只登记结果。':isDemo?'只在演练店留记录，不向顾客发送。':'此操作会把这条公开回复发到原评价下。';
    const yes=check?'核对回执':manual?'已人工发布':isDemo?'确认模拟':'确认发送';
    showDialog(title,`<div class="rv-confirm">${esc(r.draft)}</div><p class="rv-disclose">${copy}</p>`,
      async()=>{
        const result=await api(route+'/'+r.id+'/'+op,{version:r.version,draft:r.draft,confirm:true});
        await hydrate(result,true);
        say(states[result.status]);
      },yes,!manual&&!check&&!isDemo?'danger':'');
  }
  async function act(button){
    const op=button.dataset.rv;
    if(op==='follow'){
      const id=data.follow?.id;
      if(!id||!await keep())return;
      reset();await refresh({focus:true,id});
      by('.rv-line[aria-current="true"]')?.scrollIntoView({block:'nearest'});
      return;
    }
    const r=row(),version=r?.version;
    const changed=async(action,extra={},track=false)=>{
      const result=await api(selectPath()+'/'+action,{version,...extra});
      await hydrate(result,track);
      return result;
    };
    if(op==='select'||op==='next'){
      if(!await keep())return;
      selected=op==='select'?Number(button.dataset.id):data.items[(data.items.indexOf(r)+1)%data.items.length]?.id;
      showList(false);detail(true);
      if(op==='next')by('.rv-line[aria-current="true"]')?.scrollIntoView({block:'nearest'});
    } else if(op==='back'){
      if(!await keep())return;
      detail();display(false);
      by('.rv-line[aria-current="true"]')?.scrollIntoView({block:'center'});
    } else if(op==='filter'||op==='urgent'||op==='reset'||op==='prevpage'||op==='nextpage'){
      if(!await keep())return;
      if(op==='reset'||op==='urgent')reset();
      if(op==='urgent'){sentiment='bad';filter='pending';}
      if(op==='filter')sentiment=button.dataset.tone;
      page=op==='nextpage'?page+1:op==='prevpage'?page-1:1;
      selected=0;display(false);
      await refresh({resetScroll:true});
    } else if(op==='load'){
      if(await keep())await refresh();
    } else if(op==='export'){
      const result=await api(route+'/export');download(result);say('导出 '+result.rows.length+' 条确认稿');
    } else if(op==='mt'){
      if(await keep())openCapture()
    } else if(op==='import'||op==='sync'){
      if(!await keep())return;
      if(op==='import')importFile();
      else await received(await api(route+'/sync',{}));
    } else if(!r)return;
    else if(op==='history'){
      const result=await api(selectPath());
      modal('处理记录',`<div class="rv-pop"><ol class="rv-history">${result.history.map(h=>`<li><span>${esc(h.title)}</span><small>${time(h.at)}</small></li>`).join('')}</ol></div>`);
    } else if(op==='task'){
      const available=r.ownerCheck?{safe:data.actions.safe}:data.actions;
      showDialog('交给后厨',`<label>整改事项<select data-task>${opt(available,r.suggested)}</select></label><p class="rv-disclose">后厨只收到整改事项。</p>`,
        async container=>{
          if(dirty())await save(r);
          await api(route+'/'+r.id+'/task',{version:row()?.version??version,action:container.querySelector('[data-task]').value});
          await refresh();say('已交给后厨');
        },'派发整改');
    } else if(op==='packing'){
      if(!await confirmBox(r.task.packing?'后续打包单不再显示这条提醒吗？':'让后厨在打包单上看到这条检查提醒吗？'))return;
      await api(taskBase()+'/packing',{enabled:!r.task.packing});
      await refresh();say('打包提醒已更新');
    } else if(op==='return'||op==='closeTask'){
      if(!await confirmBox(op==='return'?'交回后厨重新处理吗？':r.task.packable?'确认整改已落实吗？后续打包单会显示检查提醒。':'确认整改已落实吗？'))return;
      const path=taskBase();
      if(dirty())await save(r);
      await api(path+'/review',{decision:op==='return'?'return':'close'});
      await refresh();say(op==='return'?'已退回整改':'复查通过');
    } else if(op==='category'){
      showDialog('调整分类',`<label>评价分类<select data-new-tone>${opt({bad:'差评',neutral:'中评',good:'好评'},r.sentiment)}</select></label><p class="rv-disclose">修改分类会重新起草，原确认失效。</p>`,
        async container=>{
          const next=container.querySelector('[data-new-tone]').value;
          if(next!==r.sentiment)await changed('category',{sentiment:next},true);
        },'确认修改');
    } else if(op==='save'){
      await save(r);say('草稿已保存');
    } else if(op==='approve'){
      approve(await save(r));
    } else if(op==='rewrite'||op==='smart'){
      if(!await keep())return;
      const previous=button.innerHTML;
      button.textContent='起草中…';
      try{
        const result=await changed('rewrite',{smart:op==='smart'});
        say(result.method==='shop'?'店内模型已润色':result.method==='model'?'已用 Claude 润色':op==='smart'?'未采用模型建议，沿用本店草稿':'已换一稿');
      }finally{if(button.isConnected)button.innerHTML=previous;}
    } else if(op==='skip'){
      if(await confirmBox('暂不回复这条评价吗？可稍后重新处理。')){
        const saved=await save(r);
        await changed('skip',{version:saved.version,confirm:true},true);
      }
    } else if(op==='reopen'){
      if(await confirmBox(r.status==='skipped'?'重新起草回复吗？':'退回后需要再次确认，继续吗？'))await changed('reopen',{},true);
    } else if(op==='copy'){
      const response=await api(selectPath()+'/copy',{version});await copyReply(response.draft);
    } else if(['manual','check','send'].includes(op))execute(r,op);
  }

  el.innerHTML=`<section class="rv" aria-label="外卖评价">
    <div class="rv-topslot"></div>
    <div class="rv-columns">
      <section class="rv-inbox" aria-label="评价列表">
        <div class="rv-filter-slot"></div>
        <div class="rv-rows"></div>
        <div class="rv-pager-slot"></div>
      </section>
      <div class="rv-respond">
        <div class="rv-stale" role="alert" hidden>其他设备已更新此稿。${btn('load','重新加载')}</div>
        <div class="rv-detail"></div>
      </div>
    </div>
  </section>`;
  const handler=event=>{
    const button=event.target.closest('[data-rv]');
    if(button&&el.contains(button)){event.preventDefault();guard(()=>act(button));}
  };
  function input(event){
    const target=event.target;
    if(target.dataset.f==='draft'){
      by('[data-count]').textContent=target.value.length+' / 220';
      by('[data-hint]').hidden=true;
    }
    if(target.dataset.f==='search'&&!event.isComposing) {
      clearTimeout(searchTimer);
      const next=target.value.trim();
      searchTimer=setTimeout(()=>guard(async()=>{
        if(!await keep()){target.value=q;return;}
        page=1;q=next;selected=0;
        await refresh({resetScroll:true});
      }),340);
    }
  }
  function change(event){
    if(event.target.dataset.f==='stage'){
      const target=event.target;
      guard(async()=>{
        if(!await keep()){target.value=filter;return;}
        page=1;selected=0;filter=target.value;
        await refresh({resetScroll:true});
      });
    }
  }
  await refresh({id:ctx.from?.review||null,focus:!!ctx.from?.review});
  if(!active())return;
  const area=by('.rv');
  area.addEventListener('click',handler,{signal});
  area.addEventListener('input',input,{signal});
  area.addEventListener('change',change,{signal});
  window.addEventListener('change:reviews',schedule,{signal});
  window.addEventListener('change:supply',schedule,{signal});
  window.addEventListener('connected',schedule,{signal});
  const cleanup=()=>{
    seq++;clearTimeout(searchTimer);clearTimeout(refreshTimer);
    window.removeEventListener('change:reviews',schedule);
    window.removeEventListener('connected',schedule);
    area.removeEventListener('click',handler);
    area.removeEventListener('input',input);
    area.removeEventListener('change',change);
  };
  signal?.addEventListener('abort',cleanup,{once:true});
  return cleanup;
}
