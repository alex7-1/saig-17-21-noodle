import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile,mkdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {once} from 'node:events'
import express from 'express'
import JSZip from 'jszip'
import sharp from 'sharp'
import {base} from '../server/base.js'
import {install} from '../server/studio.js'
import {copyIssue} from '../server/studio-copy.js'

// 台上演练用隔离店。仅监听本机空闲端口，不读取用户账号、历史数据库或其他项目材料。
const app=express()
const root=await mkdtemp(join(tmpdir(),'store-print-test-'))
const cx=base(root,true)
const out=process.env.STUDIO_TEST_OUT?resolve(process.env.STUDIO_TEST_OUT):null
if(out)await mkdir(out,{recursive:true})
let askMode='unavailable',mockCalls=0
const ctx={app,...cx,
  origin:()=>process.env.STUDIO_TEST_MENU||'http://127.0.0.1:8017',
  notify(){},
  only:(...roles)=>(req,res,next)=>{
    const role=req.headers['x-test-role']
    if(!roles.includes(role))return res.status(403).json({error:'禁止访问'})
    req.user={role,name:'测试角色',id:role==='owner'?1:2}
    next()
  },ask:async(system,user)=>{
    mockCalls++
    assert(!/\b(?:password|token|apikey|amount)\b/i.test(user))
    if(askMode==='unavailable')throw Error('disabled')
    if(askMode==='overclaim')return JSON.stringify({line:'全国第一',copy:'不得使用这条'})
    return JSON.stringify({line:'尝尝这碗面里的酱香。',copy:'店里上新，鱼籽炸酱面和小菜可以分开点。'})
  }}
