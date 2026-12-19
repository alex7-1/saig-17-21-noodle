import {api,url,esc,icon,time,cost,money,modal,toast,busy,events,field,label,picture,confirmBox} from './shared.js'
import {place,listenForTap,observe,ring,quiet,settings} from './announcer.js'
import {reportEntry} from './tuntun.js'
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)]
const tabs={
 home:['经营概览','layout-dashboard','', '首页'], orders:['收银订单','receipt-text','17','收银'],kitchen:['后厨出餐','chef-hat','17','后厨'],
 prep:['备料库存','package-plus','18','补料'],
 menu:['菜品管理','utensils','17','菜单'],images:['图片管理','images','17 · 20','图库'],codes:['门店扫码','qr-code','17','桌码'],
 ledger:['记账备料','notebook-pen','18','记账'],reviews:['外卖评价','messages-square','19','评价'],studio:['宣传工作台','palette','20','宣传'],members:['街坊复购','ticket','21','会员'],
 store:['门店设置','store','','设置'], people:['员工账号','users','','账号'],services:['服务连接','cable','','服务'],archives:['记录备份','archive','','记录']
}
const groups=[['营业',['home','orders','kitchen','prep','codes']],['门店',['menu','images','ledger','reviews','studio','members']],['管理',['store','people','services','archives']]]
const roles={owner:'店主',cashier:'收银',kitchen:'后厨',marketing:'运营',prep:'备料员'}
const routes={owner:Object.keys(tabs),cashier:['orders','codes'],kitchen:['kitchen'],marketing:['studio','images','menu'],prep:['prep']}
let state,visiblePage='',session,stream,dispose,abort,cycle=0,summaryTimer,prior,alive=true,tickerId=0,jump=null
function fieldError(e,target='#signin-alert'){const t=$(target);if(t)t.textContent=e.message}
const loginTemplate=(note)=>'<div class="login-card"><div class="between"><div class="brand"><img src="./mark.svg" alt="">'+esc(session.name)+'</div><span class="pill '+(session.demo?'amber':'')+'">'+(session.demo?'演练店':'门店')+'</span></div>'+note+'<a class="signin-note" href="./">返回顾客点餐页 →</a></div>'
function signin(claim='',error=''){
 const opening=!!claim&&session.setup
 const words=opening?'开通店主':'店主 / 员工登录'
 let autofill='current-password'
 if(opening)autofill='new-password'
 $('#workspace').hidden=true;$('#login').hidden=false
 $('#login').innerHTML=loginTemplate('<h1>'+words+'</h1><form class="stack" id="signin">'+
 label('账号',field('username',opening?'owner':'','placeholder="输入账号" maxlength="24" autocomplete="username" required autocapitalize="off"'))+
 label('密码','<input name="password" type="password" placeholder="'+(opening?'至少 10 位，含字母和数字':'输入密码')+'" autocomplete="'+autofill+'" required maxlength="96">')+
 (opening?label('再次输入','<input type="password" name="repeat" autocomplete="new-password" required>'):'')+
 '<p id="signin-alert" class="err" role="alert">'+esc(error)+'</p><button class="btn full">'+(opening?words:'登录后台')+icon('arrow-right',19)+'</button></form>'+
 (opening?'<p class="note">开通后用自己的账号和密码登录。请保管好密码。</p>':session.setup?'<p class="note">还未开通，请使用店主专用开通页。</p>':'<p class="note">员工忘记密码，可请店主重置。</p>'))
 $('#signin').onsubmit=ev=>{
  ev.preventDefault();const f=new FormData(ev.target)
  if(opening&&f.get('repeat')!==f.get('password'))return fieldError(Error('两次密码不一致'))
  const b=Object.fromEntries(f);delete b.repeat
  if(opening)b.claim=claim
  const button=ev.target.querySelector('button')
  busy(button,async()=>{
   try{await api(opening?'/api/setup':'/api/login',b);location.reload()}
   catch(e){fieldError(e)}
  })
 }
}
function logout(){
 quiet();prior=null;tickerId++;stream?.close();clearInterval(summaryTimer);document.querySelectorAll('dialog').forEach(d=>d.remove())
 location.replace(url('staff'))
}
window.__ttPeople=()=>state?.user?{key:'staff-'+state.user.id,load:look=>api('/api/ttlooks',{look})}:null
async function refresh(){
 state=await api('/api/manage')
 return state
}
function showSide(on=true){
 $('#workspace').classList.toggle('show-menu',on);$('#shade').hidden=!on
}
listenForTap()
function openOrder(route,target){
 jump=target
 if(visiblePage===route){
  showSide(false)
  window.dispatchEvent(new CustomEvent('locate-order',{detail:target}))
 }else go(route)
}
function alertUser(text,route,target=null){
 if(!target)ring()
 const el=$('#flash')
 el.innerHTML='<button>'+icon('bell-ring')+esc(text)+icon('chevron-right',17)+'</button><button class="dismiss" aria-label="关闭提醒">'+icon('x',19)+'</button>';el.hidden=false
 el.querySelector('.dismiss').onclick=()=>el.hidden=true
 el.querySelector('button').onclick=()=>{if(target)openOrder(route,target);else go(route);el.hidden=true}
 clearTimeout(el.t);el.t=setTimeout(()=>el.hidden=true,target?24000:12000)
}
function setLive(connected){alive=connected;const n=$('.status-line');if(n){n.classList.toggle('down',!alive);n.innerHTML='<i class="dot"></i><span>'+(alive?'实时同步':'重连中')+'</span>'}}
async function ticker(){
 if(!state||['marketing','prep'].includes(state.user.role))return
 try{
  const id=++tickerId
  const info=await api('/api/summary')
  if(id!==tickerId)return
  const incoming=info.incoming||[],last=prior?.lastId||0
  const newOnes=prior?incoming.filter(o=>o.id>last):[]
  info.lastId=Math.max(last,incoming[0]?.id||0)
  observe(incoming,newOnes,info.narration)
  if(newOnes.length){
   const head=newOnes[0]
   alertUser('新订单 · '+place(head)+(newOnes.length>1?' 等 '+newOnes.length+' 单':'')+(head.wait?' · 等补料':' · 去查看'),state.user.role==='cashier'?'orders':'kitchen',head)
  }else if(prior&&prior.supply?.waiting>0&&info.supply?.waiting===0){
   alertUser('等料单已备齐，请核对',state.user.role==='cashier'?'orders':'kitchen')
  }else if(prior&&state.user.role==='owner'&&info.supply?.first?.requested&&info.supply.first.requested!==prior.supply?.first?.requested){
   alertUser('后厨报缺 · '+info.supply.first.name+' '+info.supply.first.short+info.supply.first.unit,'ledger')
  }else if(prior&&info.reviews?.bad>prior.reviews?.bad)alertUser('新差评 · 请查看','reviews')
  else if(prior&&info.alerts?.length>prior.alerts?.length)alertUser('有新的出餐提醒','kitchen')
  prior=info
  const n=(info.fresh||0)+(info.reviews?.bad||0)+(info.alerts?.length||0)
  if($('#alerts'))$('#alerts').innerHTML=icon('bell',20)+(n?'<i>'+n+'</i>':'')
 }catch{}
}
function showAlerts(){
 if(!prior)return
 const a=modal('待办提醒','<div class="stack">'+[['新订单',prior.fresh,state.user.role==='cashier'?'orders':'kitchen'],['待处理差评',prior.reviews?.bad,'reviews'],['出餐提醒',prior.alerts?.length,'kitchen']].filter(i=>i[1]!==undefined).map(([s,n,k])=>'<button class="between check-summary" data-page="'+k+'"><b>'+s+'</b><span>'+n+' '+icon('chevron-right')+'</span></button>').join('')+'<button class="btn alt" id="audio-toggle"></button></div>')
 a.el.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{go(b.dataset.page);a.close()})
 const b=$('#audio-toggle')
 b.innerHTML=icon('volume-2')+'新单提醒'
 b.onclick=()=>{a.close();settings()}
 const pending=a.el.querySelector('[data-page="kitchen"],[data-page="orders"]')
 if(pending&&prior.incoming?.length)pending.onclick=()=>{a.close();openOrder(pending.dataset.page,prior.incoming[0])}
}
function profile(){
 const u=state.user,d=modal('我的账号','<div class="stack"><div class="access-line"><span class="avatar">'+esc(u.name.slice(0,1))+'</span><div class="grow"><b>'+esc(u.name)+'</b><small id="profile-login">'+(u.role==='owner'?'账号已隐藏':roles[u.role]+' · '+esc(u.username))+'</small></div>'+(u.role==='owner'?'<button class="btn ghost sm" id="show-login" aria-controls="profile-login" aria-expanded="false">查看账号</button>':'')+'</div><button class="btn alt" id="change-password">修改密码</button>'+(u.role==='owner'?'<button class="btn ghost" id="phone-access">手机登录码</button>':'')+'<button class="btn warn" id="sign-out">退出登录</button></div>')
 const reveal=d.el.querySelector('#show-login')
 if(reveal)reveal.onclick=()=>{
  const show=reveal.getAttribute('aria-expanded')!=='true'
  reveal.setAttribute('aria-expanded',String(show))
  reveal.textContent=show?'隐藏账号':'查看账号'
  d.el.querySelector('#profile-login').textContent=show?u.username:'账号已隐藏'
 }
 $('#sign-out').onclick=async()=>{await api('/api/logout',{});logout()}
 if($('#phone-access'))$('#phone-access').onclick=()=>{d.close();ticket(u)}
 $('#change-password').onclick=()=>{
  d.close()
  const m=modal('修改密码','<form class="stack">'+label('原密码','<input type="password" name="before" autocomplete="current-password" required>')+label('新密码','<input type="password" name="after" autocomplete="new-password" minlength="10" placeholder="10 位以上，含数字和非数字" required>')+'<button class="btn">保存</button></form>')
  m.el.querySelector('form').onsubmit=e=>{e.preventDefault();busy(e.target.querySelector('button'),async()=>{await api('/api/pass',Object.fromEntries(new FormData(e.target)));location.reload()})}
 }
}
async function ticket(u){
 try{
  const {qr,expires}=await api('/api/staff/'+u.id,{action:'ticket'})
  const d=modal('手机登录 · '+u.name,'<div class="stack"><div class="code-personal"><img alt="个人一次登录码" src="'+esc(qr)+'"></div><p class="note">仅本人扫码，2 分钟内可用一次。请勿转发。</p></div>')
  setTimeout(()=>d.close(),expires*1000)
 }catch(e){toast(e.message)}
}
function shell(page){
 const u=state.user,allowed=routes[u.role]
 const t=tabs[page]
 document.title=t[0]+' · '+state.store.name
 $('#sidebar').innerHTML='<div class="side-brand"><a class="brand" href="#'+allowed[0]+'"><img src="./mark.svg" alt="">'+esc(state.store.name)+'</a></div>'+
 groups.map(([group,pages])=>{
  const subset=pages.filter(tab=>allowed.includes(tab))
  return subset.length?'<section class="side-group"><small>'+group+'</small>'+subset.map(tab=>'<a class="rail-item '+(tab===page?'on':'')+'" href="#'+tab+'">'+icon(tabs[tab][1],19)+'<span>'+tabs[tab][0]+'</span><small>'+tabs[tab][2]+'</small></a>').join('')+'</section>':''
 }).join('')+'<footer class="rail-foot"><button data-profile><span class="avatar">'+esc(u.name.slice(0,1))+'</span><span class="grow">'+esc(u.name)+'<tt-companion hidden data-seat="self"></tt-companion><small>'+roles[u.role]+'</small></span>'+icon('settings',18)+'</button></footer>'
 $('#topline').innerHTML='<div class="page-name"><button class="icon-btn tiny" data-side aria-label="全部菜单">'+icon('menu')+'</button><h1>'+t[0]+'</h1>'+(t[2]?'<span class="serial">'+t[2]+' 号</span>':'')+'</div><div class="tools-line"><div class="status-line"></div>'+(state.demo?'<span class="pill amber">演练店</span>':'')+'<a href="./" class="btn ghost top-optional" target="_blank">'+icon('external-link',16)+'顾客点单</a>'+(u.role!=='marketing'?'<button class="icon-btn" id="alerts" aria-label="待办提醒">'+icon('bell')+'</button>':'')+'<button class="icon-btn" data-profile aria-label="我的账号">'+icon('user-round')+'</button></div>'
 if(u.role==='prep')$('#alerts')?.remove()
 reportEntry($('.tools-line'),u.role,page)
 setLive(alive)
 const quick=u.role==='owner'?['home','orders','kitchen','ledger']:allowed.slice(0,4)
 $('#quick').innerHTML=quick.map(k=>'<a href="#'+k+'" class="'+(k===page?'on':'')+'">'+icon(tabs[k][1],22)+tabs[k][3]+'</a>').join('')+
 '<button data-side class="'+(!quick.includes(page)?'on':'')+'">'+icon('layout-grid',21)+'更多</button>'
 $$('[data-side]').forEach(b=>b.onclick=()=>showSide())
 $$('[data-profile]').forEach(b=>b.onclick=()=>{showSide(false);profile()})
 $$('.rail-item').forEach(b=>b.onclick=()=>showSide(false))
 $('#shade').onclick=()=>showSide(false)
 if($('#alerts'))$('#alerts').onclick=showAlerts
 ticker()
}
let handoff
function go(tab,data){
 if(visiblePage===tab){showSide(false);return}
 handoff={tab,data}
 location.hash=tab
}
window.noodleLedgerDraft=async text=>{
 if(state?.user?.role!=='owner')throw Error('请由店主登录后记账。')
 handoff={tab:'ledger',data:{assistantText:text}}
 history.replaceState(null,'','#ledger')
 await navigate()
}
async function navigate(){
 const c=++cycle
 abort?.abort();if(typeof dispose==='function')dispose();dispose=undefined
 $$('dialog').forEach(d=>d.remove());abort=new AbortController()
 showSide(false)
 const signal=abort.signal
 try{
  await refresh()
  if(c!==cycle)return
  const pages=routes[state.user.role]
  const page=pages.includes(location.hash.slice(1))?location.hash.slice(1):pages[0]
  visiblePage=page
  if(location.hash!==('#'+page))history.replaceState(null,'','#'+page)
  shell(page);window.scrollTo(0,0)
  const frame=document.createElement('div');frame.id='module-'+page
  $('#content').replaceChildren(frame)
  const ctx={...state,go,openOrder,refresh,signal,ticket,roles,page,alertUser,from:handoff?.tab===page?handoff.data:null,takeJump:()=>{const j=jump;jump=null;return j}}
  handoff=null
  const name=['ledger','reviews','studio','members','prep'].includes(page)?page:page==='orders'||page==='kitchen'?'board':page==='home'?'dash':'manage'
  const mod=await import('./'+name+'.js')
  if(c!==cycle)return
  const clean=await mod.mount(frame,ctx)
  if(c!==cycle){if(typeof clean==='function')clean();return}
  dispose=clean
 }catch(e){
  if(c===cycle&&e.status!==401){
   $('#content').innerHTML='<div class="panel empty">'+icon('refresh-cw',32)+'<p>'+esc(e.message)+'</p><br><button id="retry" class="btn">重新加载</button></div>'
   $('#retry').onclick=navigate
  }
 }
}
async function begin(){
 session=await api('/api/session')
 let hash=location.hash
 if(hash.startsWith('#pass=')||hash.startsWith('#setup='))history.replaceState(null,'',location.pathname)
 if(hash.startsWith('#pass=')){
  try{session.user=(await api('/api/ticket',{ticket:hash.slice(6)})).user}
  catch(e){if(!session.user)return signin('',e.message);toast(e.message)}
 }
 if(!session.user)return signin(hash.startsWith('#setup=')?hash.slice(7):'')
 $('#login').hidden=true;$('#workspace').hidden=false
 window.addEventListener('session-ended',logout,{once:true})
 window.addEventListener('hashchange',navigate)
 window.addEventListener('change:access',async()=>{try{await refresh()}catch{logout()}})
 let scheduled
 for(const topic of ['orders','reviews','kitchen','ledger','supply'])window.addEventListener('change:'+topic,()=>{clearTimeout(scheduled);scheduled=setTimeout(ticker,120)})
 window.addEventListener('connected',()=>{setLive(true);ticker()})
 window.addEventListener('reconnecting',()=>setLive(false))
 window.addEventListener('keydown',e=>{if(e.key==='Escape')showSide(false)})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)ticker()})
 summaryTimer=setInterval(()=>{if(!document.hidden)ticker()},20000)
 await navigate()
 stream=events(true)
}
begin().catch(e=>{$('#login').innerHTML='<div class="panel stack"><p>'+esc(e.message)+'</p><button class="btn">重新连接</button></div>';$('#login button').onclick=()=>location.reload()})
