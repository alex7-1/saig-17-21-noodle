import {api,url,esc,icon,busy,modal,toast,confirmBox,cost,time,picture} from './shared.js'

const btn=(a,t,cls='alt',html='')=>'<button type="button" class="btn '+cls+'" data-mc="'+a+'" '+html+'>'+t+'</button>'
const calendar=(empty='先不填')=>'<select aria-label="生日月" class="mc-month"><option value="0">'+empty+'</option>'+Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' 月</option>').join('')+'</select>'
const stops=['初见','又见','熟客','知味','老友']
const title=n=>n?stops[Math.min(n-1,4)]:'街坊'
function face(c){
 const days=c.days||0,step=days?(days-1)%5+1:0
 return '<div class="mc-face"><div class="mc-engrave"><small>'+icon('soup',19)+' 江城 · 面馆护照</small>'+
  (c.joined?'<strong>'+c.balance+' <em>分</em></strong><div>'+title(days)+'　·　到店 '+days+' 天</div>':'<strong>街坊面卡</strong><div>这碗记下，下次照旧。</div>')+'</div>'+
  '<div class="mc-stamps" aria-label="累计到店 '+days+' 天">'+stops.map((x,i)=>'<span class="'+(step>i?'lit':'')+'">'+(step>i?icon('stamp',16):'')+(days>5?'第 '+(Math.floor((days-1)/5)*5+i+1)+' 天':x)+'</span>').join('')+'</div></div>'
}
function terms(c){
 return '<details class="mc-rules"><summary>积分和用券规则</summary><p>每单按实付整元积 1 分，不足 1 元的部分舍去。20 分可抵 2 元，菜品满 10 元可用。积分长期有效。</p><p>只登记生日月，一年可用一张 5 元券，生日当月菜品满 15 元可用。每单只能选一种优惠。下单锁定，收款核销。</p><p>撤单或全退归还优惠，生日券仍限原月。部分退款按剩余实付重算积分，已花的积分会冲回，可用余额可能暂时为负。</p><p>同一天多笔消费盖一枚章，按北京时间算。集章记录到店天数，不另送券。</p></details>'
}
function joinView(c){
 return face(c)+'<div class="mc-gifts"><div>'+icon('coins',22)+'<strong>1 元积 1 分</strong><small>20 分抵 2 元</small></div><div>'+icon('gift',22)+'<strong>生日减 5 元</strong><small>当月满 15 元</small></div></div>'+
 '<label class="between"><b>生日月 <small>选填</small></b>'+calendar()+'</label>'+
 '<div class="mc-join"><p class="note">入会自愿，不用手机号。本店记录面卡和消费，凭此浏览器使用。提醒默认关闭。</p>'+btn('join','一键入会','full big')+btn('browse','直接点餐','ghost full')+'</div>'+
 '<div class="between mc-bottom">'+terms(c)+btn('transfer','已有面卡','ghost sm')+'</div>'
}
function rewardView(c){
 const min=Math.max(0,20-c.balance),state=c.birthday,ex=c.expiry.slice(5).replace('-',' 月 ')+' 日止'
 const status={empty:'登记生日月可领',later:c.month+' 月自动领',paid:'今年已核销',hold:'已锁定在订单',ready:ex}[state]
 return '<div class="mc-vouchers"><div><small>生日券</small><strong>¥5 <em>满 15 元</em></strong><span>'+status+'</span></div><div><small>积分抵扣</small><strong>¥2 <em>满 10 元</em></strong><span>'+(min?'再攒 '+min+' 分':'可用 '+Math.floor(c.balance/20)+' 次')+'</span></div></div>'+
 (state==='empty'?'<div class="between">'+calendar('选生日月')+btn('birthday','登记生日月','alt')+'</div>':'')+
 (c.held?'<p class="note">'+c.held+' 分已锁定在待付订单</p>':'')+(c.balance<0?'<p class="note">退款冲回了已花积分，新消费会先补足差额。</p>':'')
}
function planView(c,alternate){
 const plan=alternate?c.tryNew:c.again
 if(!plan)return '<div class="mc-first"><b>下次来，点「老样子」</b><p class="note">收款后记下你选的菜和加料。</p>'+btn('browse','去点餐','full')+'</div>'
 const v=alternate?'这次试试 '+esc(plan.newDish)+' · 菜价不超上次 '+cost(plan.base):'上次点单 · '+plan.day.slice(5).replace('-',' 月 ')+' 日'
 return '<section class="mc-plate"><div class="mc-tabs">'+btn('again','老样子',alternate?'ghost':'','aria-pressed="'+!alternate+'"')+(c.tryNew?btn('alt','换个口味',alternate?'':'ghost','aria-pressed="'+!!alternate+'"'):'')+'</div><p class="note">'+v+'</p>'+
 plan.lines.map(i=>'<div class="mc-food">'+picture(i.image,i.name,i.ai)+'<div><b>'+esc(i.name)+' × '+i.qty+'</b><small>'+esc(i.opts.join('、')||'标准份')+'</small></div><b>'+cost(i.qty*i.price)+'</b></div>').join('')+
 (plan.changes?.length?'<div class="mc-warn">'+plan.changes.map(x=>esc(x)).join('<br>')+'</div>':'')+
 '<div class="mc-row">'+(plan.blocked?btn('browse','重新选菜',''):btn('add',cost(plan.total)+' 加餐袋',''))+btn('ideas',icon('wand-sparkles',16)+' 帮我搭','alt')+'</div></section>'
}
function notices(c){
 return '<div class="mc-notices"><div class="between"><b>'+icon('bell',18)+' 到店提醒</b>'+btn('opt',c.consent?'一键退订':'同意接收',c.consent?'ghost':'alt')+'</div><p class="note">'+(c.consent?'已订阅 · 仅限这张面卡，每 7 天最多一条。':'未订阅 · 只在面卡内收生日、积分、复售或回访提醒，每 7 天最多一条。')+'</p>'+
 (c.consent?c.messages.map(x=>'<article class="mc-letter"><div class="between"><b>'+esc(x.label)+'</b><small>'+time(x.at,true).slice(0,11)+'</small></div><p>'+esc(x.content)+'</p>'+(x.seen?'<small>已读</small>':btn('seen','知道了','ghost sm','data-msg="'+x.id+'"'))+'</article>').join('')+
 (c.watch?'<div class="between"><span>'+(c.watch.available?esc(c.watch.name)+' 可以点了':'等 '+esc(c.watch.name)+' 开卖')+'</span>'+btn('unwatch','取消关注','ghost sm')+'</div>':c.absent.length?'<div class="mc-row"><select aria-label="想等哪道菜" id="mc-dish">'+c.absent.map(i=>'<option value="'+i.id+'">'+esc(i.name)+'</option>').join('')+'</select>'+btn('watch','开卖提醒','alt')+'</div>':''):'')+'</div>'
}
function logView(c){
 if(!c.recent.length)return ''
 return '<details class="mc-rules"><summary>积分明细</summary>'+c.recent.map(r=>{
  const delta=r.phase==='void'?0:r.earned-r.spent
  return '<div class="between mc-entry"><div><b>'+time(r.created,true).slice(0,11)+'　'+esc(r.code.split('-')[1])+'</b><small>'+(r.phase==='void'?'已退回':r.phase==='hold'?'待结清':'实付 '+cost(r.total-r.refunded))+(r.offer?' · '+esc(c.terms[r.offer].name):'')+(r.refunded?' · 退 '+cost(r.refunded):'')+'</small></div><strong>'+(delta>0?'+':'')+delta+' 分</strong></div>'
 }).join('')+'<small>最近 12 笔 · 退款后按最新余额显示</small></details>'
}
export function lineReward(o){
 const m=o.loyalty
 if(!m)return ''
 const status=m.phase==='void'?'权益已退回':m.phase==='hold'?'收款后积分':'已积 '+m.earned+' 分'
 return '<div class="between mc-off"><span>'+esc(m.title||'街坊面卡')+' · '+status+'</span>'+(m.value?'<b>−'+cost(m.value)+'</b>':'')+'</div>'
}

