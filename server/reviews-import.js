import {createHash} from 'node:crypto';
import {clean,redact} from './reviews-policy.js';

export const digest = value => createHash('sha256').update(value).digest('hex');
const bodyHeaders=['评价内容','用户评价','评论内容','评论','评价','客户评价','顾客评价','评价正文','内容','原文','comment','content','text','review','review_text','comment_content'];
const ratingHeaders=['评分','综合评分','商家评分','星级','评价星级','综合星级','rating','score','star','stars'];
const idHeaders=['评价编号','评价id','评论id','评价号','平台评价编号','id','reviewid','review_id','comment_id'];
const headerName = item=>String(item??'').trim().toLowerCase().replace(/\s+/gu,'');
export const reviewToken = value=>typeof value==='string' && /^[A-Za-z0-9_-]{1,100}$/.test(value);
const first=(record,allowed)=> {
  if (!record || typeof record!=='object') return undefined;
  const key=Object.keys(record).find(k=>allowed.includes(headerName(k)));
  return key==null ? undefined : record[key];
};
function csv(input,delim){
  let inQuote=false,cell='',row=[];
  const output=[];
  for(let i=0;i<input.length;i++){
    const ch=input[i];
    if(ch==='"' && (!cell || inQuote)){
      if(inQuote && input[i+1]==='"'){cell+='"';i++;}
      else inQuote=!inQuote;
    } else if(!inQuote && ch===delim) {row.push(cell);cell='';}
    else if(!inQuote && ch==='\n') {
      row.push(cell);if(row.some(x=>x.trim()))output.push(row);
      row=[];cell='';
    } else cell+=ch;
    if(output.length>501 || row.length>100)throw new Error('请精简表格，每次最多导入 500 条');
  }
  if(inQuote)throw new Error('表格引号不完整，请检查文件');
  row.push(cell);if(row.some(x=>x.trim()))output.push(row);
  return output;
}
function parse(input){
  if(Array.isArray(input))return input;
  if(typeof input!=='string')throw new Error('请先粘贴评价或选择文件');
  if(input.length>1_200_000)throw new Error('请把文件拆成较小的几份');
  const txt=input.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trim();
  if(!txt)throw new Error('请先填写评价');
  if(txt.startsWith('[{') || txt.startsWith('["') || /^\[\s*[\[{"\]]/.test(txt)||txt.startsWith('{')){
    try{
      const parsed=JSON.parse(txt);
      if(Array.isArray(parsed))return parsed;
      if(Array.isArray(parsed.items))return parsed.items;
      return [parsed];
    }catch{throw new Error('文件内容不完整，请检查后再导入');}
  }
  const firstLine=txt.split('\n',1)[0];
  const delim=firstLine.includes('\t')?'\t':firstLine.includes(',')?',':firstLine.includes(';')?';':firstLine.includes('，')?'，':',';
  const header=firstLine.split(delim).map(x=>headerName(x).replace(/^"|"$/g,''));
  const field=header.findIndex(k=>bodyHeaders.includes(k));
  if(field>=0) {
    const score=header.findIndex(k=>ratingHeaders.includes(k));
    const external=header.findIndex(k=>idHeaders.includes(k));
    return csv(txt,delim).slice(1).map(row=>({text:row[field],rating:row[score],id:row[external]}));
  }
  if(header.length>1 && header.some(k=>[...ratingHeaders,...idHeaders,'电话','订单号','收货人','用户昵称','手机号','用户id'].includes(k))) {
    throw new Error('表格缺少「评价内容」这一列');
  }
  return txt.split('\n').filter(Boolean).map(row=>{
    const hit=row.match(/^([1-5])\s*(?:星\s*[:：,，\t ]?|[\t,，])\s*(.+)$/);
    return hit ? {rating:hit[1],text:hit[2]} : row;
  });
}

// 无平台编号时用内容指纹去重。带编号的不同评价即便文字完全一样也分开处理。
export function prepare(input,scope='local'){
  const rows=parse(input);
  if(!rows.length)throw new Error('没有可导入的评价');
  if(rows.length>500)throw new Error('每次最多导入 500 条');
  return rows.map((row,index)=>{
    const text=clean(typeof row==='string'?row:first(row,bodyHeaders));
    if(!text || text.length>800)throw new Error('第 '+(index+1)+' 条评价需有 1 到 800 个字');
    const rawScore=first(row,ratingHeaders);
    const score=Number(String(rawScore??'').trim().replace(/(?:\.0|星|分)$/,''));
    const rating=[1,2,3,4,5].includes(score)?score:null;
    if(String(rawScore??'').trim() && !rating)throw new Error('第 '+(index+1)+' 条评分应为 1 至 5 星');
    const rawId=first(row,idHeaders);
    const code=String(rawId??'').trim();
    if(rawId!=null && typeof rawId!=='string' && !Number.isSafeInteger(rawId))
      throw new Error('第 '+(index+1)+' 条编号请用文本格式');
    const manual=scope==='local';
    if(!manual && !reviewToken(code))throw new Error('平台返回的评价编号格式不正确');
    const fingerprint=digest(scope+'\n'+(code?'id:'+code:'body:'+text.replace(/\s+/gu,'')+'\n'+(rating||'')));
    return {...redact(text),rating,fingerprint,ref:manual?null:code};
  });
}
