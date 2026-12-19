import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,listen,demoMenu} from './ledger.harness.mjs';
import {parseReceipt,cnNumber} from '../server/ledger-parse.js';
import {aggregateForecast,predict,placeName} from '../server/ledger-weather.js';
import {install} from '../server/ledger.js';

const sample={day:'2026-12-18',kind:'buy',item:'面条',unit:'公斤',qty:3.5,cents:2100,source:'voice'};
const order={id:817,code:'S-18',total:4000,items:[{id:1,name:'鱼籽炸酱面',qty:2,price:2000}]};
const storeTest=(name,fn,opts)=>test(name,async()=>{
  const h=harness(opts), {call,close}=await listen(h);
  try{await fn(h,call);}finally{close();}
});
storeTest('仅店主可读账、记账、识别语音、查库存和改天气',async(h,call)=>{
  for(const role of ['', 'kitchen','marketing','cashier']){
    await call('',undefined,role,403);await call('/moves?id=1',undefined,role,403);
    for(const op of ['parse','entries','void','stock','recipe','weather'])await call('/'+op,{},role,403);
  }
  assert.equal((await call()).daily.count,0);
  assert.deepEqual(h.audits,[]);
});
storeTest('30 天独立复算日报、周报和年末跨周',async(h,call)=>{
  const rows=h.db.prepare('SELECT day,kind,cents FROM l_entries WHERE source=?').all('demo');
  assert.equal(rows.length,360);
  const dates=new Set(rows.map(v=>v.day));
  assert.equal(dates.size,30);
  function independent(rows){
    let income=0,expense=0,refunds=0;
    for(const r of rows){
      if(r.kind==='sale')income+=r.cents;
      if(r.kind==='buy')expense+=r.cents;
      if(r.kind==='refund')refunds+=r.cents;
    }
    return {count:rows.length,sales:income,income:income-refunds,refunds,expense,net:income-expense-refunds};
  }
  for(const day of dates){
    const v=await call('?day='+day);
    const date=new Date(day+'T00:00:00Z');
    const dow=(date.getUTCDay()||7)-1;
    date.setUTCDate(date.getUTCDate()-dow);const monday=date.toISOString().slice(0,10);
    date.setUTCDate(date.getUTCDate()+6);const sunday=date.toISOString().slice(0,10);
    assert.equal(v.first,monday);
    assert.equal(v.last,sunday);
    assert.deepEqual(v.daily,independent(rows.filter(r=>r.day===day)));
    assert.deepEqual(v.weekly,independent(rows.filter(r=>r.day>=monday&&r.day<=sunday)));
    assert.equal(v.days.length,7);
  }
  h.setDay('2027-01-01');
  const s=await call();
  assert.equal(s.first,'2026-12-28');assert.equal(s.last,'2027-01-03');
  install(h.ctx);
  assert.equal(h.db.prepare('SELECT count(*) n FROM l_entries').get().n,360);
});
storeTest('空白门店不含模拟流水、模拟天气或虚构库存',async(h,call)=>{
  const view=await call();
  assert.equal(view.weekly.count,0);
  assert.ok(view.stock.every(s=>s.balance===0));
  assert.ok(view.prep.needs.every(s=>s.order===0));
  assert.equal(h.db.prepare('SELECT count(*) n FROM l_weather').get().n,0);
},{demo:false});
storeTest('新店当天销量立即用于次日建议，缺天气也能算清采购缺口',async(h,call)=>{
  h.hooks.onSale(order);
  const p=(await call()).prep;
  assert.equal(p.includeToday,true);
  assert.equal(p.recorded,1);
  assert.equal(p.demand[0].estimate,2);
  assert.equal(p.needs.find(s=>s.name==='面条').order,200);
},{demo:false});
storeTest('出餐只扣一次原料，结清只入一次账，退款按增量冲回且不超原单',async(h,call)=>{
  const before=(await call()).stock[0].balance;
  h.hooks.onMade(order);h.hooks.onMade(order);
  assert.equal((await call()).stock[0].balance,before-200);
  assert.equal(h.hooks.summary().income,0);
  h.hooks.onSale(order);h.hooks.onSale(order);
  assert.equal((await call()).daily.sales,4000);
  h.hooks.onRefund(order,2000);
  const report=await call();
  assert.equal(report.daily.income,2000);assert.equal(report.daily.refunds,2000);
  assert.equal(report.weekly.income,689500);
  assert.equal(h.hooks.summary().income,2000);
  assert.equal(report.sales[0].qty,2);
  assert.throws(()=>h.hooks.onRefund(order,2001));
  h.hooks.onRefund(order,2000);
  assert.equal(h.hooks.summary().income,0);
  await call('/void',{id:report.rows[0].id},'owner',409);
  assert.equal((await call()).stock[0].balance,before-200);
});
storeTest('出餐前已全额取消的订单不算销量或用料，保留收退款明细',async(h,call)=>{
  h.hooks.onSale(order);
  h.hooks.onRefund(order,order.total);
  const v=await call();
  assert.equal(v.stock[0].balance,4200);
  assert.equal(v.daily.income,0);
  assert.equal(v.daily.sales,4000);
  assert.deepEqual(v.sales,[]);
  h.setDay('2026-12-19');
  assert.equal((await call()).prep.recorded,6);
});
storeTest('重复点提交、店主口述同一已收订单、另记同价订单',async(h,call)=>{
  h.hooks.onSale(order);
  const {entries}=await call('/parse',{text:'刚才两碗面卖了四十'});
  assert.equal(entries.length,1);
  assert.equal(entries[0].cents,4000);
  assert.equal(entries[0].duplicates[0].code,order.code);
  const payload={entries:[{...entries[0],item:order.items[0].name}],key:'idem-test-voice'};
  const blocked=await call('/entries',payload);
  assert.equal(blocked.duplicates[0].orderId,order.id);
  assert.equal(h.hooks.summary().income,4000);
  const [first,second]=await Promise.all([call('/entries',{...payload,allowDuplicate:true}),call('/entries',{...payload,allowDuplicate:true})]);
  assert.deepEqual(first.ids,second.ids);
  assert.equal(h.hooks.summary().income,8000);
  await call('/entries',{...payload,entries:[sample]},'owner',409);
});
storeTest('3.5 公斤进货、21 元支出、库存变化、改错、撤回相互一致',async(h,call)=>{
  const s=(await call()).stock[0];
  const {ids}=await call('/entries',{entries:[sample],key:'case-buy-1'});
  const paid=await call();
  assert.equal(paid.stock[0].balance,s.balance+3500);
  assert.equal(paid.daily.expense,2100);
  assert.equal(paid.daily.net,-2100);
  const correction={...sample,unit:'斤',qty:6,cents:1800};
  const next=await call('/entries',{entries:[correction],key:'case-buy-2',revises:ids[0]});
  const fixed=await call();
  assert.equal(fixed.stock[0].balance,s.balance+3000);
  assert.equal(fixed.daily.count,1);
  assert.equal(fixed.daily.expense,1800);
  assert.ok(fixed.rows.find(r=>r.id===ids[0]).voided);
  await call('/void',{id:next.ids[0]});
  assert.equal((await call()).daily.expense,0);
  assert.equal((await call()).stock[0].balance,s.balance);
  await call('/void',{id:next.ids[0]},'owner',409);
  assert.equal((await call('/moves?id=1')).changes.length,4);
  assert.ok(h.alerts.every(a=>a==='ledger'));
  assert.ok(h.audits.every(a=>a[1]===''));
  assert.equal(JSON.stringify(h.audits).includes('面条'),false);
  const noStock={...sample,item:'鸡蛋',qty:2,unit:'斤',cents:1150};
  const receipt=await call('/entries',{key:'income-only',entries:[{...noStock,skipStock:true}]});
  assert.equal((await call()).rows.find(r=>r.id===receipt.ids[0]).skipStock,true);
  const updated=await call('/entries',{key:'income-only-fix',revises:receipt.ids[0],entries:[{...noStock,cents:1250}]});
  const after=await call();
  assert.equal(after.daily.expense,1250);
  assert.equal(after.stock.find(s=>s.name==='鸡蛋').balance,16);
  assert.equal(after.rows.find(r=>r.id===updated.ids[0]).skipStock,true);
  const dish={...sample,item:'热干面',kind:'sale',qty:2,unit:'碗',cents:1600};
  const sale=await call('/entries',{key:'recipe-at-sale',entries:[dish]});
  const stock=(await call()).stock;
  await call('/recipe',{menuId:2,items:[{stockId:1,amount:120}]});
  const paidFix=await call('/entries',{key:'recipe-at-fix',revises:sale.ids[0],entries:[{...dish,cents:1550}]});
  assert.deepEqual((await call()).stock,stock);
  await call('/void',{id:paidFix.ids[0]});
  assert.equal((await call()).stock[0].balance,s.balance);
});
storeTest('异常输入、套餐单位冲突、坏日期和静音不得写账',async(h,call)=>{
  for (const v of [{qty:-1},{qty:2.5555},{cents:0},{cents:2.2},{day:'2025-02-30'},{day:'2026-12-19'},{item:''},{kind:'refund'}]) {
    await call('/entries',{key:'bad-input',entries:[{...sample,...v}]},'owner',400);
  }
  await call('/entries',{key:'bad-input',entries:[{...sample,item:'鸡蛋',unit:'斤'}]},'owner',409);
  await call('?day=abc',undefined,'owner',400);
  if((await call()).voice) await call('/parse',{audio:Buffer.alloc(32000).toString('base64')},'owner',400);
  await call('/weather',{kind:'constructor'},'owner',400);
  assert.equal((await call()).daily.count,0);
});
storeTest('每份用量、盘点并发检查和不足提醒',async(h,call)=>{
  const s=(await call()).stock[0];
  await call('/stock',{...s,before:s.balance,balance:1000,warning:700});
  await call('/stock',{...s,before:s.balance,balance:200,warning:40},'owner',409);
  await call('/recipe',{menuId:1,items:[{stockId:1,amount:150},{stockId:1,amount:1}]},'owner',400);
  await call('/recipe',{menuId:1,items:[{stockId:1,amount:150}]});
  h.hooks.onMade(order);
  assert.equal((await call()).stock[0].balance,700);
  assert.ok(h.hooks.summary().low.includes('面条'));
  await call('/stock',{name:'芝麻酱',balance:55,unit:'克',warning:100});
  assert.ok(h.hooks.summary().low.includes('芝麻酱'));
});
storeTest('加面、加煎蛋独立配置用量；两份加料按实际出餐扣减，进入次日建议',async(h,call)=>{
  const extra={...order,total:4600,items:[{...order.items[0],price:2300,opts:['加面','加煎蛋']}]};
  const view=await call();
  assert.equal(view.extra.find(r=>r.menuId===1&&r.optionName==='加面').amount,50);
  await call('/recipe',{menuId:1,option:'加面',items:[{stockId:1,amount:55}]});
  await call('/recipe',{menuId:1,option:'不存在的配料',items:[]},'owner',409);
  h.hooks.onMade(extra);h.hooks.onSale(extra);
  const v=await call();
  assert.equal(v.stock[0].balance,view.stock[0].balance-310);
  assert.equal(v.stock.find(r=>r.name==='鸡蛋').balance,view.stock.find(r=>r.name==='鸡蛋').balance-2);
  assert.equal(v.prep.extras.length,2);
  assert.ok(v.prep.needs.find(n=>n.name==='面条').used.some(r=>r.name.endsWith('加面')&&r.amount===55));
});
storeTest('手填与缺失天气标识明确，天气突变能重新计算，采购后缺口归零',async(h,call)=>{
  const initial=await call();assert.equal(initial.prep.kind,'');
  await call('/weather',{kind:'sun'});
  const sunny=await call();
  assert.equal(sunny.prep.forecast.source,'manual');
  await call('/weather',{kind:'snow'});
  const snow=await call();
  assert.ok(snow.prep.demand[0].estimate<sunny.prep.demand[0].estimate);
  const noodles=snow.prep.needs.find(n=>n.name==='面条');
  assert.equal(noodles.required,noodles.used.reduce((n,u)=>n+u.count*u.amount,0));
  assert.equal(noodles.order,noodles.required-noodles.balance);
  await call('/entries',{key:'buy-exact',entries:[{...sample,qty:noodles.order,unit:'克'}]});
  assert.equal((await call()).prep.needs.find(n=>n.name==='面条').order,0);
  h.setCity('未登记城市');
  const a=await call('/weather',{});assert.equal(a.forecast,null);assert.ok(a.error);
});
test('天气取次日北京时间，拒绝缺时段数据',()=>{
  assert.equal(placeName('湖北省武汉市'),'武汉');
  const ts=Array.from({length:24},(_,i)=>({time:new Date(Date.parse('2026-12-18T16:00Z')+i*3600000).toISOString(),data:{instant:{details:{air_temperature:i-10}},next_1_hours:{summary:{symbol_code:i===12?'heavyrain':'clearsky_day'}}}}));
  assert.deepEqual(aggregateForecast({properties:{timeseries:ts}},'2026-12-19'),{day:'2026-12-19',kind:'rain',lo:-10,hi:13});
  assert.equal(aggregateForecast({properties:{timeseries:ts.slice(1,8)}},'2026-12-19'),null);
});
test('独立算例每份 100 克、45 碗、存 1 公斤、补 3.5 公斤',()=>{
  const history=Array.from({length:7},(_,i)=>({day:'2026-12-'+(11+i),kind:'sale',qty:50,menuId:1}));
  history.push({day:'2026-12-08',kind:'sale',qty:40,menuId:1},{day:'2026-12-09',kind:'sale',qty:40,menuId:1});
  const p=predict({today:'2026-12-18',menu:[demoMenu[0]],stock:[{id:1,balance:1000}],recipes:[{menuId:1,stockId:1,amount:100}],history,weatherHistory:[{day:'2026-12-08',kind:'rain'},{day:'2026-12-09',kind:'rain'}],forecast:{kind:'rain'}});
  assert.equal(p.demand[0].estimate,45);assert.equal(p.needs[0].required,4500);assert.equal(p.needs[0].order,3500);
});
test('选同天气只计算有销量的匹配日，和综合估算分开',()=>{
  const history=Array.from({length:7},(_,i)=>({day:'2026-12-'+(11+i),kind:'sale',qty:50,menuId:1}));
  history.push({day:'2026-12-08',kind:'sale',qty:44,menuId:1},{day:'2026-12-09',kind:'sale',qty:46,menuId:1});
  const source={today:'2026-12-18',menu:[demoMenu[0]],stock:[{id:1,balance:1000}],recipes:[{menuId:1,stockId:1,amount:100}],history,weatherHistory:['08','09','10'].map(n=>({day:'2026-12-'+n,kind:'rain'})),forecast:{kind:'rain'}};
  const p=predict({...source,compare:true});
  assert.equal(p.basis,'weather');assert.equal(p.matched.length,2);assert.equal(p.demand[0].daily,50);
  assert.equal(p.demand[0].estimate,45);assert.equal(p.needs[0].required,4500);assert.equal(p.needs[0].order,3500);
  assert.equal(predict(source).demand[0].estimate,48);
  assert.equal(predict({...source,compare:true,weatherHistory:[]}).basis,'fallback');
});
test('中文数、改口、菜单别名、单价、混合收支和未知品名',()=>{
  for(const [v,n] of [['两百五',250],['一百零二',102],['半',.5],['一万二千三百',12300],['二点一五',2.15],['3.5',3.5]])assert.equal(cnNumber(v),n);
  const parse=text=>parseReceipt(text,demoMenu);
  const r=parse('卖了十碗热干面，不对，是十一碗，每碗八块')[0];
  assert.deepEqual([r.kind,r.item,r.qty,r.cents],['sale','热干面',11,8800]);
  const mixed=parse('卖了四碗鱼子炸酱面共七十二元，又买了两斤牛肉花了六十元');
  assert.equal(mixed.length,2);assert.equal(mixed[0].item,'鱼籽炸酱面');assert.equal(mixed[1].cents,6000);
  assert.equal(parse('买了两斤冬瓜十块钱')[0].item,'冬瓜');
  assert.equal(parse('买了两斤黄瓜，十元零五分')[0].cents,1005);
  assert.equal(parse('买了三个鸡蛋，八毛钱一个')[0].cents,240);
  assert.equal(parse('买了三个鸡蛋，每个八毛五分')[0].cents,255);
  assert.equal(parse('面条买了两公斤，每斤三元')[0].cents,1200);
  assert.equal(parse('进了两斤牛肉，每斤三十二块五毛五分')[0].cents,6510);
  assert.equal(parse('卖了热干面十一碗收八十八元')[0].cents,8800);
  assert.ok(parse('计划买两斤牛肉，每斤三十元')[0].flags.includes('需核实再记'));
});
test('一口气报多个品名、数量、合计与单位换序',()=>{
  const parse=text=>parseReceipt(text,demoMenu);
  const rows=parse('今天卖了三碗热干面和两碗牛肉面，一共六十八元');
  assert.deepEqual(rows.map(r=>[r.item,r.qty,r.cents]),[['热干面',3,2400],['牛肉面',2,4400]]);
  assert.equal(parse('昨天，进了五斤黄瓜，三元一斤')[0].cents,1500);
  assert.equal(parse('昨天，进了五斤黄瓜，三元一斤')[0].offset,-1);
  assert.equal(parse('进货，买了二十个鸡蛋，共十八元').length,1);
  const both=parse('卖了热干面三碗，又进了面条十公斤，花了六十元');
  assert.deepEqual(both.map(r=>[r.kind,r.item,r.qty,r.cents]),[['sale','热干面',3,2400],['buy','面条',10,6000]]);
});
storeTest('汇报全天收入时可发现多张订单已入账',async(h,call)=>{
  h.hooks.onSale(order);
  h.hooks.onSale({...order,id:818,code:'S-19'});
  const {entries}=await call('/parse',{text:'今天卖了四碗鱼籽炸酱面收八十元'});
  assert.equal(entries[0].duplicates[0].cents,8000);
  assert.equal(h.hooks.summary().income,8000);
});
