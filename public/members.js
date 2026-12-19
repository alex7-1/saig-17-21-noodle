import {api,icon,esc,time,money,cost,modal,toast,busy,confirmBox} from './shared.js'
import {consultHere} from './shift.js'
import {actionMark} from './action-marks.js'
const btn=(action,text,classes='ghost sm',extra='')=>'<button type="button" class="btn '+classes+'" data-mem="'+action+'" '+extra+'>'+actionMark(action)+text+'</button>'
const date=s=>s.slice(5).replace('-','.')
const pct=r=>r.rate===null?'—':r.rate+'%'
const link=(target,text)=>'<a class="btn ghost sm" href="#'+target+'">'+text+icon('arrow-up-right',15)+'</a>'
function graph(r){
 const all=r.trend,w=550,h=115,pad=14,max=Math.max(1,...all.map(i=>i.heads))
 const x=i=>pad+i*(w-2*pad)/(all.length-1)
 const y=v=>h-12-v*(h-26)/max
 const line=(name,color)=>'<polyline points="'+all.map((v,i)=>x(i)+','+y(v[name])).join(' ')+'" stroke="'+color+'" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linejoin="round" fill="none"/>'+
  all.map((v,i)=>v[name]?'<circle fill="'+color+'" stroke="#fff" stroke-width="1.8" cx="'+x(i)+'" cy="'+y(v[name])+'" r="4.3"><title>'+v.day+' 付款 '+v.heads+' 人，复购 '+v.back+' 人</title></circle>':'').join('')
 return '<div class="mr-graph">'+
 '<div class="between"><b>每日到店</b><div class="mr-key"><span>消费人数</span><span>复购人数</span></div></div>'+
 (r.buyers?'<svg class="mr-plot" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="每日消费人数和复购人数，最高 '+max+' 人">'+
  [0,.5,1].map(n=>'<line x1="'+pad+'" x2="'+(w-pad)+'" y1="'+y(max*n)+'" y2="'+y(max*n)+'" stroke="#d7e3da" stroke-dasharray="4 5"/>').join('')+
  line('heads','#1b7355')+line('back','#c0562c')+'</svg><div class="between note"><span>'+date(r.start)+'</span><span>最高 '+max+' 人</span><span>'+date(r.end)+'</span></div>':'<div class="mr-empty">'+icon('calendar-days',22)+'本期还没有会员实付</div>')+'</div>'
}
function overview(r){
 const val=(name,v,s)=>'<div><small>'+name+'</small><strong>'+v+'</strong><span>'+s+'</span></div>'
 return '<section class="mr-overview"><div class="mr-lead"><div class="between"><b>会员复购率</b><small>'+date(r.start)+' — '+date(r.end)+'</small></div><strong>'+pct(r)+'</strong><p>'+(r.buyers?'消费 '+r.buyers+' 人，'+r.back+' 人跨天再来':'等待首笔会员收款')+'</p>'+
 btn('detail','看计算依据 '+icon('arrow-right',16),'sun sm')+'</div>'+graph(r)+'</section>'+
 '<div class="mr-stats">'+val('会员实收',cost(r.income),r.paid+' 笔 · 已扣退款')+val('复购实收',cost(r.repeatIncome),'从第二个消费日起')+
 val('优惠合计',cost(r.discount),'生日 '+r.birthday+' 次 · 积分 '+r.points+' 次')+val('本期积分',r.earned+' 分','抵扣用掉 '+r.used+' 分')+'</div>'
}
function rationale(r){
 const d=modal('复购怎么算','<section class="stack mr-reason">'+
  '<div class="mr-math"><small>'+ (r.sample?'模拟样本':'本店记录')+' · '+r.start+' 至 '+r.end+'</small><h2>'+r.back+' 人 ÷ '+r.buyers+' 人'+(r.buyers?' = '+pct(r):' · 暂无数据')+'</h2><p>同一面卡在不同日期有实付，算复购。同日多单只算一天。北京时间，含今天。</p></div>'+
  '<p class="note">只计会员实付余额大于零的订单。取消、未付、全额退款、非会员和区间外的订单均不计。部分退款按实付余额统计。表中编号仅用于本次查看。</p>'+
  '<div class="mr-tabs">'+btn('everyone','全部 '+r.buyers,'alt sm')+btn('returning','复购 '+r.back,'ghost sm')+btn('daily','按天看','ghost sm')+'</div><div id="mr-data"></div></section>')
 const target=d.el.querySelector('#mr-data')
 let limit=50,which='everyone'
 function paint(){
  const daily=which==='daily',rows=daily?r.trend.slice().reverse():r.list.filter(x=>which==='everyone'||x.visits>1)
  target.innerHTML=rows.slice(0,limit).map(x=>daily?'<div class="mr-detail"><b>'+x.day+'</b><span>消费 '+x.heads+' 人</span><strong>复购 '+x.back+' 人</strong></div>':
   '<div class="mr-detail"><div><b>'+x.label+'</b><small>'+x.orders+' 单 · '+money(x.net)+'</small></div><span>'+x.days.map(date).join('、')+'</span><strong class="'+(x.visits>1?'mr-accent':'')+'">'+x.visits+' 天</strong></div>').join('')+(rows.length>limit?btn('more','再看 50 行','ghost full'):'')+(!rows.length?'<p class="note">还没有符合条件的记录。</p>':'')
  d.el.querySelectorAll('.mr-tabs button').forEach(b=>b.className='btn sm '+(b.dataset.mem===which?'alt':'ghost'))
 }
 d.el.addEventListener('click',e=>{const key=e.target.closest('[data-mem]')?.dataset.mem
  if(!key)return
  if(key==='more')limit+=50;else{which=key;limit=50}
  paint()
 });paint()
}
function waitingList(r){
 const {interest,waiting,summary,open}=r.batch
 const eligible=summary.find(i=>i.id==='back').count
 const poster=r.crew.leaders.find(l=>l.id==='poster'&&l.hero)
 const held=interest.some(i=>i.held)
 const text=!open?'休息中，暂停邀请。':waiting?waiting+' 单在等补料，先顾好排队的客人。':held?'先留足待做单，等有余量再提醒。':eligible?'有 '+eligible+' 张面卡可收到开卖提醒。':'开卖提醒只发给主动关注这道菜的街坊。'
 return '<div class="sh-standby"><div class="between"><h3>'+icon('ticket',19)+' 街坊管家 · 等开卖</h3>'+
  btn('advice','问店长','ghost sm')+'</div><p>'+text+'</p>'+
  (waiting?btn('waiting','看等料单','ghost sm'):eligible?btn('preview','看开卖提醒','alt sm'):'')+
  interest.map(x=>'<div class="sh-interest"><b>'+esc(x.name)+'</b><span>'+x.watching+' 张关注</span><span class="pill '+(x.held?'amber':'')+'">'+(x.held?x.wait?'等补料':'暂停':'可供应')+'</span></div>').join('')+
  (held?'<small>等料期间暂停相应的开卖提醒，补齐后仍由店主确认。</small>':'')+
  (poster&&!waiting?btn('hero','带菜制图 '+icon('arrow-right',15),'alt sm','data-hero="'+poster.hero+'"'):'')+'</div>'
}
function ranking(r){
 return '<section class="panel mr-ranking"><div class="between"><h2>常回头的菜</h2><small>跨天复点 / 买过</small></div>'+
 (r.ranking.map(d=>'<div class="between mr-rank"><span>'+esc(d.name)+(!r.sample&&!d.available?' · 暂停':'')+'</span><b>'+d.back+' / '+d.buyers+' 人</b></div>').join('')||'<p class="note">有了会员实付，就能看到回头点了哪些菜。</p>')+'</section>'
}
function inbox(r){
 const b=r.batch
 if(!b)return '<aside class="panel mr-sample"><h2>试算说明</h2><p>30 天样本含同日分单、全退、部分退、未支付、撤单、非会员和窗口外订单。</p><p>预期 5 人消费，2 人复购，复购率 40%。不会计入本店账目，也不能发提醒。</p>'+btn('real','回到本店','alt')+'</aside>'
 return '<section id="mr-inbox" class="panel mr-contact"><div class="between"><h2>到店提醒</h2><span class="pill">'+b.subscribed+' 张已订阅</span></div>'+
 '<div class="mr-summary"><div><strong>'+b.members+'</strong><span>有效面卡</span></div><div><strong>'+b.eligible+'</strong><span>现在可发</span></div><div><strong>'+b.sent+'</strong><span>近 7 天已发</span></div></div>'+
 '<div class="mr-rule">'+b.summary.map(x=>'<div class="between"><span>'+x.label+'</span><b>'+x.count+' 张</b></div>').join('')+'</div>'+
 '<p class="note">'+(b.open?'仅发到顾客同意的面卡。每 7 天最多一条，退订立即停。':'店铺暂停接单，暂不发送。')+'</p>'+btn('preview','预览提醒','full')+'</section>'
}

