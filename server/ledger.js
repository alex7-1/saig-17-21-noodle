import { createHash } from 'node:crypto';
import { parseReceipt } from './ledger-parse.js';
import { receiving } from './receiving.js';
import { voicePath, voiceToText } from './ledger-voice.js';
import { dayAt, isoWeekStart, placeName, predict, fetchForecast, weatherWords } from './ledger-weather.js';

const schema = [
  'CREATE TABLE IF NOT EXISTS l_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS l_stock(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE,unit TEXT NOT NULL,balance INTEGER NOT NULL DEFAULT 0,warning INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS l_recipe(menuId INTEGER NOT NULL,stockId INTEGER NOT NULL REFERENCES l_stock(id),amount INTEGER NOT NULL,PRIMARY KEY(menuId,stockId))',
  'CREATE TABLE IF NOT EXISTS l_extra_recipe(menuId INTEGER NOT NULL,optionName TEXT NOT NULL,stockId INTEGER NOT NULL REFERENCES l_stock(id),amount INTEGER NOT NULL,PRIMARY KEY(menuId,optionName,stockId))',
  'CREATE TABLE IF NOT EXISTS l_entries(id INTEGER PRIMARY KEY,day TEXT NOT NULL,kind TEXT NOT NULL,item TEXT NOT NULL,menuId INTEGER,qty INTEGER NOT NULL,unit TEXT NOT NULL,cents INTEGER NOT NULL,source TEXT NOT NULL,orderId INTEGER,code TEXT,created TEXT NOT NULL,voided TEXT,original INTEGER,memo TEXT NOT NULL DEFAULT \'\')',
  'CREATE INDEX IF NOT EXISTS l_by_day ON l_entries(day,voided)',
  'CREATE INDEX IF NOT EXISTS l_by_order ON l_entries(orderId)',
  'CREATE UNIQUE INDEX IF NOT EXISTS l_one_paid ON l_entries(orderId) WHERE orderId IS NOT NULL AND kind=\'sale\'',
  'CREATE TABLE IF NOT EXISTS l_lines(id INTEGER PRIMARY KEY,entryId INTEGER NOT NULL REFERENCES l_entries(id),menuId INTEGER,name TEXT NOT NULL,qty INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS l_by_entry ON l_lines(entryId)',
  'CREATE TABLE IF NOT EXISTS l_extra_sales(id INTEGER PRIMARY KEY,entryId INTEGER NOT NULL REFERENCES l_entries(id),menuId INTEGER NOT NULL,optionName TEXT NOT NULL,qty INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS l_extra_entry ON l_extra_sales(entryId)',
  'CREATE TABLE IF NOT EXISTS l_made(orderId INTEGER PRIMARY KEY,created TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS l_cancelled(orderId INTEGER PRIMARY KEY,created TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS l_moves(id INTEGER PRIMARY KEY,stockId INTEGER NOT NULL REFERENCES l_stock(id),delta INTEGER NOT NULL,day TEXT NOT NULL,reason TEXT NOT NULL,entryId INTEGER,orderId INTEGER,created TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS l_move_entry ON l_moves(entryId)',
  'CREATE TABLE IF NOT EXISTS l_weather(city TEXT NOT NULL,day TEXT NOT NULL,kind TEXT NOT NULL,lo REAL,hi REAL,source TEXT NOT NULL,stamp INTEGER NOT NULL,expires INTEGER NOT NULL,PRIMARY KEY(city,day))',
  'CREATE TABLE IF NOT EXISTS l_requests(key TEXT PRIMARY KEY,digest TEXT NOT NULL,ids TEXT NOT NULL)'
];
const nouns = ['面条','鱼籽酱','牛肉','鸡蛋','黄瓜','香葱','莲藕','酸梅汤','豆皮','米酒'];
const defaultStock = [
  ['克',4200,2000], ['克',820,500], ['克',1500,1000],
  ['个',16,10], ['克',1400,800], ['克',200,120],
  ['克',900,500], ['毫升',3600,1500], ['份',14,8], ['毫升',1000,600]
];
const defaultRecipes = [
  ['鱼籽炸酱面',[[0,100],[1,28],[5,3]]],
  ['热干面',[[0,100],[5,3]]],
  ['牛肉面',[[0,120],[2,75],[5,3]]],
  ['蛋酒',[[3,1],[9,160]]],
  ['酸梅汤',[[7,280]]],
  ['藕汤',[[6,85]]],
  ['豆皮',[[8,1]]],
  ['拍黄瓜',[[4,180]]]
];
const unitTable = new Map([
  ['克',['克',1]], ['公斤',['克',1000]], ['斤',['克',500]], ['千克',['克',1000]], ['两',['克',50]],
  ['毫升',['毫升',1]], ['升',['毫升',1000]]
]);
const toBase=u=>unitTable.get(u)||[u,1];
const stamp=()=>new Date().toISOString();
const unscale=r=>({...r,qty:r.qty/1000});
const itemShape = r=>({...r,balance:r.balance/1000,warning:r.warning/1000});
const saleShape = r=>({...r,amount:r.amount/1000});
const isValidDay=d=>typeof d==='string'&&/^20\d{2}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&dayAt(d)===d;
const asMilli=n=>Math.round(n*1000);
const moneySummary = rows => {
  const stats={sales:0,refunds:0,expense:0,count:0};
  for (const r of rows) {
    if (r.voided) continue;
    if (r.kind==='sale') stats.sales+=r.cents;
    if (r.kind==='refund') stats.refunds+=r.cents;
    if (r.kind==='buy') stats.expense+=r.cents;
    stats.count++;
  }
  stats.income=stats.sales-stats.refunds;
  stats.net=stats.income-stats.expense;
  return stats;
};
export function install(ctx) {
  const {app,db,only,nowDay,fail,demo,menu,store,tx,notify,audit}=ctx;
  const owner=only('owner');
  const changed=()=>{notify('ledger');ctx.refreshSupply?.()};
  const get=(path,fn)=>app.get('/api/ledger'+path,owner,fn);
  const post=(path,fn)=>app.post('/api/ledger'+path,owner,fn);
  const sql=(s,...params)=>db.prepare(s).run(...params);
  const one=(s,...params)=>db.prepare(s).get(...params);
  const all=(s,...params)=>db.prepare(s).all(...params);
  schema.forEach(s=>db.exec(s));
  const dateInput=(d)=> {
    if (!isValidDay(d)||d>nowDay()) fail(400,'请选择今天或以前的日期');
    return d;
  };
  const amountInput=(n,allowNegative=false)=> {
    if(typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>1e8||(!allowNegative&&n<0)||Math.abs(n*1000-asMilli(n))>1e-4) fail(400,'数量最多保留三位小数');
    return asMilli(n);
  };
  const field=(v,max,label,optional=false)=>{
    const text=typeof v==='string'?v.trim():'';
    if ((!optional&&!text)||text.length>max||/[\x00-\x1f]/.test(text)) fail(400,'请检查'+label);
    return text;
  };
  const city=()=>placeName(store().city);
  const supplies=()=>all('SELECT * FROM l_stock ORDER BY id').map(itemShape);
  const recipes=()=>all('SELECT * FROM l_recipe ORDER BY menuId,stockId').map(saleShape);
  const extraRecipes=()=>all('SELECT * FROM l_extra_recipe ORDER BY menuId,optionName,stockId').map(saleShape);
  const registerRow=({day,kind,item,menuId=null,qty,unit,cents,source,orderId=null,code=null,created=stamp(),original=null,memo='',lines=null})=>{
    const entryId=Number(sql('INSERT INTO l_entries(day,kind,item,menuId,qty,unit,cents,source,orderId,code,created,original,memo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
      day,kind,item,menuId,asMilli(qty),unit,cents,source,orderId,code,created,original,memo).lastInsertRowid);
    if (kind==='sale') {
      for (const v of lines||[{id:menuId,name:item,qty}]) {
        sql('INSERT INTO l_lines(entryId,menuId,name,qty) VALUES(?,?,?,?)', entryId,v.id||null,v.name,asMilli(v.qty));
        for (const option of new Set(v.opts||[])) {
          if(v.id&&typeof option==='string')sql('INSERT INTO l_extra_sales(entryId,menuId,optionName,qty) VALUES(?,?,?,?)',entryId,v.id,option,asMilli(v.qty));
        }
      }
    }
    return entryId;
  };
  const saveWeather=w=>sql('INSERT OR REPLACE INTO l_weather(city,day,kind,lo,hi,source,stamp,expires) VALUES(?,?,?,?,?,?,?,?)',w.city,w.day,w.kind,w.lo??null,w.hi??null,w.source,w.stamp,w.expires);
  function seed() {
    if (one("SELECT 1 FROM l_meta WHERE key='installed'")) return;
    const initial=menu(), site=city();
    for (const [i,[unit,qty,warn]] of defaultStock.entries()) {
      sql('INSERT INTO l_stock(id,name,unit,balance,warning) VALUES(?,?,?,?,?)',i+1,nouns[i],unit,asMilli(demo?qty:0),asMilli(warn));
    }
    for (const [food,items] of defaultRecipes) {
      const dish=initial.find(d=>d.name===food);
      if (dish) for (const [stock,amt] of items) sql('INSERT INTO l_recipe(menuId,stockId,amount) VALUES(?,?,?)',dish.id,stock+1,asMilli(amt));
    }
    if (demo) {
      const start=nowDay();
      // Exactly thirty completed Chinese calendar days; do not pollute today's sales and stock.
      for(let i=0;i<30;i++){
        const day=dayAt(start,i-30);
        const kind=['sun','rain','cloud','sun','snow','cloud','rain','sun','cloud','sun'][i%10];
        saveWeather({day,kind,city:site,source:'demo',stamp:0,expires:0});
        const weatherFactor={rain:0.89,snow:0.79,sun:1.03,cloud:1}[kind];
        for(const [j,m] of [...initial].sort((a,b)=>a.id-b.id).slice(0,8).entries()){
          const qty=Math.max(1,Math.round(([42,28,15,12,19,10,11,9][j]+(i*13+j*7)%9-4)*weatherFactor));
          registerRow({day,kind:'sale',item:m.name,menuId:m.id,qty,unit:['碗','碗','碗','杯','杯','碗','份','份'][j],cents:m.price*qty,source:'demo',created:day+'T04:'+String(10+j)+':00.000Z'});
        }
        for(const [j,[name,qty,unit,cents]] of [['面条',8+i%3,'公斤',600],['牛肉',1+i%2,'公斤',5800],['鸡蛋',10+i%5,'个',90],['鱼籽酱',1+i%2,'公斤',4200]].entries()){
          registerRow({day,kind:'buy',item:name,qty,unit,cents:qty*cents,source:'demo',created:day+'T00:1'+j+':00.000Z'});
        }
      }
    }
    sql("INSERT INTO l_meta(key,value) VALUES('installed',?)",demo?'demo':'blank');
  }
  tx(seed);
  tx(()=>{
    if(one("SELECT 1 FROM l_meta WHERE key='extra-v1'"))return;
    for(const m of menu()){
      if(!['热干面','鱼籽炸酱面','牛肉面'].includes(m.name))continue;
      for(const [label,name,qty] of [['加面','面条',50],['加煎蛋','鸡蛋',1]]){
        if(!m.opts?.some(o=>o.name===label))continue;
        const stock=one('SELECT id FROM l_stock WHERE name=?',name);
        if(stock)sql('INSERT OR IGNORE INTO l_extra_recipe VALUES (?,?,?,?)',m.id,label,stock.id,asMilli(qty));
      }
    }
    sql("INSERT INTO l_meta(key,value) VALUES('extra-v1','1')");
  });
  function move(stockId,delta,reason,{entryId=null,orderId=null,day=nowDay()}={}) {
    if (!delta) return;
    sql('UPDATE l_stock SET balance=balance+? WHERE id=?',delta,stockId);
    return Number(sql('INSERT INTO l_moves(stockId,delta,day,reason,entryId,orderId,created) VALUES(?,?,?,?,?,?,?)',stockId,delta,day,reason,entryId,orderId,stamp()).lastInsertRowid);
  }
  function consume(items,ref) {
    for (const it of items) {
      if(!it.id) continue;
      for(const row of all('SELECT * FROM l_recipe WHERE menuId=?',it.id)){
        move(row.stockId,-Math.round(row.amount*it.qty),'出餐',ref);
      }
      for(const option of new Set(it.opts||[])){
        if(typeof option!=='string')continue;
        for(const row of all('SELECT * FROM l_extra_recipe WHERE menuId=? AND optionName=?',it.id,option)){
          move(row.stockId,-Math.round(row.amount*it.qty),'加料',ref);
        }
      }
    }
  }
  function onSale(order) {
    if(one("SELECT 1 FROM l_entries WHERE orderId=? AND kind='sale'",order.id)) return;
    const quantity=order.items.reduce((s,it)=>s+it.qty,0);
    return registerRow({day:nowDay(),kind:'sale',item:order.items.map(it=>it.name).join('、').slice(0,100),
      menuId:order.items.length===1?order.items[0].id:null,qty:quantity,unit:'份',cents:order.total,
      source:'order',orderId:order.id,code:String(order.code),lines:order.items});
  }
  function onRefund(order,deltaCents) {
    const paid=one("SELECT cents FROM l_entries WHERE orderId=? AND kind='sale'",order.id);
    const previous=one("SELECT COALESCE(SUM(cents),0) AS total FROM l_entries WHERE orderId=? AND kind='refund'",order.id).total;
    if(!paid||!Number.isSafeInteger(deltaCents)||deltaCents<=0||previous+deltaCents>paid.cents) fail(409,'退款金额与原单不符');
    if(previous+deltaCents===paid.cents&&!one('SELECT 1 FROM l_made WHERE orderId=?',order.id)){
      sql('INSERT OR IGNORE INTO l_cancelled(orderId,created) VALUES(?,?)',order.id,stamp());
    }
    return registerRow({day:nowDay(),kind:'refund',item:'订单退款',qty:1,unit:'笔',cents:deltaCents,source:'order',orderId:order.id,code:String(order.code)});
  }
  function onMade(order) {
    const inserted=sql('INSERT OR IGNORE INTO l_made(orderId,created) VALUES(?,?)',order.id,stamp());
    if(inserted.changes) consume(order.items,{orderId:order.id});
  }
  function summary() {
    const totals=one("SELECT COALESCE(SUM(CASE WHEN kind='sale' THEN cents WHEN kind='refund' THEN -cents ELSE 0 END),0) AS income,COALESCE(SUM(CASE WHEN kind='buy' THEN cents ELSE 0 END),0) AS expense FROM l_entries WHERE day=? AND voided IS NULL",nowDay());
    return {...totals,low:all('SELECT name FROM l_stock WHERE balance<=warning ORDER BY id').map(v=>v.name)};
  }
  function report(day){
    const first=isoWeekStart(day), last=dayAt(first,6);
    const totals=all("SELECT day,kind,SUM(cents) AS cents,COUNT(*) AS n FROM l_entries WHERE day BETWEEN ? AND ? AND voided IS NULL GROUP BY day,kind",first,last);
    const group=records=>({...moneySummary(records),count:records.reduce((s,r)=>s+r.n,0)});
    const days=Array.from({length:7},(_,i)=>{
      const day=dayAt(first,i);
      return {day,...group(totals.filter(x=>x.day===day))};
    });
    const dayRows=all("SELECT e.*,e.source NOT IN ('order','demo') AND NOT EXISTS(SELECT 1 FROM l_moves m WHERE m.entryId=e.id) AS skipStock FROM l_entries e WHERE e.day=? ORDER BY e.created DESC,e.id DESC",day)
      .map(r=>({...unscale(r),skipStock:Boolean(r.skipStock)}));
    const sales=all("SELECT l.name, SUM(l.qty)/1000.0 AS qty FROM l_lines l JOIN l_entries e ON e.id=l.entryId LEFT JOIN l_cancelled c ON c.orderId=e.orderId WHERE e.voided IS NULL AND c.orderId IS NULL AND e.day=? GROUP BY l.name ORDER BY qty DESC",day);
    const weekSales=all("SELECT l.name, SUM(l.qty)/1000.0 AS qty FROM l_lines l JOIN l_entries e ON e.id=l.entryId LEFT JOIN l_cancelled c ON c.orderId=e.orderId WHERE e.voided IS NULL AND c.orderId IS NULL AND e.day BETWEEN ? AND ? GROUP BY l.name ORDER BY qty DESC",first,last);
    return {day,first,last,days,rows:dayRows,sales,weekSales,daily:moneySummary(dayRows),weekly:group(totals)};
  }
  function forecastData(stock,recipeRows,extra,compare=false){
    const today=nowDay(), tomorrow=dayAt(today,1), start=dayAt(today,-28);
    const site=city();
    const forecast=one('SELECT * FROM l_weather WHERE city=? AND day=?',site,tomorrow)||null;
    const history=all("SELECT e.day,e.kind,l.menuId,sum(l.qty)/1000.0 AS qty FROM l_lines l JOIN l_entries e ON e.id=l.entryId LEFT JOIN l_cancelled c ON c.orderId=e.orderId WHERE e.day>=? AND e.day<=? AND e.voided IS NULL AND c.orderId IS NULL GROUP BY e.day,l.menuId",start,today);
    const optionHistory=all("SELECT e.day,x.menuId,x.optionName,sum(x.qty)/1000.0 AS qty FROM l_extra_sales x JOIN l_entries e ON e.id=x.entryId LEFT JOIN l_cancelled c ON c.orderId=e.orderId WHERE e.day BETWEEN ? AND ? AND e.voided IS NULL AND c.orderId IS NULL GROUP BY e.day,x.menuId,x.optionName",start,today);
    const weatherHistory=all('SELECT day,kind,source FROM l_weather WHERE city=? AND day>=? AND day<=?',site,start,today);
    return {...predict({today,menu:menu(),stock,recipes:recipeRows,history,weatherHistory,forecast,extra,optionHistory,compare}),city:site};
  }
  get('',(req,res)=>{
    const day=dateInput(req.query.day||nowDay());
    const stock=supplies(),recipeRows=recipes(),extra=extraRecipes();
    const snapshot=report(day);
    res.set('Cache-Control','private, no-store').json({today:nowDay(),demo:Boolean(demo),voice:Boolean(voicePath()),weatherWords,supply:ctx.plan?.().summary,
      ...snapshot,stock,recipes:recipeRows,extra,prep:forecastData(stock,recipeRows,extra,req.query.basis==='weather'),menu:menu().filter(m=>m.active!==false).map(({id,name,price,opts,soldout})=>({id,name,price,soldout:Boolean(soldout),options:(opts||[]).map(o=>o.name)}))});
  });
  get('/moves',(req,res)=>{
    const id=Number(req.query.id);
    if(!Number.isSafeInteger(id)||!one('SELECT 1 FROM l_stock WHERE id=?',id)) fail(404,'原料不存在');
    const changes=all('SELECT id,delta/1000.0 AS delta,day,reason,orderId,entryId FROM l_moves WHERE stockId=? ORDER BY id DESC LIMIT 100',id);
    res.set('Cache-Control','private, no-store').json({changes});
  });
  const duplicate=(r,ignoreId=null)=>{
    const rows=all('SELECT e.* FROM l_entries e LEFT JOIN l_cancelled c ON c.orderId=e.orderId WHERE e.day=? AND e.voided IS NULL AND c.orderId IS NULL AND e.kind=? ORDER BY e.id DESC',r.day,r.kind).map(unscale).filter(x=>x.id!==ignoreId);
    const matches=rows.filter(x=>{
      if(r.kind==='sale'&&r.cents===x.cents&&r.qty===x.qty) return true;
      if(x.item!==r.item&&(!x.menuId||x.menuId!==r.menuId)) return false;
      if(r.kind==='buy') return x.qty===r.qty&&x.unit===r.unit&&x.cents===r.cents;
      return x.qty===r.qty||x.cents===r.cents;
    }).slice(0,4);
    if(!matches.length&&r.kind==='sale'&&r.qty>0){
      const item=r.menuId||menu().find(m=>m.name===r.item)?.id;
      const orders=rows.filter(x=>x.source==='order');
      const amount=orders.reduce((n,x)=>n+x.cents,0);
      if(orders.length>1&&amount===r.cents){
        return [{source:'order',item:'当天已收 '+orders.length+' 单',cents:amount}];
      }
      if(item){
        const prior=one("SELECT COUNT(DISTINCT e.id) AS count, SUM(l.qty)/1000.0 AS qty FROM l_lines l JOIN l_entries e ON e.id=l.entryId LEFT JOIN l_cancelled c ON c.orderId=e.orderId WHERE e.day=? AND e.source='order' AND l.menuId=? AND e.voided IS NULL AND c.orderId IS NULL",r.day,item);
        if(prior.count>0&&prior.qty===r.qty) {
          return [{source:'order',item:r.item+' 已售 '+prior.qty+' 份',cents:null}];
        }
      }
    }
    return matches;
  };
  post('/parse',async(req,res)=>{
    const audio=req.body?.audio;
    const input=audio!==undefined?await voiceToText(audio,fail):field(req.body?.text,400,'内容');
    if(input.length>400) fail(400,'请分成几次说，每次最多 400 字');
    const rows=parseReceipt(input,menu(),supplies());
    if(!rows.length) fail(400,'请说清品名、数量和金额');
    if(rows.length>8)fail(400,'一次最多记八笔，请分开录入');
    const entries=rows.map(r=>{
      const day=dayAt(nowDay(),r.offset);
      return {...r,day,source:audio!==undefined?'voice':'text',duplicates:duplicate({...r,day})};
    });
    res.set('Cache-Control','private, no-store').json({text:input,entries});
  });
  function checkRow(v) {
    if(!v||!['sale','buy'].includes(v.kind)) fail(400,'请选择销售或进货');
    const day=dateInput(v.day),item=field(v.item,50,'品名'),unit=field(v.unit,8,'单位');
    if(!/^[\u4e00-\u9fa5A-Za-z]+$/.test(unit)) fail(400,'单位应为克、斤、碗等');
    const qty=amountInput(v.qty)/1000;
    if(qty<=0||qty>1000000) fail(400,'请输入有效数量');
    if(!Number.isSafeInteger(v.cents)||v.cents<1||v.cents>1000000000) fail(400,'请输入有效金额，最多两位小数');
    const target=v.kind==='sale'?menu().find(m=>m.name===item):null;
    const r={day,kind:v.kind,item,menuId:target?.id||null,qty,unit,cents:v.cents,
      source:['manual','voice','text'].includes(v.source)?v.source:'manual',memo:field(v.memo,100,'备注',true)};
    if(v.kind==='buy'){
      const st=one('SELECT * FROM l_stock WHERE name=?',item);
      if(st&&st.unit!==toBase(unit)[0]&&!v.skipStock) fail(409,'“'+item+'”按'+st.unit+'记库存。请换算单位或勾选仅记账');
    }
    return r;
  }
  function addEntry(r,skipStock=false) {
    const id=registerRow(r);
    if(skipStock) return id;
    if(r.kind==='buy') {
      const [base,factor]=toBase(r.unit);
      sql('INSERT OR IGNORE INTO l_stock(name,unit) VALUES(?,?)',r.item,base);
      const stockId=one('SELECT id FROM l_stock WHERE name=?',r.item).id;
      move(stockId,asMilli(r.qty*factor),'进货',{entryId:id,day:r.day});
    } else {
      consume([{id:r.menuId,qty:r.qty}],{entryId:id,day:r.day});
    }
    return id;
  }
  function voidEntry(id) {
    if(!Number.isSafeInteger(id)||id<1) fail(400,'请选择流水');
    const old=one('SELECT * FROM l_entries WHERE id=?',id);
    if(!old||old.voided) fail(409,'这笔流水已撤销或不存在');
    if(old.orderId!==null) fail(409,'关联订单请在订单页退款');
    sql('UPDATE l_entries SET voided=? WHERE id=?',stamp(),id);
    const moves=all('SELECT * FROM l_moves WHERE entryId=?',id);
    for(const m of moves){
      move(m.stockId,-m.delta,'撤销',{entryId:id,day:old.day});
    }
    return {...old,moves};
  }
  post('/entries',(req,res)=>{
    const body=req.body||{};
    if(!Array.isArray(body.entries)||!body.entries.length||body.entries.length>8) fail(400,'每次可记一至八笔');
    const key=field(body.key,90,'提交标记');
    if(!/^[a-zA-Z0-9_-]{8,90}$/.test(key))fail(400,'请刷新后再试');
    const digest=createHash('sha256').update(JSON.stringify({entries:body.entries,revises:body.revises})).digest('hex');
    const prior=one('SELECT * FROM l_requests WHERE key=?',key);
    if(prior) {
      if(prior.digest!==digest)fail(409,'这笔已提交，请刷新核对');
      return res.json({ids:JSON.parse(prior.ids),repeated:true});
    }
    const replaces=body.revises??null;
    if(replaces!==null&&(!Number.isSafeInteger(replaces)||body.entries.length!==1))fail(400,'一次只可更正一笔');
    const originallySkipped=replaces!==null&&!one('SELECT 1 FROM l_moves WHERE entryId=?',replaces);
    const skip=body.entries.map(r=>r?.skipStock===true||r?.skipStock===undefined&&originallySkipped);
    const checked=body.entries.map((r,i)=>checkRow({...r,skipStock:skip[i]}));
    if(body.allowDuplicate!==true){
      const conflict=checked.flatMap(r=>duplicate(r,replaces));
      if(conflict.length)return res.json({duplicates:conflict.slice(0,4)});
    }
    const ids=tx(()=>{
      const old=replaces!==null?voidEntry(replaces):null;
      const saved=checked.map((r,i)=>{
        if(old)r.original=old.id;
        if(old?.source==='demo')r.source='demo';
        // A price or memo correction must not re-cost old sales with today's recipe.
        if(!skip[i]&&old?.moves.length&&r.kind===old.kind&&r.item===old.item&&asMilli(r.qty)===old.qty&&r.unit===old.unit) {
          const id=registerRow({...r,menuId:old.menuId});
          for(const m of old.moves)move(m.stockId,m.delta,'更正',{entryId:id,day:r.day});
          return id;
        }
        return addEntry(r,skip[i]||old?.source==='demo');
      });
      sql('INSERT INTO l_requests(key,digest,ids) VALUES(?,?,?)',key,digest,JSON.stringify(saved));
      audit(req.user,old?'更正流水':'记录流水');
      return saved;
    });
    changed();
    res.json({ids});
  });
  post('/void',(req,res)=>{
    tx(()=>{voidEntry(req.body?.id);audit(req.user,'撤销流水');});
    changed();
    res.json({ok:true});
  });
  post('/replenish',(req,res)=>{
    const {id,stamp,confirmed,amount}=req.body;
    const qty=amountInput(amount);
    if(!qty||confirmed!==true||!Number.isSafeInteger(id))fail(400,'请确认实际补入量');
    const freed=tx(()=>{
      const before=ctx.plan().summary,need=before.missing.find(x=>x.id===id);
      if(!need||!stamp||stamp!==need.stamp)fail(409,'待做单或余量已变，请核对后再补料');
      move(id,qty,'店内补料');
      audit(req.user,'店内补料',need.name+' +'+amount+need.unit);
      return before.waiting-ctx.plan().summary.waiting;
    });
    changed();
    res.json({freed});
  });
  function countStock(v,user){
    const target=amountInput(v.balance), warning=amountInput(v.warning||0);
    const name=field(v.name,32,'原料名'), unit=field(v.unit,8,'库存单位');
    if(!/^[\u4e00-\u9fa5A-Za-z]+$/.test(unit)||toBase(unit)[1]!==1) fail(400,'库存请用克、毫升、个等基础单位');
      const existing=one('SELECT * FROM l_stock WHERE name=?',name);
      if(v.id && (!existing||existing.id!==v.id))fail(409,'原料已变更，请刷新后重试');
      if(!v.id&&existing)fail(409,'已有相同原料，请直接盘点');
      if(existing&&existing.unit!==unit)fail(409,'不能直接更改已有库存单位');
      if(existing&&asMilli(v.before)!==existing.balance)fail(409,'库存已变化，请刷新后重新盘点');
      const stockId=existing?.id??Number(sql('INSERT INTO l_stock(name,unit) VALUES(?,?)',name,unit).lastInsertRowid);
      move(stockId,target-(existing?.balance||0),'盘点');
      sql('UPDATE l_stock SET warning=? WHERE id=?',warning,stockId);
      audit(user,'盘点原料',name+' '+v.balance+unit);
      return stockId;
  }
  post('/stock',(req,res)=>{
    const id=tx(()=>countStock(req.body||{},req.user));
    changed();
    res.json({id});
  });
  post('/recipe',(req,res)=>{
    const {menuId,items}=req.body||{};
    const dish=menu().find(m=>m.id===menuId);
    if(!Number.isSafeInteger(menuId)||!dish)fail(400,'菜品不存在');
    const option=field(req.body?.option??'',60,'加料名',true);
    if(option&&!dish.opts?.some(o=>o.name===option))fail(409,'加料选项已变更，请刷新');
    if(!Array.isArray(items)||items.length>80)fail(400,'请核对配方');
    const seen=new Set();
    const clean=items.map(r=>{
      if(!Number.isSafeInteger(r?.stockId)||!one('SELECT 1 FROM l_stock WHERE id=?',r.stockId)||seen.has(r.stockId))fail(400,'原料重复或不存在');
      seen.add(r.stockId);
      const amount=amountInput(r.amount);
      if(amount<=0)fail(400,'请输入每份实际用量');
      return {id:r.stockId,amount};
    });
    tx(()=>{
      if(option){
        sql('DELETE FROM l_extra_recipe WHERE menuId=? AND optionName=?',menuId,option);
        for(const r of clean)sql('INSERT INTO l_extra_recipe(menuId,optionName,stockId,amount) VALUES(?,?,?,?)',menuId,option,r.id,r.amount);
      }else{
        sql('DELETE FROM l_recipe WHERE menuId=?',menuId);
        for(const r of clean)sql('INSERT INTO l_recipe(menuId,stockId,amount) VALUES(?,?,?)',menuId,r.id,r.amount);
      }
      audit(req.user,'调整配方');
    });
    changed();
    res.json({ok:true});
  });
  const failures=new Map();
  post('/weather',async(req,res)=>{
    const site=city(), day=dayAt(nowDay(),1);
    const last=one('SELECT * FROM l_weather WHERE city=? AND day=?',site,day);
    if(req.body?.kind){
      const kind=req.body.kind;
      if(typeof kind!=='string'||!Object.hasOwn(weatherWords,kind)) fail(400,'请选择天气');
      const row={city:site,day,kind,source:'manual',stamp:Date.now(),expires:0};
      saveWeather(row);
      return res.json({forecast:row});
    }
    if(last?.source==='met'&&last.expires>Date.now())return res.json({forecast:last,cached:true});
    const pendingKey=site+day;
    if((failures.get(pendingKey)||0)>Date.now())return res.json({forecast:last||null,error:'稍候重试，或填写天气'});
    try {
      const next=await fetchForecast(site,day);
      if(day!==dayAt(nowDay(),1)||city()!==site) return res.json({forecast:null,error:'门店或日期已变更，请刷新'});
      saveWeather(next);
      return res.json({forecast:next});
    } catch(err) {
      failures.set(pendingKey,Date.now()+60_000);
      return res.json({forecast:last||null,error:err?.message==='unmapped'?'暂未匹配城市，请填写明天天气':'天气暂不可用，可手动填写'});
    }
  });
  const receive=receiving(ctx,{one,sql,changed,supplies,toBase,amountInput,move,checkRow,addEntry,voidEntry});
  return {onSale,onRefund,onMade,summary,countStock,receive};
}
