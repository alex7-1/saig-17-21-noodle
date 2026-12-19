// Loopback-only isolated fixture. Never import this module from the storefront.
import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { install } from '../server/ledger.js';
import { once } from 'node:events';
const prices=[1800,800,2200,500,600,1200,900,700];
export const demoMenu=['鱼籽炸酱面','热干面','牛肉面','蛋酒','酸梅汤','藕汤','豆皮','拍黄瓜'].map((name,i)=>({name,id:i+1,price:prices[i],active:true,opts:i<3?[{name:'加面'},{name:'加煎蛋'}]:[]}));
export function harness({demo=true,today='2026-12-18',city='武汉'}={}) {
  const app=express(),db=new DatabaseSync(':memory:'),alerts=[],audits=[];
  app.use(express.json({limit:'12mb'}));
  const ctx={app,db,demo,store:()=>({city}),nowDay:()=>today,menu:()=>demoMenu,
    tx(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}},
    only(...roles){return (req,res,next)=>{
      const role=req.get('x-role')||'';
      if(!roles.includes(role))return res.status(403).json({error:'无权查看'});
      req.user={id:1,role}; next();
    };},
    audit(u,action,detail=''){audits.push([action,detail]);},notify(topic){alerts.push(topic);},
    fail(status,msg){throw Object.assign(new Error(msg),{status});}};
  const hooks=install(ctx);
  app.use((e,req,res,next)=>res.status(e.status||500).json({error:e.message}));
  return {db,app,ctx,hooks,alerts,audits,setDay:d=>{today=d;},setCity:c=>{city=c;}};
}
export async function listen(h) {
  const s=h.app.listen(0,'127.0.0.1');
  await once(s,'listening');
  const host='http://127.0.0.1:'+s.address().port;
  const call=async (path='',body,role='owner',status=200) => {
    const r=await fetch(host+'/api/ledger'+path,{method:body!==undefined?'POST':'GET',body:body!==undefined?JSON.stringify(body):undefined,headers:{'x-role':role,'content-type':'application/json'}});
    const v=await r.json();
    if(r.status!==status) throw new Error(path+': '+r.status+' '+v.error+' (expected '+status+')');
    return v;
  };
  const close=()=>{s.closeAllConnections();s.close();h.db.close();};
  return {call,close,host};
}
