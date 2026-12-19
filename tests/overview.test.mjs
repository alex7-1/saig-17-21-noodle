import test from 'node:test'
import assert from 'node:assert/strict'
import {overview} from '../public/overview.js'

// Verify the owner-only view without a running store, credentials or writes.
function panel(){
 const cover={},body={querySelector:()=>null,classList:{toggle(){}}}
 const actions=[]
 let press
 const el={
  querySelector:key=>key==='.counter-cover'?cover:body,
  addEventListener(type,listener){if(type==='click')press=dataset=>listener({target:{closest:()=>({dataset})}})}
 }
 const ctx={go:(...args)=>actions.push(args),openOrder:(...args)=>actions.push(args),signal:new AbortController().signal,demo:true}
 const draw=overview(el,ctx)
 const store={name:'模拟面馆',open:true,city:'武汉',hours:'早市'}
 const summary={count:0,cooking:0,fresh:0,unpaid:0,ready:0,ledger:{income:0,low:[]},reviews:{bad:0,pending:0}}
 const d={stock:[],today:'2026-12-19'}
 const prep={missing:[],singles:[],count:0,can:0,waiting:0,checks:0}
 const list=[]
 const show=()=>draw(summary,d,{list,prep},{store,menu:[]})
 return {actions,cover,body,press,store,summary,d,prep,list,show}
}
test('经营概览按本店金额、原料和队列展示，补料只打开指定库存项',()=>{
 const v=panel()
 v.summary.ledger.income=12035
 Object.assign(v.prep,{count:6,can:2,checks:1,waiting:3,missing:[{id:7,name:'藕',unit:'克',short:165.5,required:200,balance:34.5}]})
 v.show()
 assert.match(v.body.innerHTML,/120\.35/)
 assert.match(v.body.innerHTML,/藕缺 165\.5 克/)
 assert.match(v.body.innerHTML,/核对 1/)
 assert.deepEqual(v.actions,[])
 v.press({bin:'7'})
 v.press({plan:'check'})
 assert.deepEqual(v.actions,[['ledger',{stock:7}],['kitchen',{prep:'check'}]])
 Object.assign(v.prep,{missing:[],can:5,waiting:0})
 v.show()
 assert.doesNotMatch(v.body.innerHTML,/藕缺|去补料/)
 assert.match(v.body.innerHTML,/核对用量/)
})
test('无订单时不显示样例，门店名和菜名按文本展示，订单只跳到后厨',()=>{
 const v=panel()
 v.store.name='<店名>'
 v.show()
 assert.match(v.cover.innerHTML,/&lt;店名&gt;/)
 assert.match(v.body.innerHTML,/暂无待做订单/)
 assert.equal((v.body.innerHTML.match(/class="tool-tile"/g)||[]).length,6)
 v.list.push({id:9,code:'demo-A009',created:Date.now(),kind:'pack',prep:{state:'ok'},items:[{id:4,name:'<菜名>',qty:2}]})
 Object.assign(v.prep,{count:1,can:1})
 v.show()
 assert.match(v.body.innerHTML,/&lt;菜名&gt;/)
 v.press({ticket:'9'})
 assert.deepEqual(v.actions,[['kitchen',{id:9,number:'A009'}]])
})
