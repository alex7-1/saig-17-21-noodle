import {api,url,esc,icon,modal,confirmBox} from './shared.js'
import {webMark,fromScreen,safeRows,asText} from './review-lines.js'
const route='/api/reviews/meituan'
const labels={bad:'差评',neutral:'中评',good:'好评'}
const names={web:'网页选取',paste:'粘贴文字',screenshot:'截图识别',file:'文字文件'}
const store='陶仙居',link='https://dpurl.cn/2XsTnrRz'
const submit=(op,body)=>api(route+op,body)
function downloadApproved(items,source){
 const data=items.filter(it=>it.approved&&it.approved===it.draft)
 if(!data.length)throw Error('还没有已确认的回复')
 const rows=[['门店','来源','序号','分类','关注点','店主确认稿','发布状态'],...data.map(it=>[store,'美团外卖 · '+names[source],it.index+1,labels[it.sentiment],it.topic,it.approved,'未发布'])]
 const csv=rows.map(r=>r.map(v=>'"'+String(v).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n')
 const blob=new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'})
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='陶仙居-回复确认稿-未发布.csv';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
export function capture(signal){
 let draft={source:'paste',text:'',items:[],pick:0,checked:false},scanner=null,job=null
 function stop(){
  scanner?.terminate();scanner=null;job?.reject(Error('读取已停止'));job=null
 }
 signal?.addEventListener('abort',()=>{stop();draft={items:[],text:''}},{once:true})
 async function scan(file,progress){
  if(!file?.size||file.size>18*1024*1024)throw Error('单张截图请小于 18 MB')
  if(!/^image\/(?:jpeg|png|webp)$/i.test(file.type))throw Error('请选择普通截图或照片')
  const pic=new Image(),src=URL.createObjectURL(file)
  let pixels,w,h
  try{
   pic.src=src;await pic.decode()
   if(pic.width*pic.height>42000000)throw Error('请把长截图分成几张')
   const ratio=Math.min(1,1152/pic.width,7100/pic.height,Math.sqrt(7650000/(pic.width*pic.height)))
   w=Math.round(pic.width*ratio);h=Math.round(pic.height*ratio)
   if(w<220)throw Error('截图过长或过窄，请截取几条完整评价')
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
   const c=canvas.getContext('2d',{willReadFrequently:true})
   c.fillStyle='#fff';c.fillRect(0,0,w,h);c.drawImage(pic,0,0,w,h)
   pixels=c.getImageData(0,0,w,h).data.buffer
   canvas.width=canvas.height=1
  }finally{URL.revokeObjectURL(src)}
  if(signal?.aborted)throw Error('已关闭')
  if(!scanner){
   scanner=new Worker(url(route+'/scanner.js'),{type:'module'})
   scanner.onmessage=({data})=>{
    if(data.error)job?.reject(Error(data.error))
    else if(data.items)job?.resolve(fromScreen(data.items))
    else job?.progress(data.at,data.total)
   }
   scanner.onerror=()=>{job?.reject(Error('识别组件未能启动，请用系统浏览器或贴入文字'));stop()}
  }
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{reject(Error('识别超时，请截取较短的评价'));stop()},110000)
   job={resolve:s=>{clearTimeout(timer);job=null;resolve(s)},reject:e=>{clearTimeout(timer);job=null;reject(e)},progress}
   scanner.postMessage({buffer:pixels,w,h},[pixels])
  })
 }
 return function open(){
  const d=modal('获取评价','<div class="mt-capture stack"><div class="between mt-store"><div><small>美团外卖</small><h3>'+store+'</h3></div><a class="btn alt sm" id="mt-open" target="_blank" rel="noopener noreferrer" href="'+link+'">打开门店'+icon('external-link',15)+'</a></div><div id="mt-view" class="stack"></div><p id="mt-info" role="status"></p></div>')
  d.el.classList.add('wide','mt-dialog')
  d.el.addEventListener('close',stop,{once:true})
  const $=s=>d.el.querySelector(s),box=$('#mt-view')
  let running=false
  const tell=(text,problem=false)=>{
   const p=$('#mt-info');p.classList.toggle('mt-danger',problem);p.textContent=text
   if(problem)p.scrollIntoView({block:'nearest'})
  }
  async function act(fn){
   if(running)return
   running=true;box.setAttribute('aria-busy','true');box.inert=true
   try{await fn()}catch(e){if(d.el.open)tell(e.message||'请稍后再试',true)}
   finally{running=false;box.removeAttribute('aria-busy');box.inert=false}
  }
  const restart=()=>{draft={source:'paste',text:'',items:[],pick:0,checked:false};edit();tell('')}
  function edit(){
   box.innerHTML='<div class="mt-buttons"><button id="mt-photo" class="btn">'+icon('image',17)+'选截图</button><button id="mt-read" class="btn alt">'+icon('clipboard',17)+'读剪贴板</button><button id="mt-file" class="btn ghost">'+icon('file-text',17)+'选文本</button></div>'+
    '<input hidden type="file" id="mt-image" accept="image/png,image/jpeg,image/webp" multiple><input hidden type="file" id="mt-text" accept=".txt,text/plain">'+
    '<details class="mt-guide"><summary>电脑取评</summary><div class="stack"><a href="'+url(route+'/tool.zip')+'" download="meituan-reviews.zip">下载取评助手</a><p>解压看「说明」。在陶仙居评价页读取本屏，复制后回这里点「读剪贴板」。验证由本人完成。</p></div></details>'+
    '<div class="between"><b id="mt-source">'+names[draft.source]+'</b><button type="button" class="muted" id="mt-reset">清空</button></div>'+
    '<textarea id="mt-input" aria-label="评价正文" placeholder="每行一条，可在行首写 1星 至 5星。只留评价正文，不要顾客资料或商家回复。" rows="6" maxlength="80000"></textarea>'+
    '<div class="note">截图仅在本机识别。请核对分行和错字，去掉姓名、地址、订单号。识别后可继续选图。</div>'+
    '<label class="mt-check"><input id="mt-check" type="checkbox">已核对陶仙居评价，已去除个人资料</label>'+
    '<button class="btn" id="mt-preview">读取评价</button>'
   const field=$('#mt-input'),check=$('#mt-check')
   field.value=draft.text;check.checked=draft.checked
   function sync(){
    draft.text=field.value;draft.checked=false;check.checked=false;draft.items=[];draft.pick=0
    $('#mt-source').textContent=names[draft.source]
   }
   function fill(raw,source){
    const fromWeb=raw.startsWith(webMark+'\n')
    const {rows,removed,duplicates}=safeRows(fromWeb?raw.slice(webMark.length+1):raw)
    if(!rows.length)throw Error('没有读到可用的评价，请仅保留正文')
    draft.source=fromWeb?'web':source
    field.value=asText(rows);sync()
    tell('读到 '+rows.length+' 条，略过 '+removed+' 条，重复 '+duplicates+' 条。请核对。')
   }
   field.onpaste=e=>{
    const f=Array.from(e.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'))
    if(f.length){e.preventDefault();return readPhotos(f)}
    const text=e.clipboardData?.getData('text/plain')
    if(text?.startsWith(webMark+'\n')){e.preventDefault();act(()=>fill(text,'web'))}
   }
   field.oninput=()=>{if(!field.value)draft.source='paste';sync()}
   check.onchange=()=>{draft.checked=check.checked}
   $('#mt-reset').onclick=restart
   $('#mt-read').onclick=()=>act(async()=>{
    let value
    try{value=await navigator.clipboard.readText()}catch{throw Error('浏览器不允许读取，请长按文字框粘贴')}
    if(!value)throw Error('请先复制评价正文')
    fill(value,'paste')
   })
   $('#mt-file').onclick=()=>$('#mt-text').click()
   $('#mt-text').onchange=e=>act(async()=>{
    const f=e.target.files[0];e.target.value=''
    if(!f)return
    if(f.size>250000)throw Error('文本过长，请分批读取')
    fill(await f.text(),'file')
   })
   function readPhotos(files){
    return act(async()=>{
     let count=0,weak=0,removed=0
     for(const file of files){
      if(!d.el.open)return
      const index=files.indexOf(file)+1
      tell('正在本机识别第 '+index+' 张…')
      const r=await scan(file,(n,all)=>tell('第 '+index+' 张 · 已读 '+n+' / '+all+' 行'))
      if(!d.el.open)return
      count+=r.rows.length;weak+=r.unclear;removed+=r.removed
      const rows=safeRows([field.value,asText(r.rows)].filter(Boolean).join('\n')).rows
      field.value=asText(rows);draft.source='screenshot';sync()
     }
     if(!count)throw Error('未识别出正文，请只截图一两条清晰评价')
     tell('识别到 '+count+' 条。'+(weak?weak+' 行需仔细核对。':'')+(removed?'有疑似资料已略过。':'')+'请逐行核对。')
    })
   }
   $('#mt-photo').onclick=()=>$('#mt-image').click()
   $('#mt-image').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';if(files.length)readPhotos(files)}
   $('#mt-preview').onclick=()=>act(async()=>{
    if(!check.checked)throw Error('请先核对门店和评价内容')
    const st=safeRows(field.value)
    if(!st.rows.length)throw Error('没有可读取的评价，请检查正文')
    if(st.removed||asText(st.rows)!==field.value.trim().normalize('NFKC')){
     field.value=asText(st.rows);sync()
     throw Error('已清理无效、重复或疑似个人资料，请重新核对')
    }
    tell('正在分析评价…')
    const r=await submit('/preview',{rows:st.rows,source:draft.source})
    if(!d.el.open)return
    if(!r.items.length)throw Error('评价中有疑似个人资料，请核对后重试')
    draft.items=r.items.map(it=>({...it,...st.rows[it.index]}));draft.pick=0;draft.checked=true
    stop();render();tell(r.masked?'已跳过 '+r.masked+' 条疑似个人资料。':'')
   })
  }
  function render(){
   const items=draft.items,item=items[draft.pick]
   const bad=items.filter(r=>r.sentiment==='bad').length,done=items.filter(it=>it.approved&&it.approved===it.draft).length
   const heading=()=>'<div class="between"><div><b>'+names[draft.source]+' · '+items.length+' 条</b>　<span class="pill '+(bad?'red':'')+'">'+bad+' 条差评</span></div><button id="mt-back" class="btn alt sm">核对原文</button></div>'
   box.innerHTML=heading()+'<div class="mt-layout"><div class="mt-list" aria-label="评价列表">'+items.map((it,i)=>'<button data-mt-pick="'+i+'" aria-pressed="'+(i===draft.pick)+'"><b>'+(it.index+1)+' · '+labels[it.sentiment]+' · '+esc(it.topic)+'</b><small>'+esc(it.text)+'</small>'+(it.approved?'<span>已确认</span>':'')+'</button>').join('')+'</div>'+
    '<section class="stack mt-detail"><div class="between"><b>'+labels[item.sentiment]+(item.rating?' · '+item.rating+' 星':'')+'</b><span>'+esc(item.topic)+'</span></div>'+
    '<blockquote>'+esc(item.text)+'</blockquote>'+
    (item.sentiment==='bad'?'<div class="mt-advice">店内跟进　'+esc(item.advice)+'</div>':'')+
    '<div class="between"><b>回复建议</b><button id="mt-model" class="btn alt sm">'+icon('sparkles',16)+'智能起草</button></div>'+
    '<textarea id="mt-draft" aria-label="回复建议" rows="5" maxlength="220"></textarea><small id="mt-method"></small>'+
    '<div class="row"><button id="mt-approve" class="btn">确认稿件</button><button class="btn alt" id="mt-copy">复制回复</button></div></section></div>'+
    '<div class="between"><button class="btn sm ghost" id="mt-prev">上一条</button><span>'+(draft.pick+1)+' / '+items.length+'</span><button class="btn sm ghost" id="mt-next">下一条</button></div>'+
    '<div class="between"><small id="mt-approved"></small><button class="btn sm alt" id="mt-save">导出确认稿</button></div><div class="note">仅当前页面保留，刷新即清空。没有向美团发布。</div>'
   const field=$('#mt-draft')
   field.value=item.draft
   const sync=()=>{
    const approved=item.approved===item.draft
    const n=items.filter(r=>r.approved===r.draft).length
    $('#mt-copy').disabled=!approved;$('#mt-save').disabled=n===0
    $('#mt-approved').textContent='已确认 '+n+' 条 · 发布 0 条'
    $('#mt-approve').disabled=approved;$('#mt-approve').textContent=approved?'已确认':'确认稿件'
    $('#mt-method').textContent=({local:'本地起草',owner:'已编辑',model:'店主套餐 · 高'}[item.method])+' · '+(approved?'已确认':'待确认')+' · 未发布'
    const tag=box.querySelector('[aria-pressed="true"] span')
    if(!approved)tag?.remove()
   }
   field.oninput=()=>{item.draft=field.value;item.approved=null;item.method='owner';sync();tell('')}
   $('#mt-back').onclick=()=>act(async()=>{
    if((done||items.some(x=>x.method!=='local'))&&!await confirmBox('重新读取会清空本页草稿和确认记录，已导出的文件仍保留。','继续核对'))return
    draft.items=[];edit();tell('')
   })
   const go=n=>{draft.pick=n;render();tell('')}
   box.querySelectorAll('[data-mt-pick]').forEach(b=>b.onclick=()=>go(+b.dataset.mtPick))
   $('#mt-prev').disabled=draft.pick===0;$('#mt-next').disabled=draft.pick+1===items.length
   $('#mt-prev').onclick=()=>go(draft.pick-1);$('#mt-next').onclick=()=>go(draft.pick+1)
   $('#mt-model').onclick=()=>act(async()=>{
    if((item.method==='owner'||item.approved)&&!await confirmBox('新建议将替换当前稿件，需要重新确认。','重新起草'))return
    tell('正在根据反馈起草…');$('#mt-model').textContent='起草中'
    try{
     const r=await submit('/suggest',{ref:item.ref})
     if(!d.el.open)return
     if(r.method==='model'){item.draft=r.draft;item.method='model';item.approved=null;field.value=r.draft;sync();tell('已生成建议，请店主核对。')}
     else tell('模型未返回合适的建议，保留原稿。')
    }finally{if(d.el.open)$('#mt-model').textContent='智能起草'}
   })
   $('#mt-approve').onclick=()=>act(async()=>{
    const r=await submit('/approve',{ref:item.ref,draft:field.value,confirm:true})
    if(!r.confirmed||r.posted)throw Error('确认状态异常')
    item.draft=r.draft;item.approved=r.draft;render();tell('已确认，未发布。')
   })
   $('#mt-copy').onclick=()=>act(async()=>{
    if(!item.approved||item.draft!==item.approved)throw Error('请先确认当前稿件')
    try{await navigator.clipboard.writeText(item.draft);tell('回复已复制，未发布。')}
    catch{field.select();throw Error('请长按复制已确认的回复')}
   })
   $('#mt-save').onclick=()=>act(()=>{downloadApproved(items,draft.source);tell('确认稿已导出，不含评价原文。')})
   sync();d.el.scrollTop=0
   const selected=box.querySelector('[aria-pressed="true"]')
   selected?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  if(draft.items.length)render();else edit()
 }
}
