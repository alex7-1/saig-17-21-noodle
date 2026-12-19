import {api,icon,esc,cost,money,picture,time,toast} from './shared.js'
import {overview} from './overview.js'
export async function mount(el,ctx){
 let last,seq=0
 el.innerHTML='<div class="counter-cover"></div><div class="main-col counter-body"></div><div class="dash counter-history"></div><footer class="app-footer"></footer>'
 const draw=overview(el,ctx)
 async function load(){
  const id=++seq
  const [s,d,r,k,shop,reviews]=await Promise.all([
   api('/api/summary'),api('/api/ledger'),api('/api/orders?active=1&size=60'),
   api('/api/orders?active=1&kitchen=1&size=60'),ctx.refresh(),
   api('/api/reviews?sentiment=bad&filter=pending&limit=1').catch(()=>null)
  ])
  if(id!==seq||ctx.signal.aborted)return
  const {store,menu}=shop
  const a=d.days,ranked=d.weekSales.slice(0,4),max=Math.max(100,...a.map(v=>v.income)),today=d.today
  const moneyStats=a.map((x,j)=>'<div class="col '+(x.day===today?'isToday':'')+'" title="'+esc(x.day+' '+money(x.income))+'"><strong>'+(x.day>today?'':cost(x.income))+'</strong><i style="height:'+Math.max(2,95*x.income/max)+'px"></i><small>'+('一二三四五六日'[j])+'</small></div>').join('')
  draw(s,d,k,shop,reviews?.items?.[0])
  el.querySelector('.app-footer').innerHTML='<span class="footer-brand">'+esc(store.name)+'</span>'+(ctx.demo?'<span class="demo-badge">演练店 · 模拟经营</span>':'')
  el.querySelector('.counter-history').innerHTML='<div class="counter-links">'+
   '<a href="#ledger">进货 '+money(s.ledger.expense)+'</a><a href="#orders">今日订单 '+s.count+' · 待结账 '+s.unpaid+'</a>'+
   '<a href="#kitchen">待接 '+s.fresh+' · 制作中 '+s.cooking+' · 待取 '+s.ready+'</a></div>'+
  '<div class="dash-grid"><section class="panel"><div class="between"><h2>进行中订单</h2><a class="smallbtn" href="#orders">全部订单 '+icon('chevron-right',15)+'</a></div>'+
  (r.list.length?r.list.slice(-6).reverse().map(o=>'<a href="#orders" class="dash-order"><span><b>'+esc(o.code.split('-')[1])+' · '+(o.kind==='pack'?'打包':esc(o.seat)+'桌')+'</b><small class="ellip">'+time(o.created)+'</small></span><span class="ellip">'+esc(o.items.map(x=>x.name+' × '+x.qty).join('、'))+'<small class="ellip">'+money(o.total)+'　'+(o.paid?'已结清':'待收款')+'</small></span><span class="pill '+(o.stage==='new'?'red':o.stage==='cooking'?'amber':'')+'">'+r.labels[o.stage]+'</span></a>').join(''):'<div class="empty">'+icon('chef-hat',44)+'暂无进行中的订单</div><div class="row"><a class="btn full alt" href="#kitchen">打开后厨看板 '+icon('arrow-right',18)+'</a></div>')+'</section>'+
  '<div class="stack"><section class="panel"><div class="between"><h2>本周实收</h2><a class="smallbtn" href="#ledger">账本 '+icon('chevron-right',16)+'</a></div><div class="spark">'+moneyStats+'</div><div class="between note"><span>'+esc(d.first||a[0].day)+' 起</span><strong>共 '+money(d.weekly.income)+'</strong></div></section>'+
  '<section class="panel stack"><div class="between"><h2>本周热销</h2><small>按销量</small></div>'+(ranked.map(i=>{
   const dish=menu.find(x=>x.name===i.name)
   return '<div class="rank-line">'+(dish?picture(dish.image,dish.name,dish.ai):'')+'<div class="grow"><div class="between"><b>'+esc(i.name)+'</b><span>'+esc(i.qty)+' 份</span></div><span class="track"><i style="display:block;width:'+Math.min(100,100*i.qty/Math.max(1,ranked[0].qty))+'%"></i></span></div></div>'
  }).join('')||'<div class="empty">结清首单后显示</div>')+'</section></div></div>'
 }
 await load()
 const later=()=>{clearTimeout(last);last=setTimeout(()=>{if(!ctx.signal.aborted)load().catch(e=>toast(e.message))},130)}
 for(const topic of ['orders','ledger','reviews','catalog','supply','availability'])window.addEventListener('change:'+topic,later,{signal:ctx.signal})
 const timer=setInterval(()=>{if(!document.hidden)later()},30000)
 return ()=>{clearTimeout(last);clearInterval(timer)}
}