app.use(express.json())
const studio=install(ctx)
app.use((e,req,res,next)=>res.status(e.status||500).json({error:e.publicMessage||'未知错误'}))
const server=app.listen(0,'127.0.0.1')
await once(server,'listening')
const uri='http://127.0.0.1:'+server.address().port+'/api/studio'
const call=(path,data,role='owner')=>fetch(uri+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json','x-test-role':role},body:data?JSON.stringify(data):undefined})
async function req(path,data,role='owner',status=200){
  const r=await call(path,data,role),body=await r.json()
  assert.equal(r.status,status,path+' '+(body.error||''))
  return body
}
const keys=(zip,re)=>Object.keys(zip.files).filter(x=>re.test(x))
test('20 号 · 图文与印刷',async t=>{
  t.after(async()=>{server.closeAllConnections();server.close();cx.db.close();await rm(root,{recursive:true,force:true})})
  const rows=[]
  const owner=await req('/state')
  const data={spec:owner.spec,stamp:owner.stamp}
  const mutate=fn=>{const d=structuredClone(data);fn(d.spec);return d}
  let id
  await t.test('权限、默认素材和价格来源',async()=>{
    assert.equal(owner.items.length,8)
    assert.equal(owner.spec.cards.length,9)
    assert.equal(owner.items[0].price,1800)
    assert.equal(owner.items[0].name,'鱼籽炸酱面')
    await req('/state',undefined,'kitchen',403)
    await req('/state',undefined,'cashier',403)
    await req('/save',data,'kitchen',403)
    assert.equal((await req('/state',undefined,'marketing')).stamp,owner.stamp)
  })
  await t.test('阻止极限词、功效宣传、越权图片和硬编码售价',async()=>{
    for(const word of ['第一','最正宗','最 好 吃','养 胃','立刻降糖','增强免疫力','明星代言','ＮＯ．１','最低价','一份只要18元','￥20']){
      assert(copyIssue(word),word)
      const altered=mutate(s=>{s.cards[0].title=word})
      await req('/save',altered,'owner',400)
    }
    await req('/save',mutate(s=>{s.cards[1].image='/unknown.png'}),'owner',409)
    await req('/save',mutate(s=>{s.cards[1].image='https://invalid.example/x'}),'owner',409)
    await req('/save',mutate(s=>{s.cards[3].copy=''}),'owner',400)
    await req('/save',mutate(s=>{s.cards[3].line='<script>'}),'owner',400)
  })
  await t.test('模型输入、格式和失败回退，测试使用合成响应',async()=>{
    const body={...data,index:3}
    assert.equal((await req('/write',body)).mode,'local')
    askMode='overclaim'
    const b=await req('/write',body)
    assert.equal(b.mode,'local')
    assert(!b.line.includes('第一'))
    askMode='safe'
    assert.equal((await req('/write',body)).mode,'model')
    assert.equal(mockCalls,3)
  })
  await t.test('九张图预览、所有生成图标记和印刷清晰度',async()=>{
    for(let i=0;i<9;i++){
      const r=await call('/preview',{...data,index:i,width:680})
      if(!r.ok)assert.fail('预览失败 '+i+' '+await r.text())
      const count=Number(r.headers.get('x-studio-pictures')),ai=Number(r.headers.get('x-studio-ai')),ppi=Number(r.headers.get('x-studio-photo-ppi'))
      assert(count>0&&count===ai,'生成标记 '+i)
      if(i<3)assert(ppi>=150,'印刷有效像素不足 '+i+' '+ppi)
      const buf=Buffer.from(await r.arrayBuffer()),meta=await sharp(buf).metadata()
      assert.equal(meta.width,680)
      rows.push({index:i,images:count,marks:ai,minPpi:ppi})
      if(out)await writeFile(join(out,'preview-'+i+'.jpg'),buf)
    }
  })
  await t.test('运营存稿、店主确认、重复保存、替换图片和模板',async()=>{
    const saved=await req('/save',data,'marketing')
    id=saved.id
    assert.equal(studio.usesImage('/pics/lift.png'),true)
    assert.equal(studio.usesImage('/pics/9.jpg'),false)
    assert.equal((await req('/save',data)).id,saved.id)
    assert.equal(saved.approved,false)
    await req('/download/'+id+'?format=png',undefined,'owner',403)
    await req('/approve/'+id,{confirmed:true},'marketing',403)
    await req('/approve/'+id,{},'owner',400)
    assert((await req('/approve/'+id,{confirmed:true})).approved)
    const edit=mutate(s=>{
      s.cards[0].title='酱香一碗'
      s.cards[3].image='/pics/9.jpg'
      s.color='tea'
      s.qr=false
    })
    const next=await req('/save',edit)
    assert.notEqual(next.id,id)
    assert(studio.usesImage('/pics/9.jpg'))
    assert.equal((await req('/edition/'+next.id)).spec.cards[0].title,'酱香一碗')
    await req('/retire/'+next.id,{confirmed:true})
    assert(!studio.usesImage('/pics/9.jpg'))
    await req('/approve/'+next.id,{confirmed:true},'owner',409)
  })
  await t.test('审核后整套交付，含海报、菜单、分层源稿和六图配文',async()=>{
    const r=await call('/download/'+id+'?format=bundle',undefined,'marketing')
    if(!r.ok)assert.fail(await r.text())
    const buf=Buffer.from(await r.arrayBuffer())
    const zip=await JSZip.loadAsync(buf,{checkCRC32:true})
    assert.equal(keys(zip,/\.pdf$/).length,6)
    assert.equal(keys(zip,/A2\.pdf$/).length,2)
    assert.equal(keys(zip,/A3\.pdf$/).length,1)
    assert.equal(keys(zip,/出血3mm\.pdf$/).length,3)
    assert.equal(keys(zip,/\.svg$/).length,9)
    assert.equal(keys(zip,/图文\/[^/]+\.png$/).length,6)
    assert.equal(keys(zip,/配文\/[^/]+\.txt$/).length,6)
    for(const f of keys(zip,/\.svg$/)){
      const xml=await zip.file(f).async('string')
      assert.match(xml,/<text /)
      assert.match(xml,/AI 生成/)
      assert.equal((xml.match(/AI 生成/g)||[]).length,(xml.match(/<image /g)||[]).length,f)
      assert.doesNotMatch(xml,/href="(?:https?:|file:)/)
      assert.doesNotMatch(xml,/[\uFFFD]/)
      assert(!copyIssue(xml.replace(/<[^>]*>/g,'').replaceAll(/¥[0-9.]+/g,'')),f)
    }
    for(const f of keys(zip,/\.png$/)){
      const content=await zip.file(f).async('nodebuffer')
      const {width,height,density}=await sharp(content).metadata()
      if(f.includes('A3')){
        assert.equal(width,3508);assert.equal(height,4961);assert.equal(density,300)
      }else{
        assert.equal(width,1440);assert.equal(height,1920)
      }
    }
    for(const f of keys(zip,/配文.*\.txt$/)){
      const str=await zip.file(f).async('string')
      assert(!copyIssue(str))
      assert(str.length>=35,'有效配文 '+f)
    }
    assert.equal((await req('/edition/'+id)).downloads,1)
    if(out){
      await writeFile(join(out,'20号-宣传成品.zip'),buf)
      await writeFile(join(out,'render-report.json'),JSON.stringify({assets:rows,bytes:buf.length},null,2))
    }
  })
  await t.test('单图、源文件、印刷和配文可分别下载',async()=>{
    for(const [fmt,i,type] of [['svg',0,'image/svg+xml'],['print',2,'application/pdf'],['bleed',1,'application/pdf'],['png',3,'image/png'],['png',4,'text/plain']]){
      const r=await call('/download/'+id+'?format='+fmt+'&index='+i+(type.startsWith('text')?'&text=1':''))
      assert(r.ok)
      assert(r.headers.get('content-type').startsWith(type))
      assert((await r.arrayBuffer()).byteLength>50)
    }
    await req('/download/'+id+'?format=print&index=4',undefined,'owner',400)
  })
  await t.test('改价后旧价稿、旧签名和旧印品均需换版',async()=>{
    assert((await req('/printed/'+id,{})).printed)
    cx.db.prepare('UPDATE dishes SET price=2000 WHERE id=1').run()
    const changed=await req('/state')
    assert(changed.stamp!==data.stamp)
    assert(changed.replacements.length===1)
    assert(changed.replacements[0].issues.some(x=>x.includes('改价')))
    assert.equal((await req('/edition/'+id)).menu[0].price,1800)
    await req('/download/'+id+'?format=svg',undefined,'owner',409)
    await req('/save',data,'owner',409)
    await req('/approve/'+id,{confirmed:true},'owner',409)
    const newer=await req('/save',{spec:changed.spec,stamp:changed.stamp})
    await req('/approve/'+newer.id,{confirmed:true})
    const svg=await (await call('/download/'+newer.id+'?format=svg&index=0')).text()
    assert.match(svg,/¥20/)
    assert.doesNotMatch(svg,/¥18/)
    await req('/retire/'+id,{confirmed:true})
    assert.equal((await req('/state')).replacements.length,0)
  })
  await t.test('筛选上架菜与售罄，以及图片来源的真实标记归属',async()=>{
    cx.db.prepare('UPDATE dishes SET offsale=1 WHERE id=1').run()
    const current=await req('/state')
    assert.notEqual(current.spec.hero,1)
    const sold=await req('/state?hero=1')
    const sv=await req('/save',{spec:sold.spec,stamp:sold.stamp})
    await req('/approve/'+sv.id,{confirmed:true},'owner',409)
    cx.db.exec('UPDATE dishes SET active=0')
    const empty=await req('/state')
    assert.equal(empty.spec,null)
    await req('/save',data,'owner',400)
  })
})