export async function mount(el,ctx){
 let span=30,r,seq=0,dialog,timer
 const safe=fn=>async(...args)=>{try{await fn(...args)}catch(e){if(!ctx.signal.aborted)toast(e.message)}}
 function draw(){
  el.innerHTML='<div class="mr">'+waitingList(r)+'<div class="mr-filter between"><b>本店记录</b><div class="mr-tabs">'+[7,30,90].map(n=>btn('span','近 '+n+' 天',span===n?'alt sm':'ghost sm','data-span="'+n+'"')).join('')+btn('reload',icon('refresh-cw',15),'ghost sm','aria-label="刷新复购"')+'</div></div>'+
   overview(r)+'<div class="mr-columns">'+inbox(r)+ranking(r)+'</div></div>'
 }
 async function load(){
  const n=++seq
  const fresh=await api('/api/members/report?span='+span)
  if(ctx.signal.aborted||n!==seq)return
  if(dialog?.el.open&&r?.batch.stamp!==fresh.batch.stamp){dialog.close();toast('提醒条件已变，请重新预览')}
  r=fresh;draw()
 }
 function preview(batch){
  const d=modal('到店提醒预览','<div class="stack"><div class="mr-math"><b>仅发到 '+batch.eligible+' 张已订阅面卡</b><p>每张面卡只取第一条符合的提醒。退订、生效条件变化或重复发送时重新核对。</p></div>'+
  batch.summary.map(x=>'<div class="mr-preview"><div class="between"><b>'+x.label+'</b><span>'+x.count+' 张</span></div><p>'+esc(x.content)+'</p>'+(x.id==='back'?'<small>发送时带上顾客关注的菜名。</small>':'')+'</div>').join('')+
  btn('send',batch.eligible?'确认发到面卡':'暂时无人可发','full',batch.eligible?'':'disabled')+'</div>')
  dialog=d
  d.el.querySelector('[data-mem="send"]').onclick=e=>busy(e.currentTarget,async()=>{
   if(ctx.signal.aborted||!d.el.open||r.sample)return
   try{
    const v=await api('/api/members/send',{stamp:batch.stamp,confirm:true,channel:'card'})
    d.close();toast('已放入 '+v.sent+' 张面卡')
   }catch(e){d.close();toast(e.message)}
   await load()
  })
 }
 el.addEventListener('click',e=>{
  const b=e.target.closest('[data-mem]')
  if(!b||!r)return
  busy(b,async()=>{
   switch(b.dataset.mem){
    case 'span':span=+b.dataset.span;break
    case 'detail':return rationale(r)
    case 'hero':
     if(r.sample)return
     const hero=+b.dataset.hero,stamp=r.crew.stamp
     await load()
     if(ctx.signal.aborted||r.crew.stamp!==stamp||!r.crew.leaders.some(x=>x.hero===hero))return toast('店况有变化，请重新核对')
     sessionStorage.setItem('mc-handoff',JSON.stringify({hero:+b.dataset.hero,at:Date.now()}))
     return ctx.go('studio')
    case 'inbox':return el.querySelector('#mr-inbox')?.scrollIntoView({block:'center',behavior:'smooth'})
    case 'preview':if(r.batch)preview(r.batch);return
    case 'advice':return consultHere(ctx,r.span)
    case 'waiting':return ctx.go('kitchen',{prep:'wait'})
   }
   await load()
  })
 },{signal:ctx.signal})
 const update=()=>{clearTimeout(timer);timer=setTimeout(safe(load),400)}
 for(const topic of ['orders','catalog','members','ledger','reviews'])window.addEventListener('change:'+topic,update,{signal:ctx.signal})
 await load()
 const interval=setInterval(()=>{if(!document.hidden&&!ctx.signal.aborted)update()},60000)
 return ()=>{clearInterval(interval);clearTimeout(timer);dialog?.close()}
}
