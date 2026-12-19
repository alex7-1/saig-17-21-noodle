import {api,esc,icon,time,modal,toast,busy,label,field,confirmBox} from './shared.js'
const serviceLine=(ic,name,note,badge,tone='')=>'<div class="access-line"><span class="tile-icon">'+icon(ic,20)+'</span><div class="grow"><b>'+esc(name)+'</b><small>'+esc(note)+'</small></div><span class="pill '+tone+'">'+esc(badge)+'</span></div>'
async function services(el,ctx){
 const [s,d]=await Promise.all([api('/api/services'),api('/api/ledger')])
 const weather=d.prep.forecast||d.prep.weather
 const key=type=>type==='plan'?'allowPlan':'allowDeveloper'
 const ready=type=>s.enabled&&s[key(type)]&&s[type+'Ready']
 const row=(type,name,ic,message)=>{
  const checked=key(type),v=s.results[type],on=ready(type)
  const why={auth:'需授权',account:'待授权',model:'模型不对或没开放',limit:'服务商限额',slow:'等太久超时',expired:'演练到期',incomplete:'未完成',cancelled:'已取消',invalid:'未通过核对',
   nokey:'没有 Claude 密钥',badkey:'Claude 密钥不对',balance:'Claude 额度用完',network:'连不上 Claude',refused:'Claude 不肯回答',rejected:'结果没通过核对'}
  const note=v?.at?(v.ok?'最近成功 ':'最近失败 · '+(why[v.error]||'未接通')+' ')+time(v.at,true):'今日尚无测试记录'
  return '<section class="stack mc-channel">'+serviceLine(ic,name,message,on?'已接通':!s.enabled||!s[checked]?'已暂停':type==='plan'?'待授权':'未连接',on?'':'amber')+
   '<div class="between"><label class="switchline"><input type="checkbox" name="'+checked+'" '+(s[checked]?'checked':'')+'>允许使用</label><span>今日 '+s[type+'Used']+' 次</span><button type="button" data-test="'+type+'" class="btn ghost sm" '+(on?'':'disabled')+'>测试连接</button></div>'+
   '<p class="note">'+esc(note)+'</p></section>'
 }
 el.innerHTML='<div class="dash-grid"><section class="panel stack"><h2>门店服务</h2>'+
 serviceLine('bell-ring','17 · 订单提醒','后厨可试听、调音量或改用铃声。','新单播报')+
 serviceLine('volume-2','17 · 菜单朗读','手机无法发声时，由门店合成中文语音。',s.narration?'组件就绪':'仅手机朗读',s.narration?'':'amber')+
 serviceLine('mic','18 · 语音识别','录音在本站转成文字，识别后不保存音频。',s.voice?'组件就绪':'待安装',s.voice?'':'red')+
 serviceLine('cloud-sun','18 · 次日天气',weather?.source==='met'?'已获取 '+ctx.store.city+' 预报':'在记账备料中查看和更新',weather?.source==='met'?'已获取':'按需获取','')+
 serviceLine('messages-square','19 · 外卖评价','可读取评价、起草并核对，未向外卖平台发消息。','人工确认','amber')+
 serviceLine('brain','19 · 语气分析','本地分类，店主可主动复核脱敏摘要。',s.scorer?'本站模型':'本店规则',s.scorer?'':'amber')+
 serviceLine('image','20 · 海报图文','门店素材、菜单和文案排版，导出印刷件和源稿。','本站制图')+
 serviceLine('ticket','21 · 街坊复购','仅向订阅面卡提供到店提醒，不外发。','店主确认')+
 '<div class="row"><button id="update-weather" class="btn alt">'+icon('refresh-cw',16)+'更新天气</button><a href="#reviews" class="btn ghost">导入评价</a></div><p id="weather-result" class="note"></p></section>'+
 '<article class="panel stack"><div class="between"><h2>智能服务</h2><button class="btn ghost sm" id="reconnect">'+icon('refresh-cw',16)+'刷新</button></div>'+
 '<div class="between"><b>'+esc(s.ownerModelLabel||s.modelLabel)+'</b><span class="pill '+(s.enabled?'':'amber')+'">'+(s.enabled?'服务已开':'已暂停')+'</span></div>'+
 '<p class="note">店主和员工用 '+esc(s.ownerModelLabel||'Claude')+'；顾客问答仍用 '+esc(s.modelLabel)+' 高档。</p>'+
 '<p class="note">店内不设调用次数上限。实际用量受账户额度和服务商限速影响。模型不可用时保留本店规则。</p>'+
 (s.link?'<p class="note">本机联测至北京时间 '+time(s.link.until,true)+'。联测结束或电脑离线后，连接停止。</p>':'')+
 '<form class="stack" id="service-form">'+
 '<label class="switchline"><input name="enabled" type="checkbox" '+(s.enabled?'checked':'')+'>启用智能服务</label>'+
 row('plan','店主 Claude','user-round','只供店主本人主动使用，包含评价、文案、试问和早会。用本人电脑上的 Claude 密钥，按用量计费。')+
 '<div class="row">'+(s.planLocal||s.bridge?'<a target="_blank" rel="noopener noreferrer" href="http://127.0.0.1:'+(s.planLocal?'18939':'18938')+'/" class="btn ghost sm">本机检查</a>':'')+
 '<a class="btn ghost sm" href="https://platform.claude.com/" target="_blank" rel="noopener noreferrer">查看用量</a>'+
 '<button type="button" class="btn alt sm" id="owner-menu" '+(ready('plan')?'':'disabled')+'>试问菜单</button></div>'+
 '<small class="note">店主助手只供本人使用。未连接时沿用店内规则。</small>'+
 serviceLine('messages-square','顾客问答',s.guestClaudeDaily>0?'扫码即用。先用 Claude，每天最多 '+s.guestClaudeDaily+' 次；没接通时用门店开发者余额。今日 Claude '+(s.guestClaudeUsed||0)+' 次、余额 '+s.developerUsed+' 次。':'扫码即用，每句使用门店开发者余额，今日成功 '+s.developerUsed+' 次。',!s.enabled||!s.allowGuest?'已暂停':s.guestReady?'通道就绪':'未连接',s.enabled&&s.allowGuest&&s.guestReady?'':'amber')+
 '<label class="switchline"><input name="allowGuest" type="checkbox" '+(s.allowGuest?'checked':'')+'>允许门店付费回答顾客</label>'+
 '<label class="switchline"><input name="allowDeveloper" type="checkbox" '+(s.allowDeveloper?'checked':'')+'>允许员工连接自己的账号</label>'+
 '<div class="between"><span>今日成功</span><b>'+s.used+' 次</b></div><button class="btn" type="submit">保存设置</button></form></article></div>'
 const f=el.querySelector('#service-form')
 async function post(action){
  const flags=Object.fromEntries(['enabled','allowPlan','allowGuest','allowDeveloper'].map(k=>[k,f.elements[k].checked]))
  await api('/api/services',{action,...flags})
  toast('设置已保存');await services(el,ctx)
 }
 f.onsubmit=e=>{e.preventDefault();busy(f.querySelector('[type=submit]'),()=>post('toggle'))}
 el.querySelector('#reconnect').onclick=e=>busy(e.currentTarget,()=>services(el,ctx))
 for(const b of f.querySelectorAll('[data-test]'))b.onclick=()=>busy(b,async()=>{
  const target=b.dataset.test
  if(!await confirmBox(target==='plan'?'测试会让店主 Claude 回答一次，约花 0.01 美元。':'测试会让你连接的电脑回答一次。','测试连接'))return
  try{await api('/api/services/test',{target});toast('连接成功')}finally{await services(el,ctx)}
 })
 f.querySelector('#owner-menu').onclick=()=>{
  const d=modal('店主试问','<form class="stack"><p class="note">只用店主 Claude。菜价、库存等可直接查菜单，金额由门店核算。</p><textarea required maxlength="960" aria-label="试问菜单" rows="3">两个人一共 50 元，怎么搭配？</textarea><button type="submit" class="btn">问问店家</button><div class="stack" aria-live="polite" id="trial-answer"></div></form>')
  const box=d.el.querySelector('#trial-answer')
  d.el.querySelector('form').onsubmit=e=>{
   e.preventDefault();busy(e.currentTarget.querySelector('button'),async()=>{
    box.textContent='正在搭配…'
    try{
     const r=await api('/api/services/ask',{question:d.el.querySelector('textarea').value})
     const source=r.assisted?'Claude · 店主':({disconnected:'未连接 Claude · 门店直答',paused:'Claude 已暂停 · 门店直答',unavailable:'Claude 暂不可用 · 门店直答',rejected:'推荐未通过核对 · 门店直答'})[r.source]||'门店直答'
     box.innerHTML='<b>'+esc(source)+'</b><p>'+esc(r.speech||r.message)+'</p>'
    }catch(err){box.textContent=err.message}
   })
  }
 }
 el.querySelector('#update-weather').onclick=e=>busy(e.currentTarget,async()=>{
  const {forecast:w}=await api('/api/ledger/weather',{})
  el.querySelector('#weather-result').textContent=(w?.source==='met'?'次日预报已获取 · '+w.day+'　'+w.lo+' 至 '+w.hi+' ℃':'暂时无法联网，可在备料页补充天气')
 })
}
async function archives(el,ctx){
 async function show(){
  const [a,h]=await Promise.all([api('/api/archives'),api('/api/history')])
  if(ctx.signal.aborted)return
  el.innerHTML='<div class="stack"><section class="panel stack"><div class="between"><h2>门店备份</h2><button class="btn" id="new-copy">'+icon('archive',17)+'立即备份</button></div>'+
  '<p class="note">保存在本店服务器，包含订单、账本、菜单、上传图、评价和宣传稿。恢复前会另存一份当前数据，不改账号、登录权限和服务密钥。</p>'+
  (a.list.length?'<div>'+a.list.map(b=>'<div class="entry-row" data-b="'+b.id+'"><div class="grow"><b>'+esc(new Date(b.at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}))+'</b><small class="ellip">北京时间</small></div><button class="btn ghost" data-act="restore">恢复</button><button class="btn warn" data-act="delete">移除</button></div>').join('')+'</div>':'<div class="empty">暂无门店备份</div>')+'</section>'+
  '<section class="panel stack"><div class="between"><h2>操作记录</h2><small>最近 200 条</small></div><div>'+h.list.map(i=>'<div class="audit-grid"><small>'+time(i.at,true)+'</small><b>'+esc(i.actor)+'</b><span>'+esc(i.action)+'</span><small class="detail">'+esc(i.detail)+'</small></div>').join('')+'</div></section></div>'
  el.querySelector('#new-copy').onclick=e=>busy(e.currentTarget,async()=>{await api('/api/archives',{action:'new'});await show();toast('门店已备份')})
  el.querySelectorAll('[data-act]').forEach(button=>button.onclick=()=>{
   const id=button.closest('[data-b]').dataset.b,action=button.dataset.act
   const d=modal(action==='restore'?'恢复这份备份':'移除这份备份','<form class="stack"><p>'+(action==='restore'?'当前业务记录会被这份备份替换，请先暂停接单并核对备份时间。':'这份备份将被永久删除。')+'</p>'+label('再次输入店主密码','<input type="password" name="confirm" autocomplete="current-password" required>')+'<button class="btn danger">'+(action==='restore'?'确认恢复':'确认移除')+'</button></form>')
   d.el.querySelector('form').onsubmit=e=>{
    e.preventDefault();const value=new FormData(e.target).get('confirm')
    busy(e.target.querySelector('button'),async()=>{await api('/api/archives',{id,action,confirm:value});d.close();await show();toast('操作完成')})
   }
  })
 }
 await show()
}
export const mount=(el,ctx)=>ctx.page==='archives'?archives(el,ctx):services(el,ctx)
