// Local bookkeeping grammar. Audio, text and business data stay in the owner service.
const digits = {'零':0,'〇':0,'幺':1,'一':1,'二':2,'两':2,'俩':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};
const powers = {'十':10, '百':100, '千':1000, '万':10000};
export const numeric = '[0-9零〇幺一二两俩三四五六七八九十百千万]+(?:[.点][0-9零〇幺一二两三四五六七八九]+)?';
const units = '公斤|千克|毫升|公升|kg|ml|市斤|斤|两|克|升|g|l|碗|份|个|只|杯|壶|包|袋|箱|件|盒|瓶|把|筐|根|条|盘|桶|套|张|块';
export const quantityRe = new RegExp('('+numeric+'|半)('+units+')(半)?','gi');
const digit = '[0-9零〇一二两三四五六七八九]';
// An explicit 分 must never become 角. A trailing 一斤 belongs to the unit price.
export const moneyRe = new RegExp(
  '(?<yuan>'+numeric+')(?:块钱?|圆钱?|元钱?)'+
  '(?:(?:零|〇|0)?(?<fen>'+digit+')分钱?|'+
  '(?<jiao>'+digit+')(?:角|毛)(?:(?<rest>'+digit+')(?!'+units+')分?)?钱?|'+
  '(?<tenth>'+digit+')(?<hundredth>'+digit+')?(?!'+units+'))?'+
  '|(?<small>'+digit+')(?:角|毛)(?:(?<change>'+digit+')(?!'+units+')分?)?钱?'+
  '|(?<penny>'+digit+')分钱','g');
