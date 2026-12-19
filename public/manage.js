import {api,esc,cost,time,icon,modal,toast,busy,confirmBox,field,label,picture,url,thumb} from './shared.js'
const button=(name,text,cls='ghost',ic='',type='button')=>'<button type="'+type+'" class="btn '+cls+'" data-op="'+name+'">'+(ic?icon(ic,17):'')+text+'</button>'
const opt=(v,l,on=false)=>'<option value="'+esc(v)+'" '+(on?'selected':'')+'>'+esc(l)+'</option>'
const num=(name,n,lo=0,hi=9999,step=1)=>field(name,n,'type="number" required inputmode="decimal" min="'+lo+'" max="'+hi+'" step="'+step+'"')
const saveBtn=(text='保存修改')=>button('save',text,'full big','check','submit')
function onForm(form,submit){
 form.onsubmit=e=>{
  e.preventDefault()
  busy(form.querySelector('button[type=submit]'),()=>submit(Object.fromEntries(new FormData(form))))
 }
}
function renderImagePick(list,selected){
 return '<div class="select-photo">'+list.map(i=>'<button class="photo-choice '+(i.url===selected?'selected':'')+'" data-photo="'+esc(i.url)+'">'+picture(i.url,i.name,i.ai)+'<p>'+esc(i.name)+'</p></button>').join('')+'</div>'
}
async function choose(src,picked){
 const images=(await api('/api/images')).images
 const d=modal('选择图片','<div class="stack"><div class="row">'+button('upload','上传新图','alt','upload')+'</div>'+renderImagePick(images,src)+'</div>')
 d.el.classList.add('wide')
 d.el.addEventListener('click',e=>{
  const b=e.target.closest('[data-photo],[data-op]')
  if(!b)return
  if(b.dataset.op==='upload')return upload(items=>{if(items.length){picked(items[0]);d.close()}})
  picked(images.find(i=>i.url===b.dataset.photo));d.close()
 })
}
function photoControl(key,current,clear=false){
 return '<div class="photo-control" data-imgcontrol="'+key+'"><div class="now">'+(current?picture(current.url,current.name,current.ai):'<span class="muted">默认店标</span>')+'</div><input type="hidden" name="'+key+'" value="'+esc(current?.url||'')+'">'+button('select-photo','选图','ghost','image-plus')+(clear?button('remove-photo','默认','ghost'):'')+'</div>'
}
function wireImage(el){
 el.querySelectorAll('[data-imgcontrol]').forEach(n=>{
  const hidden=n.querySelector('input')
  function show(i){hidden.value=i?.url||'';n.querySelector('.now').innerHTML=i?picture(i.url,i.name,i.ai):'<span class="muted">默认店标</span>'}
  n.querySelector('[data-op=select-photo]').onclick=()=>choose(hidden.value,show).catch(e=>toast(e.message))
  const reset=n.querySelector('[data-op=remove-photo]');if(reset)reset.onclick=()=>show(null)
 })
}
async function resizeFile(file,crop){
 if(file.size>24000000)throw Error('请上传小于 24 兆的照片')
 const img=await createImageBitmap(file)
 const size=Math.min(img.height,img.width)
 const sw=crop?size:img.width,sh=crop?size:img.height
 const rate=Math.min(1,3500/Math.max(sw,sh))
 const canvas=document.createElement('canvas');canvas.width=Math.round(sw*rate);canvas.height=Math.round(sh*rate)
 const c=canvas.getContext('2d')
 c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height)
 c.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,0,0,canvas.width,canvas.height)
 img.close()
 return canvas.toDataURL('image/jpeg',.92)
}
function upload(done){
 const d=modal('上传图片','<form class="stack"><label class="field"><span>拍照或选图 · 每次最多 12 张</span><input name="files" accept="image/jpeg,image/webp,image/png" type="file" multiple required></label><div id="upview" class="upload-preview"></div><label class="switchline"><input type="checkbox" name="square">居中裁成正方形</label>'+label('图片来源','<select name="source" required><option value="">请选择</option><option value="own">本店拍摄，已获许可</option><option value="ai">AI 生成</option></select>')+'<label class="switchline"><input type="checkbox" required>我有权使用，不含他人肖像及隐私</label><p class="note" role="status"></p>'+saveBtn('保存图片')+'</form>')
 const f=d.el.querySelector('form'),preview=f.querySelector('#upview')
 const files=f.elements.namedItem('files')
 let urls=[]
 const free=()=>{urls.forEach(u=>URL.revokeObjectURL(u));urls=[]}
 d.el.addEventListener('close',free)
 files.onchange=()=>{
  free();preview.replaceChildren()
  if(files.files.length>12){toast('最多选 12 张');files.value='';return}
  Array.from(files.files).forEach((file,i)=>{
   const src=URL.createObjectURL(file);urls.push(src)
   preview.insertAdjacentHTML('beforeend','<img class="crop" alt="上传预览" src="'+esc(src)+'">'+label('图名 '+(i+1),field('image'+i,'菜品图 '+(i+1),'required maxlength="28"')))
  })
  f.elements.square.onchange()
 }
 f.elements.square.onchange=()=>preview.querySelectorAll('img').forEach(n=>n.classList.toggle('square',f.elements.square.checked))
 const complete=[]
 onForm(f,async data=>{
  const fs=Array.from(files.files)
  for(let i=complete.length;i<fs.length;i++){
   f.querySelector('[role=status]').textContent='正在保存 '+(i+1)+' / '+fs.length
   const b=await resizeFile(fs[i],!!data.square)
   const pic=await api('/api/images',{name:data['image'+i],data:b,ai:data.source==='ai',authorized:data.source==='own'})
   complete.push(pic)
  }
  d.close();toast('已保存 '+complete.length+' 张图片');await done(complete)
 })
}
function optionRow(o={}){
 return '<div class="option-line"><select aria-label="类型" name="group">'+opt('extra','加料')+opt('size','规格',o.group==='size')+'</select>'+field('opt',o.name,'placeholder="加料名" required maxlength="12"')+num('extra',o.price?o.price/100:0,0,9999,.01)+'<button type="button" class="icon-btn" data-del aria-label="删除选项">'+icon('x',16)+'</button></div>'
}
function editDish(current,site,refresh){
 const m=current||{cat:site.categories[0]?.id,name:'',desc:'',price:0,stock:-1,active:true,offsale:false,position:site.menu.length+1,opts:[]}
 if(!site.categories.length)return toast('请先新增一个分类')
 const d=modal(current?'编辑菜品':'新增菜品','<form class="stack">'+photoControl('image',m.image?{url:m.image,name:m.name,ai:m.ai}:null)+'<div class="fields">'+
 label('菜名',field('name',m.name,'maxlength="24" required placeholder="菜名"'))+label('分类','<select name="cat">'+site.categories.map(c=>opt(c.id,c.name,m.cat===c.id)).join('')+'</select>')+
 label('单价（元）',num('price',m.price/100,.01,9999,.01))+label('显示顺序',num('position',m.position))+
 '<div class="span2">'+label('配料与口味','<textarea name="desc" maxlength="100" rows="2" placeholder="食材、口味、过敏提示">'+esc(m.desc)+'</textarea>')+'</div>'+
 label('可售份数',num('stock',Math.max(0,m.stock),0,99999))+'<label class="switchline"><input name="noLimit" type="checkbox" '+(m.stock<0?'checked':'')+'>不限份数</label>'+
 '<label class="switchline"><input type="checkbox" name="active" '+(m.active?'checked':'')+'>上架</label><label class="switchline"><input type="checkbox" name="offsale" '+(m.offsale?'checked':'')+'>标记售罄</label></div>'+
 '<div class="between"><b>规格和加料</b>'+button('new-option','增加','alt sm','plus')+'</div><div class="note">填加价金额（元）。标准份用原价，规格单选，加料可多选。</div><div class="stack" id="options">'+m.opts.map(optionRow).join('')+'</div>'+
 saveBtn(current?'保存菜品':'新增菜品')+(current?button('remove-dish','移除菜品','warn'):'')+'</form>')
 const f=d.el.querySelector('form'),group=f.querySelector('#options')
 const check=()=>{f.elements.stock.disabled=f.elements.noLimit.checked}
 f.elements.noLimit.onchange=check;check()
 wireImage(f)
 f.querySelector('[data-op=new-option]').onclick=()=>{if(group.children.length<10)group.insertAdjacentHTML('beforeend',optionRow());else toast('最多 10 个选项')}
 group.onclick=e=>e.target.closest('[data-del]')?.parentNode.remove()
 if(current)f.querySelector('[data-op=remove-dish]').onclick=async e=>{
  const b=e.currentTarget
  if(await confirmBox('移除“'+m.name+'”？已成交订单仍会保留。','移除'))busy(b,async()=>{await api('/api/dishes',{id:m.id,version:m.version,remove:true});d.close();await refresh()})
 }
 onForm(f,async a=>{
  const options=[...group.children].map(n=>({name:n.querySelector('[name=opt]').value,group:n.querySelector('[name=group]').value,price:Math.round(100*Number(n.querySelector('[name=extra]').value))}))
  if(!a.image)return toast('请先选一张菜品图')
  await api('/api/dishes',{id:m.id,version:m.version,originalStock:m.stock,image:a.image,name:a.name,desc:a.desc,cat:Number(a.cat),price:Math.round(100*Number(a.price)),stock:a.noLimit?-1:Number(a.stock),position:Number(a.position),active:!!a.active,offsale:!!a.offsale,opts:options})
  d.close();toast('菜单已更新');await refresh()
 })
}
function categories(site,refresh){
 const d=modal('菜品分类','<div class="stack" id="class-list"></div>')
 const parent=d.el.querySelector('#class-list')
 let data=site.categories
 function render(){
  parent.innerHTML='<div class="note">菜名分类与显示顺序</div>'+[...data,{name:'',position:data.length+1}].map(c=>'<form class="row" data-id="'+(c.id||'')+'"><div class="grow">'+field('name',c.name,'required maxlength="12" aria-label="分类名称" placeholder="新增分类"')+'</div><div style="width:65px">'+num('position',c.position)+'</div>'+button('save',c.id?'保存':'新增','sm','', 'submit')+(c.id?button('remove','删除','warn sm'):'')+'</form>').join('')
  for(const f of parent.querySelectorAll('form')){
   const id=Number(f.dataset.id)||undefined
   async function save(dataIn){
    data=(await api('/api/categories',{...dataIn,id})).categories;await refresh();render()
   }
   onForm(f,a=>save({name:a.name,position:+a.position}))
   const del=f.querySelector('[data-op=remove]')
   if(del)del.onclick=async()=>{if(await confirmBox('删除这个分类吗？','删除'))busy(del,()=>save({remove:true}))}
  }
 }
 render()
}
async function dishes(el,ctx){
 const owner=ctx.user.role==='owner'
 let site=ctx,q='',filter='all',timeout
 el.innerHTML='<div class="stack"><div class="work-tools"><input type="search" aria-label="搜索菜品" placeholder="搜菜名或分类"><select aria-label="菜品状态"><option value="all">全部状态</option><option value="active">供应中</option><option value="sold">已售罄</option><option value="hidden">已下架</option></select>'+(owner?button('categories','分类','ghost','list')+button('new','新增菜品','','plus'):'<span class="pill">只读菜单</span>')+'</div><div class="between"><b id="menu-count"></b><a class="smallbtn" href="#images">门店图库 '+icon('arrow-right',16)+'</a></div><div id="menu-list" class="panel table-list"></div></div>'
 const g=s=>el.querySelector(s)
 function draw(){
  const rows=site.menu.filter(d=>(d.name+d.category).includes(q)&&(filter==='all'||filter==='active'&&d.active&&!d.soldout||filter==='sold'&&d.soldout&&d.active||filter==='hidden'&&!d.active))
  g('#menu-count').textContent=rows.length+' 款菜品'
  g('#menu-list').innerHTML=rows.map(d=>'<article class="entry-row" data-id="'+d.id+'">'+picture(d.image,d.name,d.ai)+'<div class="entry-name"><b>'+esc(d.name)+'</b><small>'+esc(d.category)+' · '+(d.stock<0?'不限份数':'可售 '+d.stock+' 份')+'</small></div><b class="entry-price">'+cost(d.price)+(d.opts.length?'<small>'+d.opts.length+' 个选项</small>':'')+'</b><span class="pill '+(!d.active?'gray':d.soldout?'red':'')+'">'+(!d.active?'已下架':d.soldout?'已售罄':'供应中')+'</span>'+(owner?'<div class="commands">'+(d.active?button('sold',d.soldout?'恢复供应':'标售罄',d.soldout?'alt sm':'warn sm'):'')+button('active',d.active?'下架':'上架','ghost sm')+button('edit','编辑','sm','pencil')+'</div>':'')+'</article>').join('')||'<div class="empty">还没有符合条件的菜品</div>'
 }
 const reload=async()=>{site=await ctx.refresh();if(!ctx.signal.aborted)draw()}
 g('input').oninput=e=>{q=e.target.value.trim();draw()}
 g('select').onchange=e=>{filter=e.target.value;draw()}
 el.onclick=e=>{
  const b=e.target.closest('[data-op]');if(!b||!owner)return
  const op=b.dataset.op,r=site.menu.find(x=>x.id===+b.closest('[data-id]')?.dataset.id)
  if(op==='categories')return categories(site,reload)
  if(op==='new'||op==='edit')return editDish(r,site,reload)
  if(op==='sold'&&r.soldout&&r.stock===0)return editDish({...r,offsale:false},site,reload)
  busy(b,async()=>{
   try{await api('/api/dishes',{id:r.id,version:r.version,...(op==='active'?{active:!r.active}:{offsale:!r.soldout})});toast('菜单已更新')}finally{await reload()}
  })
 }
 window.addEventListener('change:catalog',()=>{clearTimeout(timeout);timeout=setTimeout(()=>reload().catch(e=>toast(e.message)),200)},{signal:ctx.signal})
 draw();return ()=>clearTimeout(timeout)
}
async function gallery(el,ctx){
 async function draw(){
  const rows=(await api('/api/images')).images
  if(ctx.signal.aborted)return
  el.innerHTML='<div class="stack"><div class="between"><b>素材库 · '+rows.length+' 张</b><div class="row"><a class="btn ghost" href="#studio">'+icon('palette',17)+'做宣传</a>'+button('upload','上传图片','','upload')+'</div></div><div class="grid-gallery">'+rows.map(i=>'<article class="panel" data-id="'+i.id+'"><button data-op="preview">'+picture(i.url,i.name,i.ai)+'</button><div class="meta"><b class="title">'+esc(i.name)+'</b><span class="note">'+esc(i.source)+'</span><span class="note ellip">'+(i.refs.length?'用于 '+esc(i.refs.join('、')):'暂未使用')+'</span><div class="row">'+button('preview','预览','ghost sm')+(!i.builtin?button('delete','删除','warn sm'):'')+'</div></div></article>').join('')+'</div></div>'
  for(const panel of el.querySelectorAll('.grid-gallery [data-id]')){
   const slot=panel.querySelector('.meta .row')
   slot.querySelector('[data-op="preview"]').insertAdjacentHTML('afterend',button('position','排序','ghost sm'))
  }
  el.onclick=e=>{
   const b=e.target.closest('[data-op]');if(!b)return
   const op=b.dataset.op,i=rows.find(x=>x.id===+b.closest('[data-id]')?.dataset.id)
   if(op==='upload')return upload(draw)
   if(op==='position'){
    const d=modal('图片排序','<form class="stack">'+label('排在第几张（1～'+rows.length+'）',num('index',rows.indexOf(i)+1,1,rows.length))+saveBtn('保存顺序')+'</form>')
    onForm(d.el.querySelector('form'),async data=>{
     await api('/api/images/'+i.id+'/position',{index:Number(data.index),order:rows.map(x=>x.id).join(',')})
     d.close();await draw();toast('顺序已更新')
    })
    return
   }
   if(op==='preview')return modal(i.name,'<div class="stack">'+picture(i.url,i.name,i.ai,'',true)+'<p class="note">'+(i.refs.length?'使用位置　'+esc(i.refs.join('、')):'暂未使用')+'</p></div>')
   if(op==='delete')busy(b,async()=>{
    if(i.refs.length)return toast('请先换图，正在使用：'+i.refs.join('、'))
    if(!await confirmBox('删除这张未使用的照片吗？','删除'))return
    await api('/api/images/'+i.id+'/remove',{});await draw()
   })
  }
 }
 await draw()
}
async function storePage(el,ctx){
 async function draw(){
  const s=ctx.store,images=(await api('/api/images')).images
  el.innerHTML='<form class="panel stack" style="max-width:840px"><div class="between"><h2>门店资料</h2><label class="switchline"><input type="checkbox" name="open" '+(s.open?'checked':'')+'>接受点单</label></div><div class="fields">'+label('店名',field('name',s.name,'required maxlength="18"'))+label('招牌菜',field('sub',s.sub,'required maxlength="26"'))+label('城市',field('city',s.city,'required maxlength="20"'))+label('营业时段',field('hours',s.hours,'required maxlength="40"'))+'</div><div class="note">营业时段用于展示，取消勾选“接受点单”可立即停单。</div><b>店标</b>'+photoControl('logo',images.find(x=>x.url===s.logo),true)+'<b>首页大图</b>'+photoControl('banner',images.find(x=>x.url===s.banner))+
   label('桌号（用逗号或换行分开）','<textarea rows="3" required name="tables">'+esc(s.tables.join('，'))+'</textarea>')+'<p class="note">改动桌号后，请使用「门店扫码」下载新的桌码。</p>'+saveBtn('保存门店')+'</form>'
  const f=el.querySelector('form');wireImage(f)
  onForm(f,async a=>{
   const tables=a.tables.split(/[，,\n、]/).map(s=>s.trim()).filter(Boolean)
   const removed=ctx.spots?.filter(p=>!tables.includes(p.table)).length
   if(removed&&!await confirmBox('删桌会停用 '+removed+' 个位置码，确认保存？','确认保存'))return
   await api('/api/store',{...a,open:!!a.open,tables,revision:ctx.ver})
   location.reload()
  })
 }
 await draw()
}
function codes(el,ctx){
 const owner=ctx.user.role==='owner'
 let site=ctx,cards=[],filter=''
 const name=t=>t.endsWith('桌')?t:t+' 桌'
 const src=search=>url('api/code'+search)
 function grid(title,items){
  if(!items.length)return ''
  return '<section class="stack"><h2 class="code-head">'+title+'</h2><div class="qr-grid">'+items.map(card=>{
   const [title,search,spot]=card,i=cards.push(card)-1
   const edit=spot&&owner?'<div class="row no-print">'+button('edit-'+i,'换绑','ghost sm')+button('stop-'+i,'停用','warn sm')+'</div>':''
   return '<section class="panel code-card"><small>'+esc(site.store.name)+(site.demo?' · 演练店':'')+'</small><h2>'+esc(title)+'</h2><img alt="'+esc(title)+'" src="'+esc(src(search))+'" loading="lazy"><div class="row no-print">'+button(String(i),'放大','alt sm')+'<a class="btn ghost sm" download="'+esc(title)+'.png" href="'+esc(src(search))+'">保存</a></div>'+edit+'</section>'
  }).join('')+'</div></section>'
 }
 function draw(){
  cards=[]
  const tables=site.store.tables,spots=site.spots||[]
  if(!tables.includes(filter))filter=''
  const show=t=>!filter||t===filter
  const head='<section class="panel code-tools no-print"><div class="between"><b>'+icon('qr-code',20)+tables.length+' 桌 · '+spots.length+' 个位置码</b>'+(owner?button('new-spot','添加桌码','','plus'):'')+'</div><div class="between"><select aria-label="按桌筛选" id="code-filter">'+opt('','全部桌子')+tables.map(t=>opt(t,name(t),filter===t)).join('')+'</select>'+button('print',filter?'打印本桌':'打印全部','alt','printer')+'</div></section>'
  const positions=spots.filter(p=>show(p.table)).map(p=>[name(p.table)+' · '+p.label,'?spot='+encodeURIComponent(p.id),p])
  const common=tables.filter(show).map(t=>[name(t)+(filter?' · 通用':''),'?seat='+encodeURIComponent(t)])
  el.innerHTML='<div class="stack code-page">'+head+(filter?grid('本桌二维码',[...positions,...common]):
   grid('位置码',positions)+grid('每桌通用码',common)+grid('其他入口',[['点单入口',''],['后台登录','?staff=1']]))+'</div>'
  el.querySelector('#code-filter').onchange=e=>{filter=e.target.value;draw()}
 }
 async function refresh(){
  site=await ctx.refresh()
  if(!ctx.signal.aborted)draw()
 }
 async function save(data,revision,d){
  try{
   const result=await api('/api/table-spots',{...data,revision})
   d?.close()
   if(ctx.signal.aborted)return
   if(!data.remove)filter=data.table.trim()
   await refresh()
   if(ctx.signal.aborted)return
   if(data.remove)toast('桌码已停用')
   else{
    const card=cards.find(c=>c[2]?.id===result.id)
    if(card)enlarge(card)
   }
  }catch(e){if(e.status===409){await refresh();if(revision!==site.ver)d?.close()}throw e}
 }
 function edit(spot){
  const revision=site.ver
  const choices=site.store.tables.map(t=>opt(t,name(t),t===(spot?.table||filter))).join('')
  const d=modal(spot?'换绑桌码':'添加桌码','<form class="stack">'+label('绑定桌子','<select name="existing">'+opt('','新增桌子',!filter&&!spot)+choices+'</select>')+
   label('新桌号',field('table','','required maxlength="12" placeholder="如 09"'))+
   label('位置名',field('label',spot?.label||'','maxlength="12" placeholder="如 靠窗，可不填"'))+saveBtn(spot?'保存绑定':'生成桌码')+'</form>')
  const f=d.el.querySelector('form'),select=f.elements.existing,input=f.elements.table
  const update=()=>{input.disabled=!!select.value;input.closest('label').hidden=input.disabled}
  select.onchange=update;update()
  onForm(f,async data=>{
   const table=data.existing||data.table
   if(spot&&spot.table!==table&&!await confirmBox('已贴出的码也会改绑到 '+name(table)+'，确认换绑？','确认换绑'))return
   await save({id:spot?.id,table,label:data.label,create:!data.existing},revision,d)
  })
 }
 function enlarge([title,search]){
  const target=site.origin+(search==='?staff=1'?'/staff':'/'+search)
  modal(title,'<div class="code-card large"><h2>'+esc(site.store.name)+'</h2><img src="'+esc(src(search))+'" alt="'+esc(title)+'"><a class="btn" download="'+esc(title)+'.png" href="'+esc(src(search))+'">保存桌码</a><a class="under" href="'+esc(target)+'" target="_blank" rel="noopener">打开页面</a></div>')
 }
 el.onclick=e=>{
  const b=e.target.closest('[data-op]');if(!b)return
  const op=b.dataset.op
  if(op==='print'){
   el.querySelectorAll('img').forEach(i=>i.loading='eager')
   Promise.all([...el.querySelectorAll('img')].map(i=>i.decode())).then(()=>window.print()).catch(()=>toast('请等图片加载完成'))
   return
  }
  if(op==='new-spot'&&owner)return edit()
  const [action,index]=op.split('-')
  if(!index)return enlarge(cards[Number(op)])
  const [title,,spot]=cards[Number(index)],revision=site.ver
  if(!owner||!spot)return
  if(action==='edit')return edit(spot)
  if(action==='stop')busy(b,async()=>{
   if(await confirmBox('停用 '+title+' 的码？已贴出的码将失效。','确认停用'))await save({id:spot.id,remove:true},revision)
  })
 }
 draw()
}
async function people(el,ctx){
 async function load(){
  const {staff,roles}=await api('/api/staff')
  el.innerHTML='<div class="stack"><div class="between"><b>员工与权限 · '+staff.length+' 人</b>'+button('add','新增员工','','user-plus')+'</div><div class="panel table-list">'+staff.map(u=>'<div class="entry-row" data-id="'+u.id+'"><div class="account-tag grow"><span class="avatar">'+esc(u.name.slice(0,1))+'</span><div><b>'+esc(u.name)+'</b><small class="ellip">'+(u.role==='owner'?'账号已隐藏':esc(u.username))+'</small></div></div><span class="pill '+(u.active?'':'gray')+'">'+roles[u.role]+(u.active?'':' · 已停用')+'</span><div class="commands">'+
   (u.active?button('ticket','登录码','ghost sm','qr-code'):'')+(u.role!=='owner'?button('edit','编辑','ghost sm')+button(u.active?'disable':'enable',u.active?'停用':'恢复','alt sm')+button('remove','移除','warn sm'):'')+'</div></div>').join('')+'</div><section class="panel stack"><h2>岗位权限</h2>'+[['店主','全部功能，独享账本及回复确认权'],['收银','订单、结算、退款、桌码'],['后厨','接单、制作、出餐、整改'],['备料员','查库存、记补料、撤销本人补料'],['运营','查看菜品、上传图片、制作宣传稿，由店主审核']].map(([t,h])=>'<div class="row"><span class="pill">'+t+'</span><span class="grow">'+h+'</span></div>').join('')+'</section></div>'
  el.onclick=e=>{
   const b=e.target.closest('[data-op]');if(!b)return
   const op=b.dataset.op,id=+b.closest('[data-id]')?.dataset.id,u=staff.find(k=>k.id===id)
   if(op==='ticket')return ctx.ticket(u)
   if(op==='edit'||op==='add'){
    let passLabel='初始密码'
    if(u)passLabel='重置密码（选填）'
    const d=modal(u?'编辑员工':'新增员工','<form class="stack">'+label('登录账号',field('username',u?.username||'',u?'readonly':'autocomplete="off" placeholder="字母开头，3 到 24 位" maxlength="24" required'))+label('显示名称',field('name',u?.name||'','required maxlength="18" placeholder="如 后厨一号"'))+label('岗位','<select name="role">'+Object.entries(roles).filter(([key])=>key!=='owner').map(([key,val])=>opt(key,val,u?.role===key)).join('')+'</select>')+label(passLabel,'<input type="password" autocomplete="new-password" minlength="10" name="password" placeholder="'+(u?'留空不修改':'10 位以上，含字母和数字')+'" '+(u?'':'required')+'>')+saveBtn(u?'保存员工':'新增员工')+'</form>')
    onForm(d.el.querySelector('form'),async a=>{
     await api('/api/staff'+(u?'/'+id:''),{...a,action:'update'})
     d.close();await load();toast('已保存')
    })
   }else busy(b,async()=>{
    if(!await confirmBox('确认'+b.textContent+'“'+u.name+'”吗？'+(op==='enable'?'':'原设备会立即退出。')))return
    await api('/api/staff/'+id,{action:op});await load()
   })
  }
 }
 await load()
}
export async function mount(el,ctx){
 if(['services','archives'].includes(ctx.page))return (await import('./settings.js')).mount(el,ctx)
 return ({images:gallery,menu:dishes,codes,people,store:storePage})[ctx.page](el,ctx)
}
