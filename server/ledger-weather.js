// City centres only. The weather service never receives an account, receipt, street or recording.
const centres = Object.freeze({
  武汉:[30.59,114.31], 黄石:[30.20,115.04], 襄阳:[32.01,112.12], 宜昌:[30.69,111.29],
  孝感:[30.92,113.92], 荆州:[30.34,112.24], 十堰:[32.63,110.80], 黄冈:[30.45,114.87],
  咸宁:[29.84,114.32], 荆门:[31.04,112.20], 鄂州:[30.39,114.89], 随州:[31.69,113.38],
  仙桃:[30.36,113.45], 潜江:[30.42,112.90], 恩施:[30.27,109.48], 天门:[30.66,113.17],
  北京:[39.90,116.40], 上海:[31.23,121.47], 天津:[39.08,117.20], 重庆:[29.56,106.55],
  广州:[23.13,113.26], 深圳:[22.54,114.06], 杭州:[30.25,120.16], 宁波:[29.87,121.55],
  南京:[32.06,118.80], 苏州:[31.30,120.59], 无锡:[31.49,120.31], 南通:[31.98,120.89],
  成都:[30.57,104.07], 长沙:[28.23,112.94], 南昌:[28.68,115.86], 郑州:[34.75,113.63],
  合肥:[31.82,117.23], 福州:[26.08,119.30], 厦门:[24.48,118.09], 西安:[34.26,108.94],
  沈阳:[41.81,123.43], 济南:[36.65,117.12], 青岛:[36.07,120.38], 昆明:[25.04,102.72],
  石家庄:[38.04,114.51], 太原:[37.87,112.55], 哈尔滨:[45.75,126.63], 长春:[43.82,125.32],
  大连:[38.92,121.62], 贵阳:[26.65,106.63], 南宁:[22.82,108.37], 海口:[20.04,110.33],
  呼和浩特:[40.84,111.75], 兰州:[36.06,103.83], 银川:[38.49,106.23], 西宁:[36.62,101.78],
  乌鲁木齐:[43.83,87.62], 拉萨:[29.65,91.13], 珠海:[22.27,113.58], 东莞:[23.02,113.75],
  佛山:[23.02,113.12], 香港:[22.32,114.17], 澳门:[22.20,113.55], 台北:[25.03,121.57]
});
export const dayAt = (day, delta=0) => new Date(Date.parse(day+'T00:00:00Z')+delta*86400000).toISOString().slice(0,10);
export const isoWeekStart = day => dayAt(day,-((new Date(day+'T00:00:00Z').getUTCDay()+6)%7));
export const weatherWords = {sun:'晴',cloud:'多云',rain:'有雨',snow:'有雪',hot:'高温'};
export function placeName(raw) {
  return String(raw||'').trim().replace(/^.+省/,'').replace(/市.*$/,'').slice(0,24);
}
export function aggregateForecast(data,day) {
  const times=data?.properties?.timeseries;
  if (!Array.isArray(times)) return null;
  const next=times.filter(t => Number.isFinite(Date.parse(t?.time))&&new Date(Date.parse(t.time)+8*3600000).toISOString().slice(0,10)===day);
  const temps=next.map(t=>t.data?.instant?.details?.air_temperature).filter(t=>Number.isFinite(t)&&t>-90&&t<65);
  if(temps.length<16) return null;
  const daylight=next.filter(t=>{
    const h = new Date(Date.parse(t.time)+8*3600000).getUTCHours();
    return h>=6&&h<=20;
  });
  const summary=daylight.map(t=>t.data?.next_1_hours?.summary?.symbol_code||'').filter(Boolean);
  if (summary.length<6) return null;
  const hi=Math.round(Math.max(...temps)),lo=Math.round(Math.min(...temps));
  const wet=summary.some(s=>/rain|showers/i.test(s)), snowy=summary.some(s=>/snow|sleet/i.test(s));
  const cloud=summary.filter(s=>/cloud|fog/i.test(s)).length;
  const kind=snowy?'snow':wet?'rain':hi>=35?'hot':cloud>=summary.length/2?'cloud':'sun';
  return {day,kind,lo,hi};
}
const requests=new Map();
const forecasts=new Map();
export async function fetchForecast(city,day) {
  const coords=Object.hasOwn(centres,city)?centres[city]:null;
  if(!coords) throw new Error('unmapped');
  const key=city+day;
  for(const [id,value] of forecasts)if(value.expires<=Date.now())forecasts.delete(id);
  if(forecasts.has(key))return forecasts.get(key);
  if(requests.has(key)) return requests.get(key);
  const p=(async()=>{
    const url='https://api.met.no/weatherapi/locationforecast/2.0/compact?lat='+coords[0]+'&lon='+coords[1];
    const res=await fetch(url,{signal:AbortSignal.timeout(6500),redirect:'error',headers:{
      'User-Agent':'JiangchengNoodles/1.0 (Wuhan local restaurant app; owner-requested forecast)',
      Accept:'application/json'
    }});
    if(!res.ok) throw new Error('unavailable');
    const forecast=aggregateForecast(await res.json(),day);
    if(!forecast) throw new Error('missing');
    const stamp=Date.now(),expires=Date.parse(res.headers.get('expires')||'');
    const result={...forecast,city,source:'met',stamp,expires:Math.max(stamp+3600000,Number.isFinite(expires)?expires:0)};
    forecasts.set(key,result);
    return result;
  })().finally(()=>requests.delete(key));
  requests.set(key,p);
  return p;
}
export function predict({today,menu,stock,recipes,history,weatherHistory,forecast,extra=[],optionHistory=[],compare=false}) {
  const includeToday=history.some(r=>r.day===today&&r.kind==='sale'&&r.menuId&&r.qty>0);
  const past=Array.from({length:28},(_,i)=>dayAt(today,-28+i+(includeToday?1:0)));
  const recent=past.slice(-7);
  const kind=forecast?.kind||'';
  const matches=kind ? past.filter(d=>weatherHistory.find(w=>w.day===d&&w.kind===kind)) : [];
  const byItem=new Map();
  const byDay=new Map();
  for(const r of history) {
    if(r.kind!=='sale'||!r.menuId) continue;
    if(!byItem.has(r.menuId)) byItem.set(r.menuId,new Map());
    const days=byItem.get(r.menuId);
    days.set(r.day,(days.get(r.day)||0)+r.qty);
    byDay.set(r.day,(byDay.get(r.day)||0)+r.qty);
  }
  const count=(days,map)=> days.reduce((s,d)=>s+(map?.get(d)||0),0);
  const counted=recent.filter(d=>byDay.has(d));
  const matched=matches.filter(d=>byDay.has(d));
  const fallback=kind==='rain'?0.90:kind==='snow'?0.85:kind==='hot'?0.95:1;
  const round=n=>Math.round(n*100)/100;
  const demand=menu.filter(m=>m.active!==false).map(m=>{
    const all=byItem.get(m.id);
    const qty=count(recent,all);
    const similarQty=count(matched,all);
    const daily=qty/Math.max(1,counted.length);
    const similar=matched.length>0 ? similarQty/matched.length : null;
    const paired=matched.length>=2&&daily>0;
    const estimate=paired ? (compare?similar:(daily+similar)/2) : daily*fallback;
    return {id:m.id,name:m.name,soldout:Boolean(m.soldout),total:round(qty),daily:round(daily),similar:similar===null?null:round(similar),similarQty:round(similarQty),paired,estimate:Math.ceil(estimate)};
  });
  const extras=[];
  for(const d of demand) {
    const options=menu.find(m=>m.id===d.id)?.opts||[];
    for(const opt of options){
      const days=new Map(optionHistory.filter(r=>r.menuId===d.id&&r.optionName===opt.name).map(r=>[r.day,r.qty]));
      const total=count(recent,days);
      if(!total)continue;
      const daily=total/Math.max(1,counted.length);
      const similar=matched.length?count(matched,days)/matched.length:null;
      const estimate=Math.min(d.estimate,Math.ceil(matched.length>=2?(compare?similar:(daily+similar)/2):daily*fallback));
      extras.push({id:d.id,optionName:opt.name,name:d.name+' · '+opt.name,estimate,daily:round(daily),similar:similar===null?null:round(similar)});
    }
  }
  const needs=stock.map(s=>{
    const used=recipes.filter(r=>r.stockId===s.id&&r.amount>0).map(r=>{
      const d=demand.find(x=>x.id===r.menuId);
      return d ? {name:d.name,amount:r.amount,count:d.estimate} : null;
    }).filter(Boolean);
    for(const r of extra.filter(r=>r.stockId===s.id)){
      const d=extras.find(x=>x.id===r.menuId&&x.optionName===r.optionName);
      if(d)used.push({name:d.name,amount:r.amount,count:d.estimate});
    }
    const required=Math.round(used.reduce((v,r)=>v+r.amount*r.count,0)*1000)/1000;
    // Negative inventory signals a missing count, not food that must be purchased twice.
    const order=Math.max(0,Math.round((required-Math.max(0,s.balance))*1000)/1000);
    return {...s,required,order,used};
  }).filter(s=>s.used.length).sort((a,b)=>Number(b.order>0)-Number(a.order>0)||a.id-b.id);
  return {
    day:dayAt(today,1),today,kind,forecast,includeToday,historyFrom:past[0],recentFrom:recent[0],recentTo:recent[6],
    recorded:counted.length,matched,missing:7-counted.length,fallback,
    basis:matched.length>=2?(compare?'weather':'paired'):kind?'fallback':'none',demand,needs,extras
  };
}
