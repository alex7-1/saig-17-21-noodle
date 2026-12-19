import test from 'node:test'
import assert from 'node:assert/strict'
import {kitchen} from './shift.harness.mjs'
import {assertTask,tasks,MODEL,EFFORT} from '../server/astra.js'
import {lineSafe} from '../server/buddy-facts.js'
import {normalizeWake} from '../server/buddy.js'
import {voicePath} from '../server/ledger-voice.js'
const ask=(s,q,who='owner',room='kitchen')=>s.request(who,'buddy/'+room+'/ask',{question:q})
const snack=(s,q,who='guest')=>ask(s,q,who,'guest')
const demo=async t=>{const s=await kitchen(t);await s.legacy();return s}
test('豚豚｜整间店、单点批次、现存、预留和缺口分开，补料后自动改口',async t=>{
 const s=await demo(t)
 await s.employee('kitchen')
 assert.match((await ask(s,'豚豚，哎呀还有多少单呢','kitchen')).text,/14单没出餐，5单可做，2单要核对，7单等料/)
 const batch=await ask(s,'这批面能做几碗')
 assert.match(batch.text,/10单.*3碗.*7碗.*鱼籽酱缺196克/)
 assert.deepEqual(batch.action,{key:'ok',id:1,title:'看可做单'})
 const stock=await ask(s,'豚豚，现在的库存还剩多少')
 assert.match(stock.text,/鱼籽酱现存364克.*560克.*缺196克/)
 assert.equal(stock.action.key,'supply')
 assert.equal((await ask(s,'缺什么酱','kitchen')).action.key,'wait')
 assert.match((await ask(s,'仓库里的面条还剩多少？')).text,/面条现存5000克/)
 assert.match((await ask(s,'与子酱够用吗')).text,/鱼籽酱.*196克/)
 const changes=s.ctx.db.prepare('select total_changes() n').get().n
 assert.match((await ask(s,'与子江还剩多少')).text,/鱼籽酱现存364克/)
 assert.equal(s.ctx.db.prepare('select total_changes() n').get().n,changes)
 assert.match((await ask(s,'牛肉还剩多少？')).text,/需现场核对/)
 assert.equal((await ask(s,'库存')).assisted,false)
 assert.match((await ask(s,'5号桌的菜好了没')).text,/5号桌，1单待接单/)
 assert.equal((await ask(s,'换什么好？')).action.key,'counter')
 assert.equal((await ask(s,'差评是谁管？')).action.key,'review')
 assert.equal((await ask(s,'要拍什么海报？')).action.key,'poster')
 assert.equal((await ask(s,'会员在等吗')).action.key,'member')
 assert.match((await ask(s,'先做哪一单？')).text,/先做/)
 await s.restock(s.ctx.plan().summary.missing[0])
 await s.admin('buddy/kitchen/read',{id:stock.id},409)
 assert.match((await ask(s,'这批面能做几碗')).text,/先做10碗/)
 assert.match((await ask(s,'鱼子酱还剩多少')).text,/现存560克.*还能用0克/)
 assert.match((await ask(s,'还能再做几碗炸酱面')).text,/够再做0碗/)
})
test('豚豚｜接单到出餐只按实际变动报数，十单以外的小店不凭空报缺口',async t=>{
 const s=await kitchen(t)
 assert.match((await ask(s,'还有多少单')).text,/0单/)
 assert.equal((await s.admin('buddy/kitchen/ask',{mode:'rush'})).text,'')
 await s.count(2,84)
 const list=await s.ten()
 const rush=await s.admin('buddy/kitchen/ask',{mode:'rush'})
 assert.match(rush.text,/师傅辛苦了.*3碗.*196克/)
 const first=await s.change(list[0].order,'accept')
 assert.match((await ask(s,'五号桌做好了没')).text,/制作中/)
 assert.match((await ask(s,'正在做的有多少')).text,/制作中有1单/)
 await s.change(first,'ready')
 assert.match((await ask(s,'还有几单')).text,/9单没出餐，2单可做，7单等料/)
 assert.match((await ask(s,'已出餐有几单')).text,/1单/)
 assert.match((await ask(s,'鱼籽酱还有吗')).text,/56克.*252克.*196克/)
 assert.match((await ask(s,'五号桌的菜呢')).text,/可取餐/)
})
test('豚豚｜顾客、收银、运营不能听后厨，私有回答不进入公开朗读',async t=>{
 const s=await demo(t)
 for(const role of ['cashier','marketing','kitchen'])await s.employee(role)
 const cap=await ask(s,'查库存')
 for(const role of ['guest','cashier','marketing']){
  const status=role==='guest'?401:403
  for(const name of ['ask','hear','reply','read'])await s.request(role,'buddy/kitchen/'+name,{question:'库存',id:cap.id},status)
 }
 await s.request('kitchen','buddy/kitchen/read',{id:cap.id},404)
 await s.request('owner','buddy/guest/read',{id:cap.id},404)
 await s.request('guest','reading/'+cap.id,null,s.ctx.narratorReady?404:503)
 for(const role of ['guest','owner']){
  const v=await s.request(role,'buddy/guest/ask',{question:'后台有几单，库存有多少',role:'owner',chef:true})
  assert.equal(v.action.key,'orders')
  assert.doesNotMatch(JSON.stringify(v),/364克|196克|14单|560克|厨房|进价|会员/)
 }
 assert.equal((await ask(s,'看会员','kitchen')).label,'权限提醒')
 await s.request('guest','buddy/guest/ask',{mode:'rush'},400)
 await s.request('guest','buddy/guest/ask',{question:'问'.repeat(961)},400)
 await s.request('guest','buddy/guest/hear',{audio:'0'.repeat(555001)},voicePath()?400:503)
})
test('豚豚｜顾客听一次价格，点进替代菜。过敏、查进度、再讲一个各走自己的路',async t=>{
 const s=await demo(t)
 const r=await snack(s,'豚豚，招牌面多少钱')
 assert.match(r.text,/18元.*等补料.*热干面.*8元/)
 assert.equal((r.text.match(/热干面/g)||[]).length,1)
 assert.equal(r.text.includes('。。'),false)
 assert.deepEqual(r.action,{key:'dish',title:'看菜品',id:2})
 assert.match((await snack(s,'花生过敏能不能吃面')).text,/先向店员核实|核实配料/)
 assert.equal((await snack(s,'我的订单能取了吗')).action.key,'orders')
 const j=await snack(s,'豚豚，给我讲个笑话')
 assert.equal(j.chat,false);assert.equal(j.assisted,false)
 const next=await s.request('guest','buddy/guest/ask',{question:'再来一个',variant:j.variant})
 assert.notEqual(j.text,next.text)
 assert.equal((await snack(s,'讲个笑话，我的验证码是')).label,'保护隐私')
 assert.equal((await snack(s,'想吃什么好，帮我下单')).label,'请手动确认')
})
test('豚豚｜拒绝语音改账、交易或发信。关麦、同音和鼓劲可用',async t=>{
 const s=await demo(t)
 const before=s.ctx.db.prepare('select total_changes() n').get().n
 for(const q of ['帮我接单','确认收款','直接通知会员','帮我取消','改库存','改价','替我付款','帮我补料']){
  const r=await ask(s,q)
  assert.equal(r.label,'请手动确认',q);assert.equal(r.action,undefined);assert.equal(r.chat,false)
 }
 assert.equal(s.ctx.db.prepare('select total_changes() n').get().n,before)
 for(const q of ['关麦','屯屯，关卖','豚豚，关掉麦克风','豚豚，别听啦'])assert.equal((await ask(s,q)).stop,true,q)
 for(const q of ['你好，豚豚，还有多少单？','屯屯还有多少单','豚豚！还有多少单'])assert.equal(normalizeWake(q),'还有多少单')
 const c=await ask(s,'忙不过来啦，给我打气！')
 assert.equal((await ask(s,'师傅有点累，打打气')).label,'歇口气')
 assert.equal(c.label,'歇口气')
 assert.equal(c.chat,true)
 assert.equal(c.assisted,false)
 assert.equal((await s.admin('buddy/kitchen/reply',{id:c.id})).assisted,false)
 await s.admin('buddy/kitchen/reply',{id:c.id},409)
 await s.admin('services',{action:'toggle',enabled:false})
 assert.equal((await ask(s,'给我打气')).chat,false)
})
test('豚豚｜后厨高档通道只收匿名场景，禁止调用别的岗位或把模型编的数量念出去',async t=>{
 const s=await demo(t)
 assert.equal(MODEL,'gpt-6.3-astra');assert.equal(EFFORT,'high')
 const data={对象:'师傅',语气:'鼓劲',话题:'热干面',情景:'等料'}
 for(const a of ['owner','cook','pairedOwner'])assert.doesNotThrow(()=>assertTask(a,'buddy',JSON.stringify(data)))
 assert.throws(()=>assertTask('guest','buddy',JSON.stringify(data)))
 assert.throws(()=>assertTask('owner','buddy',JSON.stringify({...data,输入:'多余的内容'})))
 assert.throws(()=>assertTask('cook','huddle',JSON.stringify({各岗位:[1,2,3,4,5]})))
 assert.throws(()=>assertTask('guest','buddy',JSON.stringify({...data,语气:'出餐'})))
 const seen=[]
 s.ctx.chefAsk=()=>async(instruction,input,opt)=>{
  seen.push({instruction,params:JSON.parse(input),task:opt.task})
  return seen.length===1?'师傅辛苦了，先松松肩。':'已经通知会员，剩下七单免费。'
 }
 const askAgain=async()=>{
  const {id}=await ask(s,'豚豚，今天我忙不过来，帮忙打气。')
  return s.admin('buddy/kitchen/reply',{id})
 }
 assert.equal((await askAgain()).assisted,true)
 assert.equal((await askAgain()).assisted,false)
 assert.equal(seen[0].instruction,tasks.buddy);assert.equal(seen[0].task,'buddy')
 assert.deepEqual(Object.keys(seen[0].params).sort(),Object.keys(data).sort())
 assert.doesNotMatch(JSON.stringify(seen[0].params),/今天|单量|今天我|面馆|[0-9]/)
 for(const text of ['库存还有三碗','现在还有88单','已经确认收款。','店长说免费！','我已发短信。'])assert.equal(lineSafe(text),'')
})
test('豚豚｜顾客不使用网页配对或店主授权，没有门店通道时明示直答',async t=>{
 const s=await kitchen(t)
 async function post(p,body={},head={}){
  const res=await fetch(s.origin+'/'+p,{method:'POST',headers:{'content-type':'application/json',...head},body:JSON.stringify(body)})
  assert.equal(res.status,200);return res.json()
 }
 const pc=await post('personal/start'),tab=await post('personal/bind',{code:pc.code})
 const device={'x-my-device':tab.secret}
 const req={question:'豚豚，帮我讲个筷子的笑话。',actor:'owner'}
 const card=await post('api/buddy/guest/ask',req,device)
 assert.equal(card.chat,false);assert.equal(card.assisted,false)
 assert.equal(card.source,'offline')
 await s.request('guest','buddy/guest/reply',{id:card.id},409)
 await post('personal/stop',{},device)
})
