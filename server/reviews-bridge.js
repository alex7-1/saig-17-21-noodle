import {lookup} from 'node:dns/promises';
import {request} from 'node:https';
import ipaddr from 'ipaddr.js';
import {digest,reviewToken} from './reviews-import.js';

// 只对接已经过商家授权、实现了本项目回执约定的服务商。页面不接收任意网络地址。
function publicAddress(value){
  try{return ipaddr.process(value).range()==='unicast';}catch{return false;}
}
function endpoint(value) {
  const base=new URL(value);
  if(base.protocol!=='https:' || base.username || base.password || base.search || base.hash ||
     base.port || !base.hostname.includes('.') || base.hostname.endsWith('.') ||
     ipaddr.isValid(base.hostname) || !/^[a-z0-9.-]+$/i.test(base.hostname) ||
     /\.(?:localhost|test|local|home|internal|lan|invalid)$/i.test(base.hostname) ||
     !/^\/[a-z0-9_./-]*$/i.test(base.pathname)) throw new Error('请检查服务地址');
  return base.href.replace(/\/+$/,'');
}
function httpsJson(url,options,ip){
  return new Promise((resolve,reject)=>{
    const requestBody=options.data?Buffer.from(JSON.stringify(options.data)):null;
    const call=request(url,{
      method:requestBody?'POST':'GET',
      headers:{
        accept:'application/json',
        authorization:'Bearer '+options.token,
        ...(requestBody?{'content-type':'application/json; charset=utf-8','content-length':requestBody.length,'idempotency-key':options.data.requestId}:{})
      },
      agent:false,
      // Https.request 不跟随跳转。使用已检查的单一地址，不在握手时二次解析。
      autoSelectFamily:false,
      family:ip.family,
      lookup:(name,opts,done)=>done(null,ip.address,ip.family),
      signal:AbortSignal.timeout(9000)
    },response=>{
      const chunks=[];let size=0;
      if(response.statusCode!==200){response.destroy();reject(new Error('服务暂未确认'));return;}
      response.on('error',reject);
      response.on('data',part=>{
        size+=part.length;
        if(size>1_500_000){response.destroy();reject(new Error('服务响应过大'));return;}
        chunks.push(part);
      });
      response.on('end',()=>{
        try{resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));}
        catch{reject(new Error('服务响应格式不正确'));}
      });
    });
    call.on('error',reject);
    call.end(requestBody);
  });
}

async function pinned(host,resolve){
  let timer;
  try{
    const results=await Promise.race([
      resolve(host,{all:true,verbatim:true}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('连接超时')),3200);})
    ]);
    if(!results.length || results.some(ip=>!publicAddress(ip.address)))throw new Error('仅可连接公网服务商');
    return results[0];
  }finally{clearTimeout(timer);}
}

export function bridge(config, options={}) {
  if(!config?.enabled || !config?.url || !config?.token)return null;
  const resolve=options.resolve||lookup;
  const send=options.send||httpsJson;
  let base;
  try{
    base=endpoint(config.url);
    if(typeof config.token!=='string'||!/^[!-~]{8,2048}$/.test(config.token))return null;
  }catch{return null;}
  const {token}=config;
  const scope=digest(base+'\n'+token);
  async function perform(path,data){
    const url=new URL(base+path);
    const ip=await pinned(url.hostname,resolve);
    return send(url,{data,token},ip);
  }
  return {
    scope,
    async pull(cursor=''){
      if(cursor && !reviewToken(cursor))throw new Error('评价同步位置已失效');
      const result=await perform('/reviews?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''));
      if(!Array.isArray(result?.items)||result.items.length>100 ||
        (result.nextCursor!=null && result.nextCursor!=='' && !reviewToken(result.nextCursor)))
        throw new Error('评价列表不完整');
      return {items:result.items,cursor:result.nextCursor||cursor};
    },
    async dispatch({ref,requestId,draft},checkOnly=false){
      if(!reviewToken(ref)||!reviewToken(requestId))throw new Error('评价标识无效');
      const result=await perform('/reviews/'+encodeURIComponent(ref)+'/reply'+(checkOnly?'?requestId='+encodeURIComponent(requestId):''),
        checkOnly ? undefined : {requestId,text:draft});
      if(result?.requestId===requestId && result?.reviewId===ref){
        if(result.state==='sent' && reviewToken(result.receipt))return {state:'sent',proof:digest(result.receipt).slice(0,12)};
        // 服务商明确说明未受理，才允许以原请求号重试。
        if(result.state==='rejected')return {state:'rejected'};
      }
      return {state:'unknown'};
    }
  };
}

export function configuredBridge(ctx) {
  if(ctx.demo)return null;
  const config=ctx.integration?.('reviews');
  if(config && (config.url || config.token || config.enabled))return bridge(config);
  const {NOODLE_REVIEWS_URL:url, NOODLE_REVIEWS_TOKEN:token} = process.env;
  return bridge({enabled:Boolean(url&&token),url,token});
}
