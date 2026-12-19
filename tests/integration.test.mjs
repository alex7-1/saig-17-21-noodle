import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze} from '../server/reviews-engine.js'
import {prepare} from '../server/reviews-import.js'
import {sentimentScores,available,combine} from '../server/review-sentiment.js'
import {localPicker} from '../server/services.js'
import {replyError} from '../server/reviews-policy.js'

test('17 · 店主选招牌、售完换品、成分问答、规格和忌口',()=>{
 const meal=(id,name,desc,category='面食')=>({id,name,desc,category,price:1200,active:true,opts:[{name:'加料',price:150}]})
 const all=[meal(1,'拌面','含小麦'),meal(2,'牛肉面','牛肉，葱花，微辣'),meal(3,'冰茶','不含酒精','饮品'),meal(4,'蛋酒','含酒精','饮品')]
 const ask=q=>localPicker(q,all,{sub:'牛肉面',open:true})
 assert.equal(ask('招牌面多少钱').choices[0].id,2)
 assert.match(ask('牛肉面配料有哪些').message,/葱花/)
 assert.match(ask('牛肉面加料多少').message,/1\.50/)
 assert.deepEqual(ask('不含酒精的饮品').choices.map(x=>x.id),[3])
 assert.deepEqual(ask('不辣的面').choices.map(x=>x.id),[1])
 assert.deepEqual(ask('有花生过敏怎么办').choices,[])
 all[1].soldout=true
 assert.equal(ask('店里主打多少钱').choices[0].id,1)
 assert.match(ask('牛肉面多少钱').message,/售罄/)
})
test('19 · 餐具和异物提醒优先，轻微建议可保留为中评',()=>{
 const texts=['饭里咬到一个硬物','鸡蛋有股怪怪的味，麻烦检查一下','勺子有个裂口还扎嘴']
 for(const text of texts){
  const profile=analyze(text)
  assert.equal(profile.action,'safe')
  assert.equal(profile.sentiment,'bad')
  assert.equal(replyError(profile.draft),'')
  assert.equal(combine(profile,{text},1,'good'),undefined)
 }
 const row=analyze('今天和以前不太一样，建议加个备注选项')
 assert.equal(row.sentiment,'neutral')
 assert.equal(combine(row,{text:'希望小碗也能选粗面'},0.001),undefined)
 assert.equal(combine(analyze('配送挺好',1),{text:'配送挺好',rating:1},0.999,'good'),undefined)
})
test('19 · 服务器模型对无星级短文本推理，隐私行跳过',{skip:!available()},async()=>{
 const rows=prepare(['这家的面又香又好吃，我还会来','这份面难吃死了，后悔下单','个人信息已隐藏，手机号请不要保存'])
 assert.equal(rows[2].masked,true)
 const scores=await sentimentScores(rows)
 assert.equal(scores.size,2)
 assert.ok(scores.get(rows[0].fingerprint)>0.7)
 assert.ok(scores.get(rows[1].fingerprint)<0.3)
 assert.equal(scores.has(rows[2].fingerprint),false)
})
