import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {huddle} from '../server/member-crew.js'
import {practice,insights} from '../server/member-insights.js'
import {servings,weigh} from '../public/serving.js'

const demo=(span=30)=>{const t=Date.parse('2026-12-18T21:15:00+08:00')
 return huddle(null,{...insights(practice(t),t,span),sample:true},null).table
}
test('21｜五个岗位按同一组输入决策，短料、漏汤、退订均不读写本店',()=>{
 const board=demo(),dish=board.dishes[0],start=JSON.stringify(board)
 const ok=weigh(board,dish,10,null)
 assert.equal(ok.limit,12);assert.equal(ok.promote,true);assert.equal(ok.focus,'poster')
 assert.equal(ok.total,18000);assert.equal(ok.batch,2)
 const s=weigh(board,dish,10,null,{short:true})
 assert.equal(s.focus,'stock');assert.equal(s.limit,3)
 assert.deepEqual(s.short.map(x=>[x.name,x.short]),[['鱼籽酱',196000]])
 assert.deepEqual(s.other,{name:'热干面',total:8000,id:2})
 assert.equal(weigh(board,dish,10,null,{short:true,leak:true}).focus,'care')
 assert.equal(weigh(board,dish,10,null,{stop:true}).batch,0)
 assert.equal(weigh(board,dish,10,null,{leak:true}).promote,false)
 assert.equal(weigh(board,dish,10,null,{closed:true}).open,false)
 assert.equal(weigh(board,dish,10,dish.opts[0]).short[0].short,5000)
 assert.equal(weigh(board,dish,10,dish.opts[1]).total,23000)
 assert.equal(weigh(board,dish,19,null).other,null)
 const week=demo(7)
 assert.equal(weigh(week,week.dishes[0],1,null).promote,false)
 assert.equal(start,JSON.stringify(board))
})

test('21｜同种原料合并计算，未填用量不冒报份数，限卖与配方取较小值',()=>{
 const d=demo().dishes[0]
 const also={name:'加面',price:200,parts:[{...d.parts[0],amount:50000}]}
 const p=servings(d,13,also)
 assert.equal(p.ingredients.length,2)
 assert.equal(p.ingredients[0].need,1950000)
 assert.equal(p.short[0].short,150000);assert.equal(p.limit,12)
 const loose=servings({...d,stock:4},10,{name:'加牛肉',price:500,parts:[]})
 assert.deepEqual(loose.missing,['加牛肉']);assert.equal(loose.limit,null);assert.equal(loose.enough,false)
 assert.equal(loose.total,23000);assert.equal(loose.menuShort,6)
 assert.equal(servings({...d,stock:6},10).limit,6)
 assert.equal(servings({...d,stock:6},10).menuShort,4)
 assert.equal(servings({...d,soldout:true},1).limit,0)
 assert.equal(servings({...d,parts:[]},1).enough,false)
 for(const n of [0,null,'10',1.25,100,Infinity,NaN])assert.throws(()=>servings(d,n),RangeError)
})

test('21｜先扣排队中的菜和加料，已出餐不重复，试算不写库存，不凭模型改权限',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close())
 db.exec("CREATE TABLE l_stock(id INTEGER,name TEXT,unit TEXT,balance INTEGER,warning INTEGER); CREATE TABLE l_recipe(menuId INTEGER,stockId INTEGER,amount INTEGER);CREATE TABLE l_extra_recipe(menuId INTEGER,optionName TEXT,stockId INTEGER,amount INTEGER); CREATE TABLE orders(stage TEXT,made INTEGER,items TEXT); INSERT INTO l_stock VALUES (1,'面','克',3000000,200000),(2,'牛肉','克',500000,100000); INSERT INTO l_recipe VALUES (1,1,100000); INSERT INTO l_extra_recipe VALUES (1,'加牛肉',2,50000)")
 for(const [stage,made,qty] of [['new',null,2],['cooking',null,1],['ready',1,5],['cancelled',null,8]]){
  db.prepare('INSERT INTO orders VALUES(?,?,?)').run(stage,made,JSON.stringify([{id:1,opts:['加牛肉'],qty}]))
 }
 const plate={id:1,name:'拌面',active:true,cat:1,price:1600,stock:6,soldout:false,opts:[{name:'加牛肉',price:500}]}
 const ctx={db,menu:()=>[plate],reviews:{businessSummary:()=>({bad:0}),kitchenTips:()=>[],packingTips:()=>[]}}
 const report={sample:false,span:30,buyers:5,back:2,ranking:[{id:1,name:'拌面',available:true,back:1,qty:2}]}
 const before=db.prepare('SELECT * FROM l_stock').all()
 const result=huddle(ctx,report,{eligible:3,open:true}),d=result.table.dishes[0]
 assert.equal(d.parts[0].balance,2700000)
 assert.equal(d.opts[0].parts[0].balance,350000)
 assert.equal(d.parts[0].pending,300000)
 assert.equal(d.opts[0].parts[0].pending,150000)
 const p=weigh(result.table,d,8,d.opts[0],{leak:true,stop:true,short:true,closed:true})
 assert.equal(p.batch,3);assert.equal(p.open,true);assert.equal(p.bad,false)
 assert.equal(p.limit,6);assert.equal(p.menuShort,2)
 assert.equal(p.short[0].short,50000)
 assert.ok(result.leaders.find(l=>l.id==='stock').text.includes('6 份'))
 assert.deepEqual(db.prepare('SELECT * FROM l_stock').all(),before)
 assert.equal(JSON.stringify(result.inputs).includes('balance'),false)
 const closed=huddle(ctx,report,{eligible:0,open:false})
 assert.equal(closed.leaders.find(l=>l.id==='poster').hero,null)
 ctx.reviews.businessSummary=()=>({bad:1})
 const issue=huddle(ctx,report,{eligible:3,open:true})
 assert.equal(issue.first,'care');assert.equal(issue.leaders.find(l=>l.id==='poster').hero,null)
 assert.notEqual(result.stamp,issue.stamp)
})
