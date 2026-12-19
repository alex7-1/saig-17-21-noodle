import {weigh} from './serving.js'

export function sampleMenu(report){
 // Total after existing reservations. No live stock, dishes, reviews or members enter this branch.
 const item=(id,name,amount,balance,warning,pending=0,unit='克')=>({id,name,amount:amount*1000,balance:balance*1000,unit,warning:warning*1000,pending:pending*1000})
 const base=item(1,'面条',100,1800,300,200),sauce=item(2,'鱼籽酱',28,336,28,56)
 const eggs=item(3,'鸡蛋',1,5,1,1,'个'),beef=item(4,'牛肉',75,900,75,150)
 return [
  {id:1,name:'鱼籽炸酱面',price:1800,parts:[base,sauce],opts:[{name:'加煎蛋',price:200,parts:[eggs]},{name:'加牛肉',price:500,parts:[{...beef,amount:50000}]}]},
  {id:2,name:'热干面',price:800,parts:[base,item(5,'芝麻酱',20,460,60)],opts:[]},
  {id:3,name:'牛肉面',price:2200,parts:[{...base,amount:120000},beef],opts:[]}
 ].map(d=>{
  const r=report.ranking.find(i=>i.id===d.id)
  return {...d,back:r?.back||0,qty:r?.qty||0,stock:-1,soldout:false,cat:1}
 })
}

export const demoShop=()=>({
 sample:true,open:true,bad:0,tasks:0,eligible:2,
 dishes:sampleMenu({ranking:[{id:1,back:1,qty:4},{id:2,back:0,qty:2},{id:3,back:1,qty:3}]})
})

export const opening=()=>({part:0,dish:1,paid:0,served:0,missing:0,choice:null,watched:2})
export function shift(state){
 const day=demoShop()
 const {part,dish,choice,watched}=state
 const plate=day.dishes.find(d=>d.id===dish)
 const count=10
 // This ticket remains a request, never a transaction. A resolved shortage uses either new supplies or a confirmed switch.
 const short=part>=1&&choice!=='stock'
 day.eligible=watched
 const p=weigh(day,plate,count,null,{short,leak:part===3})
 const q=weigh(day,day.dishes[0],count,null,{short:true})
 return {p,plate,count,short,need:q.short[0].short/1000,other:q.other,original:count*day.dishes[0].price}
}
export function advance(s,key){
 const {p,other,need}=shift(s)
 if(key==='reset')return opening()
 if(key==='short'&&s.part===0)return {...s,part:1,missing:need}
 if(key==='swap'&&s.part===1&&other)return {...s,part:2,dish:other.id,choice:'swap'}
 if(key==='stock'&&s.part===1)return {...s,part:2,choice:'stock'}
 if(key==='leak'&&s.part===2&&p.enough)return {...s,part:3,served:p.count,paid:p.total}
 if(key==='check'&&s.part===3&&p.bad)return {...s,part:4}
 if(key==='stop'&&s.part===4)return {...s,part:5,watched:1}
 if(key==='preview'&&s.part===5&&s.watched===1)return {...s,part:6}
 return s
}
