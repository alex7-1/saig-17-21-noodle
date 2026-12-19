import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze} from '../server/reviews-engine.js'
import {prepare} from '../server/reviews-import.js'
import {redact,replyError,hasPrivacy} from '../server/reviews-policy.js'
import {billingConcern} from '../server/review-alerts.js'

const inspect=s=>analyze(prepare([s])[0].text)
test('问法和习惯的区别，收费疑问与出餐事项分开',()=>{
  assert.equal(inspect('我平时不怎么吃面，这家的味道蛮好，已经回购了。').sentiment,'good')
  assert.equal(inspect('面全泡烂了，这让人怎么吃？').sentiment,'bad')
  for(const s of ['同一笔费用怎么被收了两次钱','这单重复收费了，请查查','好像又扣了一笔']){
    assert.ok(billingConcern(s))
    const r=inspect(s)
    assert.equal(r.sentiment,'bad')
    assert.match(r.draft,/核实|核对/)
  }
  for(const s of ['担心重复扣款','并没有重复收费','问了两次价格','多给了一份煎蛋'])assert.equal(billingConcern(s),false)
  assert.equal(inspect('没找到额外加的煎蛋，怎么处理？').action,'addon')
  for(const s of ['面条里有一小段扎带，还被重复扣款','饮料里面有一颗螺丝，同一笔收了两次钱','收货人仅供测试反映面条里有扎带而且重复扣款']){
    const r=inspect(s)
    assert.ok(billingConcern(redact(s).text))
    assert.equal(r.action,'safe')
    assert.equal(r.sentiment,'bad')
  }
})
test('量词保留，个人标记仍然隐藏，同句安全提示不会连带消失',()=>{
  for(const s of ['汤里夹出一小段铁丝','多套一层塑料袋','汤汁一路漏到外面','省得我再问一次'])assert.equal(hasPrivacy(s),false)
  for(const s of ['小段师傅给的餐','有人说我的名字','我住在演练宿舍楼','请看收货人','送到一层楼梯口'])assert.equal(hasPrivacy(s),true)
  const hidden=redact('联系人仅供测试吃出一小段扎带，给餐厅提个醒！')
  assert.equal(hidden.masked,true)
  assert.ok(!hidden.text.includes('仅供测试')&&!hidden.text.includes('联系人'))
  const r=analyze(hidden.text)
  assert.equal(r.action,'safe')
  assert.equal(r.sentiment,'bad')
  assert.match(r.draft,/停止食用/)
})
test('食材和异物问题优先于服务表扬，否定和正常酸味不能误触发',()=>{
  for(const s of ['配酱很足但米粉里夹着螺丝钉','服务满意，排骨汤喝起来已经酸了，不敢再喝','餐具齐了，面里有一小段胶带','送来很快，汤里有碎玻璃']){
    const r=inspect(s)
    assert.equal(r.sentiment,'bad',s)
    assert.equal(r.action,'safe',s)
    assert.match(r.draft,/停止食用/)
  }
  for(const s of ['酸梅汤酸甜爽口，特别好喝','封口完好，没发现异物','面里没有任何异物，很干净','吃完没什么怪味，味道很好'])assert.notEqual(inspect(s).action,'safe',s)
})
test('明细少送与错装有核单要求，改进建议不当成缺货',()=>{
  for(const s of ['花钱买了四碗面只领到三碗','订了三瓶饮料拿到两瓶','给我发成别人的菜了']){
    const r=inspect(s)
    assert.equal(r.action,'count',s)
    assert.equal(r.sentiment,'bad',s)
  }
  assert.equal(inspect('加粉要是能选半份更方便').sentiment,'neutral')
  assert.equal(inspect('饭盒要是能少用一层塑料袋更环保').sentiment,'neutral')
})
test('区分味道担忧和实际感受，两种备选草稿不补写原文没有的菜品',()=>{
  for(const s of ['之前担心面太辣，没想到拌起来正好，很喜欢！','本来怕酱太咸，结果拌开正合口味。'])assert.equal(inspect(s).sentiment,'good')
  assert.equal(inspect('没什么惊喜但也没踩雷，就是普通的一顿饭。').sentiment,'neutral')
  for(const [text,anchor,without] of [['排骨藕汤清爽不腻，挺喜欢',/汤/,/送到|保温/],['炸酱真好吃',/炸酱/,/鱼籽/],['鱼籽配黄瓜丝很香，特别喜欢',/鱼籽/,/拍黄瓜/]]){
    for(const n of [0,1]){
      const r=analyze(text,null,null,n)
      assert.match(r.draft,anchor)
      assert.doesNotMatch(r.draft,without)
      assert.equal(replyError(r.draft),'')
    }
  }
})
