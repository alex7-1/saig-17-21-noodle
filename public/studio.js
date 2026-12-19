import {api,esc,money,toast,icon,modal,confirmBox,url,thumb} from './shared.js'

const endpoint='/api/studio'
const fields={title:'标题',line:'短句',copy:'发布配文'}
const tabs=[['门店海报','panels-top-left',0,2],['门店菜单','book-open',2,3],['小红书图文','images',3,9]]
const formats={print:'印刷文件',bleed:'加出血版',png:'高清图片',svg:'可编辑稿',bundle:'整套下载'}
const names=['招牌海报','风味海报','门店菜单','封面','看细节','吃法','配小菜','配饮品','点单清单']
const pad=n=>String(n).padStart(2,'0')
const date=s=>new Date(s).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
const openDialog=(title,html)=>modal(title,'<div class="st-dialog">'+html+'</div>')
const x=(s,size=17)=>icon(s,size)
function button(action,label,ico='',style='ghost',attrs=''){
  return '<button type="button" class="btn '+style+'" data-st-act="'+action+'" '+attrs+'>'+(ico?x(ico):'')+esc(label)+'</button>'
}
function stageOf(v){
  if(!v)return '未存稿'
  if(v.retired)return '已停用'
  if(v.replace)return '待撤换'
  if(v.stale)return '需换版'
  if(v.printed)return '已印刷'
  if(v.approved)return '已确认'
  return '待确认'
}
function badge(v){
  return '<span class="st-mark '+(v?.stale?'st-warn':v?.approved?'st-ok':'')+'">'+esc(stageOf(v))+'</span>'
}
async function binary(path,body,signal){
  const init=body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}
  const res=await fetch(url(endpoint+path),{...init,credentials:'same-origin',cache:'no-store',signal})
  if(!res.ok){
    let message='暂时无法生成，请重试'
    try{message=(await res.json()).error||message}catch{}
    throw Error(message)
  }
  return res
}
function filename(res,fallback){
  const header=res.headers.get('content-disposition')||''
  const encoded=header.match(/filename\*=UTF-8''([^;]+)/i)?.[1]
  if(encoded)try{return decodeURIComponent(encoded)}catch{}
  return fallback
}
export async function mount(el,ctx){
  const abort=ctx.signal,owner=ctx.user.role==='owner'
  const main=document.createElement('section')
  main.className='studio-page'
  el.replaceChildren(main)
  const $=s=>main.querySelector(s)
  const showError=err=>{if(!abort?.aborted&&err?.name!=='AbortError')toast(err?.message||'请重试')}
  const run=fn=>async(...args)=>{try{await fn(...args)}catch(e){showError(e)}}
  const statePath=hero=>endpoint+'/state'+(hero?'?hero='+hero:'')
  let handoff
  try{
    handoff=JSON.parse(sessionStorage.getItem('mc-handoff')||'null')
    sessionStorage.removeItem('mc-handoff')
    if(!owner||!Number.isInteger(handoff?.hero)||Date.now()-handoff.at>45000)handoff=null
  }catch{handoff=null}
  let data=await api(statePath(handoff?.hero))
  if(handoff&&data.spec.hero!==handoff.hero){toast('菜单变化，请重新选择主推菜');handoff=null}
  let spec=data.spec,version=null,dirty=false,loading=false
  let index=0,sheet=0,timer=0,request=0,previewUrl='',overlayUrl='',controller,hidden=false
  const urls=new Set()
  const make=b=>{const u=URL.createObjectURL(b);urls.add(u);return u}
  const free=u=>{if(u&&urls.delete(u))URL.revokeObjectURL(u)}
  const activeTab=()=>tabs.findIndex(t=>index>=t[2]&&index<t[3])
  const hero=()=>data.items.find(i=>i.id===spec.hero)
  const payload=()=>({spec,stamp:data.stamp,index,page:sheet})
  const isCurrent=()=>version&&!dirty&&!version.retired&&!version.stale
  const papers=()=>index===2?Math.ceil(data.items.length/8):1
  const firstOpen=data.versions.find(v=>!v.retired&&!v.stale)
  if(handoff){dirty=true;toast('已带入复点菜 · 新草稿')}
  if(!handoff&&firstOpen){
    const row=await api(endpoint+'/edition/'+firstOpen.id)
    if(!row.stale&&!row.retired){version=row;spec=row.spec}
  }
  if(abort?.aborted)return
  const markChanged=()=>{
    dirty=true
    const tag=$('[data-st-note]')
    if(tag)tag.innerHTML='<span class="st-mark">未存稿</span>'
    const notice=$('[data-st-save-status]')
    if(notice)notice.textContent='有修改'
    const printed=$('[data-st-act="printed"]')
    if(printed)printed.hidden=true
  }
  function progress(label=''){
    loading=!!label
    const state=$('[data-st-progress]')
    if(state){state.hidden=!loading;state.textContent=label}
    main.setAttribute('aria-busy',loading?'true':'false')
    const area=$('fieldset.st-work')
    if(area)area.disabled=loading
  }
  async function withProgress(label,fn){
    if(loading)return
    progress(label)
    try{return await fn()}finally{progress()}
  }
  function renderVersion(){
    return (version?'<span class="st-version">第 '+version.id+' 版</span>':'')+badge(dirty?null:version)
  }
  async function preview(){
    clearTimeout(timer)
    controller?.abort()
    if(!spec||abort?.aborted||hidden)return
    const seq=++request
    const img=$('[data-st-image]'),msg=$('[data-st-message]'),frame=$('.st-paper'),meta=$('[data-st-meta]')
    if(!img)return
    controller=new AbortController()
    frame.classList.add('st-working')
    msg.textContent='正在排版…'
    try{
      const res=await binary('/preview',{...payload(),width:970},controller.signal)
      const file=await res.blob()
      if(seq!==request||abort?.aborted||hidden)return
      const prev=previewUrl
      previewUrl=make(file)
      img.src=previewUrl
      img.hidden=false
      frame.classList.remove('st-working','st-broken')
      msg.textContent=''
      free(prev)
      const ai=Number(res.headers.get('x-studio-ai'))
      const dpi=Number(res.headers.get('x-studio-photo-ppi'))
      meta.innerHTML=(ai?'<span>'+x('sparkles',14)+' AI 生成 · '+ai+' 处</span>':'<span>'+x('image',14)+' 自有素材</span>')+
        (dpi?'<span class="'+(dpi<150?'st-low':'')+'">'+(dpi<150?'建议换大图 · ':'原图 ') +dpi+' 像素/英寸</span>':'')
    }catch(err){
      if(seq!==request||controller.signal.aborted||hidden||abort?.aborted||err.name==='AbortError')return
      frame.classList.remove('st-working');frame.classList.add('st-broken')
      img.hidden=true
      msg.textContent=err.message||'暂时无法预览'
      meta.innerHTML=''
    }
  }
  function schedule(){
    request++
    clearTimeout(timer)
    controller?.abort()
    timer=setTimeout(preview,420)
  }
  function input(name,card){
    const label=fields[name],limit=data.limits[name],v=esc(card[name])
    const attr='data-st-edit="'+name+'" maxlength="'+limit+'" aria-label="'+label+'"'
    return '<label class="st-input"><span>'+label+'<small data-st-count="'+name+'">'+[...card[name]].length+' / '+limit+'</small></span>'+
      (name==='title'?'<input type="text" '+attr+' value="'+v+'">':'<textarea '+attr+' rows="'+(name==='copy'?5:2)+'">'+v+'</textarea>')+'</label>'
  }
  function header(){
    return '<div class="st-head"><div class="st-tabs" aria-label="宣传类型">'+tabs.map(([name,ico,idx,end],t)=>
      '<button type="button" data-st-act="card" data-st-index="'+idx+'" aria-pressed="'+(t===activeTab())+'">'+x(ico,18)+'<span>'+name+'</span><small>'+(end-idx)+'</small></button>').join('')+'</div>'+
      '<div class="st-actions">'+button('history','版本','history','ghost')+button('save','存草稿','save','ghost')+
      button('bundle','整套下载','download','',!owner&&!isCurrent()?'disabled':'')+'</div></div>'
  }
  function canvas(){
    const group=tabs[activeTab()]
    const figs=Array.from({length:group[3]-group[2]},(_,j)=>group[2]+j)
    const size=index<2?'A2 竖版 · 420 × 594 毫米':index===2?'A3 竖版 · 297 × 420 毫米':'竖图 · 1440 × 1920 像素'
    const pager=papers()<=1?'':'<div class="st-pager">'+button('prevPage','上一页','','ghost',sheet<=0?'disabled':'')+'<span>'+(sheet+1)+' / '+papers()+'</span>'+button('nextPage','下一页','','ghost',sheet+1>=papers()?'disabled':'')+'</div>'
    return '<div class="st-board"><div class="st-toolbar"><span>'+size+'</span>'+button('zoom','放大','maximize-2','ghost')+'</div>'+
      '<button type="button" data-st-act="zoom" class="st-paper '+(index>2?'st-ratio-social':'')+'" aria-label="放大预览"><img data-st-image alt="'+esc(names[index])+'预览" hidden><span data-st-message aria-live="polite"></span></button>'+
      '<div class="st-meta" data-st-meta></div>'+
      (figs.length===1?pager||'<span class="st-note">'+data.items.length+' 道上架菜品</span>':'<div class="st-subnav">'+figs.map(i=>'<button type="button" aria-pressed="'+(index===i)+'" data-st-act="card" data-st-index="'+i+'">'+(i>=3?'<b>'+pad(i-2)+'</b>':'')+esc(names[i])+'</button>').join('')+'</div>')+
      '</div>'
  }
  function controls(){
    const card=spec.cards[index],selected=hero()
    const img=card.image||selected.image
    const photo=data.images.find(p=>p.url===img)
    const listing=data.items.map(it=>'<option '+(spec.hero===it.id?'selected ':'')+'value="'+it.id+'" '+(it.soldout?'disabled':'')+'>'+esc(it.name)+' · '+(it.wait?'等补料':it.soldout?'已售罄':esc(money(it.price)))+'</option>').join('')
    const controls=index>=3?button('copy','复制配文','copy','ghost'):''
    return '<div class="st-editor"><div class="st-line"><h2>'+esc(names[index])+'</h2><span data-st-note>'+renderVersion()+'</span></div>'+
      '<label class="st-input"><span>主推菜</span><select data-st-hero aria-label="主推菜">'+listing+'</select></label>'+
      '<div class="st-line"><span class="st-current">'+(photo?'<img alt="" src="'+esc(thumb(photo.url))+'">':'')+'<span>'+esc(photo?.name||'门店图形')+(photo?.ai?'<small>AI 生成</small>':'')+'</span></span>'+
      button('image','换图','image','ghost')+'</div>'+
      '<div class="st-inputs">'+input('title',card)+input('line',card)+(index>=3?input('copy',card):'')+'</div>'+
      '<div class="st-line">'+button('rewrite','写一版','sparkles','alt')+controls+'</div>'+
      '<div class="st-design"><div class="st-line"><strong>整套配色</strong><div class="st-palette">'+[['classic','江城红'],['tea','茶青'],['plum','梅子色']].map(([color,label])=>'<button data-st-act="color" data-color="'+color+'" aria-label="'+label+'" title="'+label+'" aria-pressed="'+(spec.color===color)+'" type="button">'+x('check',16)+'</button>').join('')+'</div></div>'+
      (index<3?'<label class="st-check"><input type="checkbox" data-st-qr '+(spec.qr?'checked':'')+' '+(!data.link?'disabled':'')+'>印上点单码</label>':'')+'</div>'+
      '<div class="st-editor-foot">'+button('download','下载单张','download','')+(isCurrent()&&version.approved&&!version.printed?button('printed','标为已印','printer','ghost'):'')+
      (!owner&&!version?.approved?'<small>待店主确认</small>':'')+'</div></div>'
  }
  function promotion(){
    const list=data.paused||[]
    const held=list.find(d=>d.id===spec.hero)||list.find(d=>d.id===ctx.from?.paused)||list[0]
    if(!held)return ''
    const alt=held.alternative
    const other=alt&&spec.hero!==alt.id
    return '<div class="sh-line sh-spot"><div><b>'+x('palette',17)+' 宣传员 · '+esc(held.name)+' 等补料</b><p>'+
      (alt?'先推能做的'+esc(alt.name)+'，每份 '+esc(money(alt.price))+'。':'暂缓主推，先核对其他菜的供应。')+
      (list.length>1?'另有 '+(list.length-1)+' 道菜在等补料。':'')+'</p></div>'+
      (alt?button(other?'switch-dish':'save',other?'改推'+esc(alt.name):'存为草稿',other?'arrow-right':'save','ghost'):'')+'</div>'
  }
  function render(){
    if(hidden||abort?.aborted)return
    if(!spec||!data.items.length){
      main.innerHTML='<div class="panel empty"><h2>还没有上架菜品</h2>'+button('menu','去上架','utensils','')+'</div>'
      return
    }
    const warning=data.replacements.length?'<div class="st-banner"><span>'+x('alert-circle',19)+data.replacements.length+' 套已印旧稿待撤换</span>'+button('history','查看旧稿','','ghost')+'</div>':''
    main.innerHTML='<div class="st-progress" role="status" data-st-progress hidden></div><fieldset class="st-work"><div data-shift-supply>'+promotion()+'</div>'+header()+warning+
      '<div class="st-layout">'+canvas()+controls()+'</div><div class="st-foot"><span data-st-save-status>'+(dirty?'有修改':isCurrent()?'已保存 · '+esc(date(version.created)):'')+'</span><div>'+
      button('reset','重置单张','rotate-ccw','ghost')+button('sync','同步菜单','refresh-cw','ghost')+'</div></div></fieldset>'
    preview()
  }
  async function fresh(heroId){
    const s=await api(statePath(heroId))
    data=s;spec=s.spec;dirty=false;version=null;sheet=0
    render()
  }
  async function save(){
    if(isCurrent())return version
    const next=await api(endpoint+'/save',payload())
    data.versions=[next,...data.versions.filter(x=>x.id!==next.id)]
    version=next;dirty=false
    render()
    return next
  }
  function chooseImg(){
    const photos=data.images
    const dlg=openDialog('选择图片','<div class="st-pick">'+photos.map((p,i)=>'<button type="button" data-st-photo="'+i+'" aria-pressed="'+((spec.cards[index].image||hero().image)===p.url)+'">'+
      '<img loading="lazy" src="'+esc(thumb(p.url))+'" alt="'+esc(p.name)+'">'+(p.ai?'<small>AI 生成</small>':'')+'<span>'+esc(p.name)+'</span></button>').join('')+'</div>'+
      '<div class="st-end">'+button('original','跟随菜品','rotate-ccw')+button('upload','上传图片','upload','')+'</div>')
    dlg.el.addEventListener('click',run(async ev=>{
      const pick=ev.target.closest('[data-st-photo]'),it=ev.target.closest('[data-st-act]')?.dataset.stAct
      if(pick||it==='original'){
        spec.cards[index].image=pick?photos[Number(pick.dataset.stPhoto)].url:''
        markChanged();dlg.close();render()
      }else if(it==='upload'){
        if(dirty)await save()
        dlg.close()
        ctx.go('images')
      }
    }))
  }
  async function loadEdition(id){
    const entry=await api(endpoint+'/edition/'+id)
    if(entry.retired)throw Error('旧稿已停用')
    const newest=await api(statePath(entry.spec.hero))
    if(entry.stale){
      const current=newest.spec
      if(!current)throw Error('没有可用的菜品')
      if(entry.issues.every(s=>s.includes('已改价')||s.includes('点单地址已改'))){
        spec=entry.spec
      }else{
        spec=current
        spec.color=entry.spec.color
        spec.qr=entry.spec.qr
      }
      dirty=true
      version=null
      toast('已按新菜单排版')
    }else{
      version=entry;dirty=false;spec=entry.spec
    }
    data=newest;sheet=0
    render()
  }
  async function history(offset=0){
    const freshState=await api(endpoint+'/state?offset='+offset)
    const {versions,replacements,total}=freshState
    const list=versions.slice()
    if(!offset)for(const r of replacements)if(!list.some(v=>r.id===v.id))list.unshift(r)
    const cards=list.map(v=>'<div class="st-history-item" data-st-v="'+v.id+'"><div class="st-line"><strong>第 '+v.id+' 版 · '+esc(v.hero)+'</strong>'+badge(v)+'</div>'+
      '<div class="st-hint">'+esc(date(v.created))+' · 已下载 '+v.downloads+' 次</div>'+
      (v.stale&&!v.retired?'<p class="st-problem">'+esc(v.issues.slice(0,4).join(' · '))+'</p>':'')+
      (v.retired?'':'<div class="st-end">'+(owner?button('retire',v.printed?'已撤换':'停用'):'')+button('load',v.stale?'重新出稿':'打开','','alt')+'</div>')+'</div>').join('')
    const dlg=openDialog('历史版本','<div class="st-history">'+(cards||'<div class="empty">还未存稿</div>')+'</div>'+
      ((offset>0||offset+25<total)?'<div class="st-end">'+button('previous','上一页','','ghost',offset>0?'':'disabled')+button('more','下一页','','ghost',offset+25<total?'':'disabled')+'</div>':''))
    dlg.el.addEventListener('click',run(async ev=>{
      const btn=ev.target.closest('[data-st-act]')
      if(!btn)return
      const action=btn.dataset.stAct
      if(action==='more'||action==='previous'){dlg.close();return history(offset+(action==='more'?25:-25))}
      const id=Number(btn.closest('[data-st-v]')?.dataset.stV)
      const v=list.find(v=>v.id===id)
      if(!v)return
      if(action==='load'){
        if(dirty&&!await confirmBox('当前改动还没保存，仍要切换吗？'))return
        await loadEdition(id)
        dlg.close()
      }
      if(action==='retire'){
        if(!await confirmBox('确认第 '+id+' 版已撤下并停止下载？'))return
        await api(endpoint+'/retire/'+id,{confirmed:true})
        data=await api(statePath(spec.hero))
        if(id===version?.id){version=null;dirty=true}
        dlg.close();render();toast('旧稿已停用')
      }
    }))
  }
  async function rewrite(){
    const pos=index
    const result=await withProgress('正在写文案…',()=>api(endpoint+'/write',payload()))
    if(!result||abort?.aborted||pos!==index)return
    const source=result.mode==='model'?(owner?'店主套餐 · 高':'个人账号 · 高'):(result.rejected?'未通过核对 · 本店草稿':'未接通 · 本店草稿')
    const dlg=openDialog('换一版文案','<div class="st-copy-result"><span class="st-mark">'+source+'</span>'+
      '<h3>'+esc(result.line)+'</h3>'+(index>=3?'<p>'+esc(result.copy)+'</p>':'')+'</div><div class="st-end">'+button('no','保留原稿')+button('yes','采用文案','check','')+'</div>')
    dlg.el.addEventListener('click',ev=>{
      const action=ev.target.closest('[data-st-act]')?.dataset.stAct
      if(action==='yes'){
        spec.cards[pos].line=result.line
        if(pos>=3)spec.cards[pos].copy=result.copy
        markChanged();render()
      }
      if(action==='yes'||action==='no')dlg.close()
    })
  }
  async function enlarge(){
    if(!previewUrl||$('.st-paper')?.classList.contains('st-broken'))return preview()
    const dlg=openDialog(names[index],'<div class="st-lightbox"><img src="'+esc(previewUrl)+'" alt="放大预览"></div>')
    dlg.el.classList.add('st-wide-dialog')
    const img=dlg.el.querySelector('.st-lightbox img')
    const result=await binary('/preview',{...payload(),width:1500},abort)
    const blob=await result.blob()
    if(img.isConnected&&!abort.aborted){
      free(overlayUrl)
      overlayUrl=make(blob)
      img.src=overlayUrl
    }
  }
  function confirmArt(){
    return new Promise(resolve=>{
      const list=spec.cards.map((c,i)=>'<li><span>'+esc(names[i])+'</span><strong>'+esc(c.title)+'</strong></li>').join('')
      const dlg=openDialog('确认整套稿件','<div class="st-confirm"><h3>'+esc(hero().name)+' · '+esc(money(hero().price))+'</h3><ol>'+list+'</ol>'+
        '<label class="st-check"><input type="checkbox" data-st-rights>我已核对价格和用图授权</label>'+
        '<div class="st-end">'+button('decline','返回')+button('ok','确认出稿','check','','disabled')+'</div></div>')
      let done=false
      dlg.el.addEventListener('close',()=>{if(!done)resolve(false)},{once:true})
      dlg.el.querySelector('[data-st-rights]').onchange=ev=>dlg.el.querySelector('[data-st-act="ok"]').disabled=!ev.target.checked
      dlg.el.addEventListener('click',ev=>{
        const k=ev.target.closest('[data-st-act]')?.dataset.stAct
        if(!['decline','ok'].includes(k))return
        done=true;resolve(k==='ok');dlg.close()
      })
    })
  }
  async function approve(){
    if(isCurrent()&&version.approved)return version.id
    if(!owner){
      await save()
      throw Error('已存稿，请店主确认后下载')
    }
    if(!await confirmArt())return null
    const row=await save()
    version=await api(endpoint+'/approve/'+row.id,{confirmed:true})
    render()
    return version.id
  }
  async function download(format){
    const id=await approve()
    if(!id)return
    await withProgress(format==='bundle'?'正在打包印刷件和图文…':'正在生成文件…',async()=>{
      const res=await binary('/download/'+id+'?format='+format+'&index='+index+'&page='+sheet,null,abort)
      const b=await res.blob()
      if(abort?.aborted)return
      const link=document.createElement('a')
      const u=make(b)
      link.href=u
      link.download=filename(res,'宣传品-'+id+'.'+({print:'pdf',bleed:'pdf',bundle:'zip',png:'png',svg:'svg'})[format])
      link.rel='noopener'
      document.body.append(link);link.click();link.remove()
      setTimeout(()=>free(u),60000)
      toast('文件已生成')
    })
  }
  function formatsDialog(){
    const allowed=index>=3?['png','svg']:['print','bleed','png','svg']
    const desc={print:index===2?'A3 · 竖版':'A2 · 竖版',bleed:'四边各 3 毫米',png:index>2?'1440 × 1920 像素':'整版图片 · 300 像素/英寸',svg:'文字可改，图片已嵌入'}
    const dlg=openDialog('下载单张','<div class="st-file-options">'+allowed.map(f=>'<button type="button" data-st-fmt="'+f+'">'+x(f==='svg'?'pen-tool':f==='png'?'image':'printer',23)+
      '<span><b>'+formats[f]+'</b><small>'+desc[f]+'</small></span>'+x('download')+'</button>').join('')+'</div>')
    dlg.el.addEventListener('click',run(async ev=>{
      const fmt=ev.target.closest('[data-st-fmt]')?.dataset.stFmt
      if(fmt){dlg.close();await download(fmt)}
    }))
  }
  async function copy(){
    const c=spec.cards[index]
    const str=c.title+'\n\n'+c.copy
    try{await navigator.clipboard.writeText(str);toast('配文已复制')}
    catch{const dlg=openDialog('长按复制','<textarea class="st-text-copy" rows="9" readonly>'+esc(str)+'</textarea>');dlg.el.querySelector('textarea').select()}
  }
  main.addEventListener('input',ev=>{
    const name=ev.target.dataset.stEdit
    if(!name)return
    spec.cards[index][name]=ev.target.value
    const field=$('[data-st-count="'+name+'"]')
    if(field)field.textContent=[...ev.target.value].length+' / '+data.limits[name]
    markChanged();schedule()
  })
  main.addEventListener('change',run(async ev=>{
    if(ev.target.matches('[data-st-hero]')){
      const next=Number(ev.target.value)
      if(dirty&&!await confirmBox('换主推菜会重排整套稿件，继续吗？')){ev.target.value=spec.hero;return}
      await fresh(next)
    }else if(ev.target.matches('[data-st-qr]')){
      spec.qr=ev.target.checked;markChanged();schedule()
    }
  }))
  main.addEventListener('click',run(async ev=>{
    const btn=ev.target.closest('[data-st-act]')
    if(!btn||btn.disabled||loading)return
    const k=btn.dataset.stAct
    if(k==='card'){index=Number(btn.dataset.stIndex);sheet=0;render();return}
    if(k==='color'){spec.color=btn.dataset.color;markChanged();render();return}
    if(k==='nextPage'||k==='prevPage'){sheet+=k==='nextPage'?1:-1;render();return}
    if(k==='menu')return ctx.go('menu')
    if(k==='switch-dish'){
      const alt=(data.paused.find(d=>d.id===spec.hero)||data.paused.find(d=>d.id===ctx.from?.paused)||data.paused[0])?.alternative
      if(!alt)return
      if(dirty&&!await confirmBox('换主推菜会重排整套稿件，继续吗？'))return
      const latest=await api(statePath(alt.id))
      if(latest.stamp!==data.stamp||!latest.items.some(i=>i.id===alt.id&&!i.soldout))return toast('供应已变，请同步菜单')
      await fresh(alt.id)
      return
    }
    if(k==='image')return chooseImg()
    if(k==='zoom')return enlarge()
    if(k==='copy')return copy()
    if(k==='rewrite')return rewrite()
    if(k==='save')return withProgress('正在存稿…',async()=>{const r=await save();toast('已存第 '+r.id+' 版')})
    if(k==='history')return history()
    if(k==='bundle')return download('bundle')
    if(k==='download')return formatsDialog()
    if(k==='reset'){
      if(!await confirmBox('将这一张恢复成初始稿？'))return
      const s=await api(statePath(spec.hero))
      if(s.stamp!==data.stamp)return toast('菜单已改，请同步菜单')
      spec.cards[index]=s.spec.cards[index]
      markChanged();render()
    }
    if(k==='sync'){
      if(dirty&&!await confirmBox('同步后将按最新菜单重新排版，继续吗？'))return
      await fresh(spec.hero)
      toast('已同步菜单')
    }
    if(k==='printed'&&version&&await confirmBox('这套稿件已经印刷上墙？')){
      version=await api(endpoint+'/printed/'+version.id,{})
      render();toast('已记入换版清单')
    }
  }))
  let checkId=0
  const checkSupply=run(async()=>{
    const n=++checkId
    const current=await api(statePath(spec?.hero))
    if(hidden||abort?.aborted||checkId!==n||current.stamp===data.stamp)return
    const spot=$('[data-shift-supply]')
    if(!spot)return
    if(dirty||loading){
      spot.innerHTML='<div class="sh-line warn sh-spot"><div><b>宣传员 · 供应已变</b><p>保留了你的修改，出图前请同步菜单。</p></div>'+button('sync','同步菜单','refresh-cw','ghost')+'</div>'
    }else{
      const keep=current.items.some(i=>i.id===spec?.hero&&!i.soldout)
      await fresh(keep?spec.hero:null)
      toast('供应已变，已更新预览')
    }
  })
  for(const name of ['change:availability','change:catalog','connected'])window.addEventListener(name,checkSupply,{signal:abort})
  render()
  function cleanup(){
    hidden=true;controller?.abort();clearTimeout(timer)
    for(const u of urls)URL.revokeObjectURL(u)
    urls.clear()
  }
  abort?.addEventListener('abort',cleanup,{once:true})
  return cleanup
}
