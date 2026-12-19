import {createApp} from '../server.js';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,existsSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const folder=path.resolve(process.env.REVIEW_EVIDENCE_DIR||path.join(tmpdir(),'review19-check'));
mkdirSync(folder,{recursive:true});
const root=mkdtempSync(path.join(folder,'.temporary-store-'));
const integration=process.env.REVIEWS_APP_UI==='1';
const data={testMode:integration?'staff':'mount',time:new Date().toISOString(),mode:'无真实商家连接',checks:[],widths:[],errors:[]};
function proved(message){data.checks.push(message);console.log(message);}
async function start(demo){
  const ctx=createApp({demo,dataDir:path.join(root,demo?'demo':'manual')});
  const server=ctx.app.listen(0,'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const password=()=>randomBytes(20).toString('hex')+'k9';
  function browserAccount(username){const account={username};account['password']=password();return account}
  const owner=browserAccount('owner');
  const kitchen=browserAccount('kitchen');
  async function authorize(profile,mode='claim'){
    const request=profile.request;
    const login=mode==='claim'?{...owner,claim:readFileSync(ctx.access.claimFile,'utf8').trim()}:mode==='kitchen'?kitchen:owner;
    const response=await request.post(origin+(mode==='claim'?'/api/setup':'/api/login'),{data:login});
    assert.equal(response.status(),200,'门店内登录');
    if(mode==='claim'){
      const add=await request.post(origin+'/api/staff',{data:{...kitchen,name:'演练后厨',role:'kitchen'}});
      assert.equal(add.status(),200);
    }
  }
  const stop=()=>{server.close();server.closeAllConnections();ctx.dispose();};
  return {origin,authorize,stop};
}
const server=await start(true);
const store=await start(false);
const browser=await chromium.launch({channel:process.env.PW_CHANNEL||'chrome',headless:true});
const selector=op=>'[data-rv="'+op+'"]';
async function openPage(shop,width,height,mode='owner'){
  const bc=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<700,isMobile:width<700,
    locale:'zh-CN',permissions:['clipboard-read','clipboard-write']});
  await shop.authorize(bc,mode);
  const p=await bc.newPage();p.setDefaultTimeout(7500);
  p.on('pageerror',e=>{data.errors.push(e.name);console.error('browser',e.name,e.message?.slice(0,90));});
  p.on('request',r=>{if(!r.url().startsWith(shop.origin)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))data.errors.push('unexpected network');});
  // 主页面未整合时也可独立验证，把原生前端直接挂在与主服务同源的临时容器。
  if(!integration){
    const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name=viewport content="width=device-width,initial-scale=1"><link rel=stylesheet href="/base.css"><link rel=stylesheet href="/reviews.css"><style>main{max-width:1200px;margin:auto;padding:22px 16px}h1{margin-bottom:18px}</style><main><h1>评价处理</h1><section id="root"></section></main><script type="module" src="/test-mount.js"></script>';
    await p.route('**/review-check',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));
    await p.route('**/test-mount.js',r=>r.fulfill({contentType:'text/javascript; charset=utf-8',body:"import {mount} from './reviews.js';import {events} from './shared.js';const a=new AbortController();events(true);await mount(document.getElementById('root'),{signal:a.signal});"}));
    await p.goto(shop.origin+'/review-check');
  }else await p.goto(shop.origin+'/staff#reviews');
  await p.locator('.rv-attention').waitFor();
  return p;
}