const dirBuy = /进货|进了|进的|进购|采购|买进|买了|买入|购买|购入|补了|补货|支出|花费|花了|支付|付了|付款|成本|进(?=[零一二两三四五六七八九十百千万\d])/;
const dirSale = /卖了|卖出|卖掉|销售|出售|收入|收了|收到|收款|售出|售了|卖的|卖(?=[零一二两三四五六七八九十百千万\d])/;
const saleAliases = [
  ['鱼籽炸酱面',/鱼[仔子籽梓紫]?(?:炸|榨|杂|渣|扎)酱[面麵]|(?:炸|榨|杂|渣)酱面/],
  ['热干面',/热[干肝杆][面麵]/], ['牛肉面',/牛肉[面麵]/],
  ['酸梅汤',/酸[梅莓霉][汤烫糖]/], ['豆皮',/豆[皮坯]/], ['藕汤',/[藕偶]汤/],
  ['蛋酒',/蛋[酒九]/], ['拍黄瓜',/[拍排]黄瓜/]
];
export const commodityAliases = [
  ['面粉',/面粉/], ['面条',/面条|碱水面|生面|白面条|[斤克]面(?=[花付支收共总价钱\d零一二三四五六七八九十百]|$)|面(?=[零一二两三四五六七八九十百\d]{1,4}(?:公斤|斤|千克))/],
  ['牛肉',/牛肉/],['黄瓜',/黄瓜/],['鸡蛋',/鸡蛋/],['香葱',/香葱|小葱|青葱/],
  ['鱼籽酱',/鱼[子籽仔]酱/],['酸梅汤',/酸梅汤/],['豆皮',/豆皮/],['米酒',/米酒/],['莲藕',/莲藕/]
];
export function cnNumber(s) {
  if(s===undefined || s===null || s==='') return NaN;
  if(s==='半') return 0.5;
  const raw=String(s).replace(/[零〇幺一二两俩三四五六七八九]/g,k=>digits[k]);
  const [integer,fraction='']=raw.split(/[点.]/);
  if(!/^[0-9十百千万]+$/.test(integer)||!/^\d*$/.test(fraction)) return NaN;
  let result=0, pending='', group=0, lastPower=0;
  for(const ch of integer) {
    const power=powers[ch];
    if (!power) { pending+=ch; continue; }
    if(power===10000) {
      result+=(group+Number(pending||0)||1)*10000;
      group=0;
    } else {
      group+=Number(pending||1)*power;
    }
    lastPower=power;
    pending='';
  }
  // “一百二” → 120；“一百零二” → 102。
  if (pending.length===1&&lastPower>=100&&pending!=='0') group+=Number(pending)*lastPower/10;
  else group+=Number(pending||0);
  return result+group+(fraction ? Number('0.'+fraction):0);
}
const unitNames={kg:'公斤','千克':'公斤','公升':'升','市斤':'斤',ml:'毫升',g:'克',l:'升'};
const aliasUnit = u => unitNames[u?.toLowerCase()]||u;
function objectName(s,kind,menu,stock) {
  const list = kind==='sale' ? menu.filter(m=>m.active!==false) : stock;
  const exact=[...list].sort((a,b)=>b.name.length-a.name.length).find(m=>s.includes(m.name));
  const known=(kind==='sale' ? saleAliases : commodityAliases).find(pair=>pair[1].test(s));
  if (known && (!exact || known[0].length>exact.name.length)) {
    const match=list.find(m=>m.name===known[0]);
    if(match || kind==='buy') return {name:known[0],match};
  }
  if(exact) return {name:exact.name,match:exact};
  const loose = s.replace(moneyRe,' ').replace(quantityRe,' ')
    .replace(/今天|今早|今日|昨天|昨日|前天|早上|早晨|中午|下午|上午|晚上|刚才|刚刚|刚|又|一共|总共|共计|总计|合计|每[斤碗个杯份盒]|批发|花费|花了|花|了|我的|我|卖出|卖掉|卖|买入|购买|买|进货|进购|进|采购|支出|收入|收到|收款|收|补货|付款|支付|付|打包|块钱|块|元|共|钱|记账|记一下|记一笔|的/g,' ')
    .replace(/[0-9零〇幺一二两三四五六七八九十百千万.]+/g,' ').trim().split(/[^\u4e00-\u9fa5a-zA-Z]+/).filter(Boolean);
  return {name:loose.sort((a,b)=>b.length-a.length)[0]?.slice(0,25)||''};
}
function quantity(s) {
  const matches=[...s.matchAll(quantityRe)].filter(m=>{
    if(/每$/.test(s.slice(0,m.index)))return false;
    if((m[1]==='一'||m[1]==='1')&&/(?:元|块|角|毛|分)钱?$/.test(s.slice(0,m.index))&&m.index+m[0].length===s.length)return false;
    if (m[2]!=='块') return true;
    return /(?:豆腐|糕|肉|饼|面包|奶酪)/.test(s.slice(m.index+m[0].length));
  });
  const corrected=/不对|说错|改[为成]|应该[为是]|更正|实际[是为]/.test(s);
  const m=corrected ? matches.at(-1) : matches[0];
  return {qty:m ? cnNumber(m[1])+(m[3]?.length ? 0.5:0) : 0, unit:m ? aliasUnit(m[2]):'', check:matches.length>1&&!corrected};
}
const weight={公斤:1000,斤:500,两:50,克:1},volume={升:1000,毫升:1};
function amount(s,qty,unit,price) {
  const values=[...s.matchAll(moneyRe)].map(m=>{
    const before=s.slice(0,m.index);
    const v=m.groups;
    const cents=Math.round((cnNumber(v.yuan)||0)*100)+(cnNumber(v.jiao??v.tenth??v.small)||0)*10+(cnNumber(v.fen??v.rest??v.hundredth??v.change??v.penny)||0);
    const rate=before.match(/(?:单价|(?:每一?|(?<![0-9零一二两三四五六七八九十百千万])一)(公斤|千克|毫升|[升斤克碗份杯瓶件袋只条把箱个包盒盘]))(?:卖|收|要|是|为|算|才|花|的价格|价格|价)*$/);
    const tail=s.slice(m.index+m[0].length).match(/^(?:一|1)(公斤|千克|毫升|[升斤克碗份杯瓶件袋只条把箱个包盒盘])$/);
    const each=qty>0&&Boolean(rate||tail);
    const per=aliasUnit(rate?.[1]||tail?.[1]);
    const multiplier=weight[unit]&&weight[per]?weight[unit]/weight[per]:volume[unit]&&volume[per]?volume[unit]/volume[per]:1;
    return {cents:each ? Math.round(cents*qty*multiplier) : cents, source:each?'口述单价':'口述合计'};
  });
  if(values.length) return values.at(-1);
  const bare=s.match(new RegExp('(?:总共|一共|总计|共计|合计|收入|收款|支出|支付|付了|花了|收了|卖了|卖|共)('+numeric+')$'));
  if(bare) return {cents:Math.round(cnNumber(bare[1])*100),source:'口述合计'};
  if(price && qty) return {cents:Math.round(qty*price),source:'按菜单单价'};
  return {cents:0,source:'金额待确认'};
}
function separateMenuItems(s,menu) {
  if (dirBuy.test(s)||/改[为成]|不对|更正|说错/.test(s))return null;
  const dishes=menu.filter(m=>m.active!==false&&s.includes(m.name)).sort((a,b)=>s.indexOf(a.name)-s.indexOf(b.name));
  if(dishes.length<2||dishes.some((m,i)=>dishes.some((n,j)=>i!==j&&n.name.includes(m.name))))return null;
  const amounts=[...s.matchAll(moneyRe)];
  const counts=[...s.matchAll(quantityRe)].filter(m=>m[2]!=='块');
  if(counts.length!==dishes.length||amounts.length>1&&amounts.length!==dishes.length)return null;
  const offset=/前天/.test(s)?-2:/昨天|昨日/.test(s)?-1:0;
  const rows=dishes.map((m,i)=>{
    const q=counts[i],unit=aliasUnit(q[2]),qty=cnNumber(q[1])+(q[3]?0.5:0);
    const value=amounts.length===dishes.length?amount(amounts[i][0],qty,unit,m.price):{cents:Math.round(m.price*qty),source:'按菜单单价'};
    return {kind:'sale',item:m.name,menuId:m.id,qty,unit,cents:value.cents,method:value.source,flags:['多笔核对'],offset};
  });
  if(amounts.length===1&&amount(amounts[0][0],1,'').cents!==rows.reduce((a,r)=>a+r.cents,0)) {
    rows.forEach(r=>r.flags.push('与口述总额不同'));
  }
  return rows;
}
export function parseReceipt(input,menu=[],stock=[]) {
  const raw=String(input||'').normalize('NFKC')
    .replace(/\s+(?=(?:还|又)?(?:卖了|卖出|售出|进货|进了|采购|买了|买入|购入|补货))/g,'，')
    .replace(/\s+/g,'').replace(/[,]|\u3002|！|？|!|\?|、/g,'，');
  if(!raw) return [];
  const blocks=raw
    .replace(/([0-9零一二三四五六七八九十百千万](?:元|块钱?|毛|角|分))(?:，|还有|另外|又|然后|再|和|以及)*(?=又?卖|卖出|又?进|采购|买了|又?买入|补货|还买了|还卖了|还进了)/g,'$1；')
    .replace(/(?:，|还有|另外|又|然后|再|以及)+(?=(?:还)?(?:卖了|卖出|进货|进了|采购|买了|买入|补货))/g,'；')
    .replace(/[;；]+/g,'；').split('；').map(s=>s.replace(/[，,。！？]/g,'')).filter(Boolean);
  const grouped=[];
  let prefix='';
  for(const [index,part] of blocks.entries()){
    const s=prefix+part;
    if(index<blocks.length-1&&!quantity(s).qty&&![...s.matchAll(moneyRe)].length){prefix=s;continue;}
    prefix='';
    grouped.push(...(separateMenuItems(s,menu)||[s]));
  }
  return (grouped.length?grouped:blocks).map(s=>{
    if(typeof s!=='string')return s;
    const q=quantity(s);
    let sale=dirSale.test(s),buy=dirBuy.test(s);
    if(!buy&&!sale) {
      sale=menu.some(m=>s.includes(m.name))||['碗','杯','份','盘'].includes(q.unit);
      buy=!sale&&['斤','公斤','两','克','毫升','升'].includes(q.unit);
    }
    const kind=buy&&!sale ? 'buy':'sale';
    const {name,match}=objectName(s,kind,menu,stock);
    const unit=q.unit||(kind==='sale'?'份':match?.unit||'');
    const total=amount(s,q.qty,unit,kind==='sale'?match?.price:undefined);
    const flags=[];
    if(buy===sale) flags.push('核对收支');
    if(!name||(!match&&kind==='sale')) flags.push('核对品名');
    if(!q.qty||q.check||!unit) flags.push('核对数量');
    if(!total.cents) flags.push('核对金额');
    if(kind==='sale'&&match&&total.cents&&q.qty&&Math.round(q.qty*match.price)!==total.cents) flags.push('与菜单价不同');
    if(/明天|后天|上周|上月|上个|月[零一二两三四五六七八九十\d]+[日号]/.test(s)) flags.push('核对日期');
    if(/不对|改[为成]|更正|撤消|撤销|不要|别记|没(?:有)?(?:卖|买|进)|退款|取消|估计|预计|计划|准备|打算|可能|如果|大约|大概|吗$/.test(s))flags.push('需核实再记');
    const offset=/前天/.test(s)?-2:/昨天|昨日/.test(s)?-1:0;
    return {kind,item:name,menuId:kind==='sale'?match?.id||null:null,qty:q.qty,unit,cents:total.cents,method:total.source,flags,offset};
  });
}