export function pocket({dialog,cart,shop,total,add,ask,changed}){
 const entry=document.getElementById('member-open')
 let c={joined:false},loaded=false,offer='',seq=0,alt=false,sheet,fromBag=false,saving=false,interest=0
 const option=()=>c.offers?.find(r=>r.id===offer&&total()>=r.min)
 const payable=()=>total()-(option()?.save||0)
 const membership=()=>c.joined?{member:c.member,offer:option()?.id||''}:{}
 const close=()=>{sheet?.close();if(fromBag&&total())cart()}
 function badge(){
  entry.innerHTML=icon('ticket',19)+(c.joined?'我的面卡':'会员卡')+(c.messages?.some(x=>!x.seen)?'<i aria-label="有新提醒"></i>':'')
 }
 function store(v){
  if(v.member!==c.member)offer=''
  c=v;loaded=true
  if(!option())offer=''
  badge();changed()
 }
 async function refresh(redraw=false){
  if(saving)return
  const n=++seq
  try{
   const fresh=await api('/api/member')
   if(n!==seq||saving)return
   const differs=JSON.stringify(fresh)!==JSON.stringify(c)
   if(differs||!loaded)store(fresh)
   if(redraw&&sheet?.el.open&&differs)paint()
  }catch(e){if(sheet?.el.open)throw e}
 }
 function choose(){
  if(!total())return ''
  if(!c.joined)return '<div class="between mc-invite"><span>会员每元积 1 分</span>'+btn('bag','打开面卡','ghost sm')+'</div>'
  if(!option())offer=''
  const offers=c.offers||[]
  return '<div class="mc-apply"><div class="between"><b>'+icon('ticket-check',18)+' 街坊面卡</b>'+btn('bag',c.balance+' 分','ghost sm')+'</div>'+
  (offers.length?'<div class="mc-choices">'+offers.map(r=>'<button type="button" class="mc-choice" data-mc="use" data-use="'+r.id+'" aria-pressed="'+(offer===r.id)+'" '+(total()<r.min?'disabled':'')+'><span>'+esc(r.name)+' −'+cost(r.save)+'</span><small>'+(total()<r.min?'还差 '+cost(r.min-total()):offer===r.id?'已选 · 取消':r.points?'使用 20 分':'当月可用')+'</small></button>').join('')+'</div>':'')+
  '<div class="between note"><span>'+(option()?'原价 '+cost(total())+' · 已减 '+cost(option().save):offers.length?'每单可选一种优惠':'本单暂不用券')+'</span><span>预计积 '+Math.floor(payable()/100)+' 分</span></div></div>'
 }
 function paint(){
  if(!sheet?.el.open)return
  alt=!!(alt&&c.tryNew)
  const box=sheet.el.querySelector('.modal-body'),pos=sheet.el.scrollTop
  const headline=fromBag?'返回餐袋':'去点餐'
  box.innerHTML='<div class="mc-stack">'+(c.joined?face(c)+rewardView(c)+
   (fromBag?btn('browse',headline,'full'):planView(c,alt))+notices(c)+logView(c)+terms(c)+
   '<details class="mc-rules"><summary>面卡管理</summary><p>面卡凭证保存在这个浏览器。换机前请生成一次性换机码。清除浏览器数据可能无法找回面卡。</p><div class="between">'+btn('code','换台设备','alt')+btn('leave','退出会员','ghost')+'</div></details>':joinView(c))+'</div>'
  const dish=shop()?.menu?.find(x=>x.id===interest)
  if(dish){
   const wanted=c.watch?.id===interest
   const available=wanted?c.watch.available:!dish.wait&&!dish.soldout&&shop().store.open
   const status=available?'原料已备好，可以点了':wanted?'已关注，店主确认后在面卡查看提醒':!c.joined?'先自愿开卡，再单独选择是否接收提醒':!c.consent?'开启到店提醒后，可关注这道菜':c.watch?'取消原关注后，可换一道菜':'点“开卖提醒”关注这道菜'
   box.querySelector('.mc-stack').insertAdjacentHTML('afterbegin','<div class="wait-dish"><b>街坊管家 · '+esc(dish.name)+'</b><p>'+status+'</p></div>')
   if(c.joined)box.querySelector('.wait-dish').after(box.querySelector('.mc-notices'))
   if(available)box.querySelector('.wait-dish').insertAdjacentHTML('beforeend','<button class="btn sm alt" type="button" data-action="details" data-id="'+dish.id+'">现在点餐</button>')
   const options=box.querySelector('#mc-dish')
   if(options&&c.absent.some(x=>x.id===interest))options.value=String(interest)
  }
  sheet.el.scrollTop=pos
 }
 async function open(inBag=false,dishId=0){
  if(!shop())return
  interest=dishId
  fromBag=inBag;alt=false
  const d=dialog('街坊面卡','正在打开…','member')
  sheet=d;d.el.classList.add('mc-modal')
  d.el.addEventListener('click',ev=>{
   const b=ev.target.closest('[data-mc]');if(!b||b.disabled)return
   busy(b,()=>action(b,d))
  })
  try{await refresh();if(d.el.open)paint()}
  catch{if(d.el.open)d.el.querySelector('.modal-body').innerHTML=btn('retry','重新打开','full')}
 }
 async function update(path,body,msg){
  if(saving)return
  saving=true;seq++
  try{
   const {code,expires,...fresh}=await api(path,body)
   store(fresh);paint()
   if(msg)toast(msg)
   return code
  }catch(e){
   if(e.status===409){saving=false;await refresh(true).catch(()=>{})}
   throw e
  }finally{saving=false}
 }
 const act=(action,params={},msg)=>update('/api/member',{member:c.member,action,...params},msg)
 async function action(b,d){
  if(saving)return
  const month=Number(d.el.querySelector('.mc-month')?.value||0),key=b.dataset.mc
  switch(key){
   case 'join':await update('/api/member/join',{agree:true,month},'入会成功 · 提醒未开启');d.el.scrollTop=0;break
   case 'browse':close();break
   case 'retry':return open(fromBag)
   case 'birthday':
    if(!month)return toast('请先选生日月')
    if(await confirmBox('生日月登记为 '+month+' 月，保存后不能自行修改。','确认登记'))await act('birthday',{month},'已登记生日月')
    break
   case 'again':case 'alt':alt=key==='alt';paint();break
   case 'add':{
    const plan=alt?c.tryNew:c.again
    if(!plan||plan.blocked)return
    await refresh()
    const newer=alt?c.tryNew:c.again
    if(JSON.stringify(plan)!==JSON.stringify(newer)){paint();return toast('菜单有变化，请重新核对')}
    if(d.el.open)await add(plan,d)
    break
   }
   case 'ideas':{ 
    const limit=c.again?.total
    if(!limit)return
    return ask(false,'一个人，整单不超过 '+(limit/100)+' 元，想换个口味，帮我搭一餐')
   }
   case 'opt':return act('consent',{allow:!c.consent,proof:c.proof},c.consent?'已退订，到店提醒已停':'已同意，仅在面卡内接收')
   case 'seen':return act('read',{id:Number(b.dataset.msg)})
   case 'watch':return act('watch',{dish:Number(d.el.querySelector('#mc-dish').value)},'已关注开卖')
   case 'unwatch':return act('watch',{dish:0},'已取消关注')
   case 'leave':
    if(await confirmBox('退出将清除本机面卡、积分权益与订阅，消费账目保留，无法撤销。','确认退出'))await act('leave',{confirm:true},'已退出会员')
    break
   case 'code':{
    const code=await act('code')
    if(!code||!d.el.open)return
    const box=modal('换台设备','<div class="stack"><p>在新设备打开面卡，点「已有面卡」并输入下方换机码。成功后本机面卡失效，提醒关闭。</p><strong class="mc-code">'+esc(code.match(/.{4}/g).join(' '))+'</strong><p class="note">5 分钟内有效，仅可使用一次。请勿转发或截图给别人。</p><div class="row">'+btn('copy','复制','alt')+btn('revoke','作废','ghost')+'</div></div>')
    box.el.querySelector('[data-mc="copy"]').onclick=e=>busy(e.currentTarget,async()=>{await navigator.clipboard.writeText(code);toast('已复制，请妥善保管')})
    box.el.querySelector('[data-mc="revoke"]').onclick=e=>busy(e.currentTarget,async()=>{await act('revoke');box.close();toast('换机码已作废')})
    break
   }
   case 'transfer':{
    const box=modal('找回面卡','<form class="stack"><p>到原设备的「面卡管理」里点「换台设备」。</p><input aria-label="换机码" autocomplete="off" type="password" maxlength="30" placeholder="输入换机码" required><p class="note">转入后，原设备的面卡失效，到店提醒关闭。</p><button class="btn" type="submit">转入面卡</button></form>')
    box.el.querySelector('form').onsubmit=e=>{e.preventDefault();busy(e.currentTarget.querySelector('button'),async()=>{await update('/api/member/transfer',{code:box.el.querySelector('input').value});box.close();toast('转入成功')})}
    break
   }
  }
 }
 function bagClick(ev){
  const b=ev.target.closest('[data-mc]')
  if(!b||b.disabled)return
  if(b.dataset.mc==='bag')return open(true)
  if(b.dataset.mc==='use'){
   offer=b.dataset.use===offer?'':b.dataset.use;changed()
   document.querySelector('#mc-bag [data-use="'+b.dataset.use+'"]')?.focus({preventScroll:true})
  }
 }
 entry.onclick=()=>open();badge()
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh(true).catch(()=>{})})
 window.addEventListener('change:catalog',()=>refresh(true).catch(()=>{}))
 const interval=setInterval(()=>{if(!document.hidden&&c.joined&&!saving)refresh(true).catch(()=>{})},25000)
 window.addEventListener('pagehide',e=>{if(!e.persisted)clearInterval(interval)})
 return {refresh,open,payable,membership,choose,bagClick,clear:()=>{offer='';refresh().catch(()=>{})}}
}