async function ensureLayout(p,stage){
  const size=await p.evaluate(()=>{
    const width=document.documentElement.clientWidth;
    const overs=[...document.querySelectorAll('.rv *, .rv-pop *')].filter(el=>el.getBoundingClientRect().width && (el.getBoundingClientRect().left< -1 || el.getBoundingClientRect().right>width+1)).map(x=>x.className?.baseVal||x.className||x.tagName);
    return {width,content:document.documentElement.scrollWidth,overs:overs.slice(0,5)};
  });
  data.widths.push({stage,...size});assert.equal(size.width,size.content);assert.equal(size.overs.length,0,'内容越界 '+JSON.stringify(size));
}
const capture=async(p,name)=>{
  await p.evaluate(()=>document.fonts.ready);
  await p.locator('#toast.visible').waitFor({state:'hidden',timeout:5000});
  await p.evaluate(async()=>{const toast=document.querySelector('#toast');if(toast)await Promise.all(toast.getAnimations().map(x=>x.finished.catch(()=>{})));});
  await p.screenshot({path:path.join(folder,name+'.png'),animations:'disabled'});
};
const click=async(p,op,first=false)=>{
  const loc=p.locator(selector(op));await (first?loc.first():loc).click();
};
const popup=async(p)=>{await p.locator('dialog[open] [data-pop="ok"]').click();await p.locator('dialog[open]').waitFor({state:'hidden'});};
const cf=async(p)=>{await p.locator('dialog[open] [data-yes]').click();await p.locator('dialog[open]').waitFor({state:'hidden'});};
const header=p=>p.locator('.rv-attention');
try{
  const p=await openPage(server,1440,952,'claim');
  const m=await openPage(server,390,844);
  const staff=await browser.newContext();await server.authorize(staff,'kitchen');
  const kitchen=staff.request;
  const owner=p.context().request;
  const a=server.origin+'/api';
  assert.equal(await p.locator('.rv-line').count(),50);
  await ensureLayout(p,'inbox');await ensureLayout(m,'inbox');
  await capture(p,'19-desktop');await capture(m,'19-mobile');
  await m.locator('[data-tone=bad]').click();
  await m.waitForFunction(()=>document.querySelectorAll('.rv-line').length===18);
  await click(m,'select',true);
  await m.locator('textarea[data-f=draft]').waitFor();
  await capture(m,'19-draft');
  await ensureLayout(m,'detail');
  for(const width of [320,360,375,414,768,853,930,1024]){
    await m.setViewportSize({width,height:820});
    await ensureLayout(m,'detail');
  }
  await m.setViewportSize({width:390,height:844});
  proved('电脑与手机布局检测，分类筛选及逐条打开');
  const draft=m.locator('[data-f=draft]');
  const initial=await draft.inputValue();
  await click(m,'rewrite');
  await m.waitForFunction(t=>document.querySelector('[data-f=draft]').value!==t,initial);
  await draft.fill('诱导刷好评返现，不允许保存。');await click(m,'save');
  await m.locator('[data-hint]:not([hidden])').waitFor();
  await draft.fill('酱盒渗漏，耽误您用餐很抱歉。我们会复核封口，先查密封再装袋。');
  await click(m,'save');
  await m.waitForFunction(()=>document.querySelector('.rv-wordline').textContent.includes('手动编辑'));
  await click(m,'approve');await ensureLayout(m,'confirm');
  await capture(m,'19-confirm');
  await popup(m);
  await m.locator(selector('send')).waitFor();
  assert.match(await m.locator('.rv-state').innerText(),/模拟发送/);
  await click(m,'copy');
  await m.waitForFunction(()=>document.querySelector('#toast')?.textContent?.includes('复制'));
  assert.match(await m.evaluate(()=>navigator.clipboard.readText()),/酱盒渗漏/);
  await click(m,'reopen');await cf(m);
  await m.locator(selector('approve')).waitFor();
  assert.equal(await m.locator(selector('send')).count(),0);
  await click(m,'approve');await popup(m);
  await click(m,'send');await popup(m);
  await m.waitForFunction(()=>document.querySelector('.rv-state')?.textContent.includes('已完成演练'));
  await capture(m,'19-simulated');
  proved('换稿、拒绝不当宣传、保存修改、确认、复制、撤回、再确认与模拟发送');
  await click(m,'task');await popup(m);
  await m.waitForFunction(()=>document.body.innerText.includes('后厨处理中'));
  const info=await (await kitchen.get(a+'/summary')).json();
  assert.equal(info.alerts.length,1);
  assert.deepEqual(Object.keys(info.alerts[0]),['id','text']);
  assert.equal((await kitchen.get(a+'/reviews')).status(),403);
  const finished=await kitchen.post(a+'/reviews/tasks/'+info.alerts[0].id+'/done',{data:{}});
  assert.equal(finished.status(),200);
  await m.locator(selector('closeTask')).waitFor();
  await capture(m,'19-task');await click(m,'closeTask');await cf(m);
  await m.waitForFunction(()=>document.body.innerText.includes('复查通过'));
  proved('真实后厨账号隔离、接收整改、完成后实时通知店主、店主复查');
  await click(m,'back');
  await m.locator('.rv-filters').waitFor();
  const down=p.waitForEvent('download');await click(p,'export');
  const file=await down;
  const csv=readFileSync(await file.path(),'utf8');
  assert.ok(csv.includes('酱盒渗漏')&&csv.split('\n').length===2);
  await file.delete();
  proved('导出确认稿确实下载，未确认评价未混入');
  await click(p,'import');
  const csvPayload='评价编号,评价内容,评分\nEXAMPLE_A,"炸酱面外卖，碗底破了，汤洒了一袋",1\nEXAMPLE_B,"豆皮真好吃",5';
  await p.locator('dialog [type=file]').setInputFiles({name:'演练导入.csv',mimeType:'text/csv',buffer:Buffer.from(csvPayload)});
  await p.waitForFunction(()=>document.querySelector('.rv-import')?.value.includes('EXAMPLE_A'));
  const t0=performance.now();
  await popup(p);
  await m.waitForFunction(()=>document.body.innerText.includes('碗底破了'));
  if(integration)await m.waitForFunction(()=>!document.querySelector('#flash').hidden&&document.querySelector('#flash').innerText.includes('新差评'));
  data.alertMs=Math.round(performance.now()-t0);
  assert.ok(data.alertMs<2500);
  await capture(p,'19-import');
  if(integration){
    const fresh=p.locator('#flash .dismiss');
    assert.equal(await fresh.count(),1);
    await p.locator(selector('import')).click({trial:true,timeout:1300});
    await fresh.click();
    assert.equal(await p.locator('#flash').isHidden(),true);
    proved('跨设备主动显示新差评提醒，横条不再遮挡导入按钮且可关闭');
  }
  assert.match(await header(p).innerText(),/18 条差评/);
  await click(p,'import');
  await p.locator('.rv-import').fill(csvPayload);await popup(p);
  assert.equal((await (await owner.get(a+'/reviews')).json()).total,52);
  proved('表格上传、再次粘贴去重，另一浏览器收到差评变动耗时 '+data.alertMs+' 毫秒');
  await p.locator('[data-f=search]').fill('豆皮');
  // 原有两条豆皮评价，本次表格新增一条，重复导入不再增加。
  await p.waitForFunction(()=>document.querySelectorAll('.rv-line').length===3);
  await p.locator('[data-f=search]').fill('');
  await p.waitForFunction(()=>document.querySelectorAll('.rv-line').length===52);
  await click(p,'category');await p.locator('dialog [data-new-tone]').selectOption('neutral');await popup(p);
  await p.waitForFunction(()=>document.querySelector('.rv-cat')?.textContent.includes('中评'));
  await click(p,'skip');await cf(p);
  await p.locator(selector('reopen')).waitFor();
  proved('关键词搜索、手动改分类、暂不回复与保留草稿');
  const live=await openPage(store,360,780,'claim');
  await ensureLayout(live,'empty');
  await click(live,'import',true);
  await live.locator('.rv-import').fill('模拟验证材料，给错了餐，面送错了。');
  await popup(live);
  await click(live,'approve');await popup(live);
  assert.equal(await live.locator(selector('send')).count(),0);
  assert.equal(await live.locator(selector('manual')).count(),1);
  await live.locator(selector('copy')).waitFor();
  await ensureLayout(live,'manual');
  await capture(live,'19-manual');
  await click(live,'manual');await popup(live);
  await live.waitForFunction(()=>document.querySelector('.rv-state')?.textContent.includes('未收到平台回执'));
  proved('空白门店只能复制和登记人工结果，不伪造平台回执');
  assert.equal(data.errors.length,0);
  proved('未请求外部服务，浏览器脚本错误数为零');
}finally{
  writeFileSync(path.join(folder,'browser.json'),JSON.stringify(data,null,2)+'\n','utf8');
  await browser.close();
  server.stop();store.stop();
  if(path.dirname(root)===folder && path.basename(root).startsWith('.temporary-store-') && existsSync(root))rmSync(root,{recursive:true,force:true,maxRetries:3});
}
