import {Worker} from 'node:worker_threads'
import {createHash} from 'node:crypto'
import {plateNames,copyIssue,blocked,defaults,limits,writeWithModel,related} from './studio-copy.js'

const hash=obj=>createHash('sha256').update(JSON.stringify(obj)).digest('hex')
const imageUrl=p=>String(p?.url||'')
const yes=(v)=>v===true||v===1
const plain=(x,n=145)=>String(x??'').trim().slice(0,n)
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const draftSummary=source=>({items:source.items,store:source.store,link:source.link,demo:source.demo})
const now=()=>new Date().toISOString()
const asNumber=(n)=>Number.isSafeInteger(Number(n))?Number(n):-1

function sceneSource(ctx,req) {
  const {store,menu,images,origin,demo}=ctx
  const paused=ctx.plan?.().paused||[]
  const shop=store()
  const pictures=images().filter(p=>imageUrl(p)).map(p=>({url:p.url,ai:yes(p.ai),name:plain(p.name||'菜品图',50)}))
  const byUrl=new Map(pictures.map(x=>[x.url,x]))
  const items=menu().filter(x=>yes(x.active)).map(p=>{
    const photo=byUrl.get(p.image)
    const ai=!!photo?.ai||yes(p.ai)
    if(p.image&&!photo){
      const v={url:p.image,ai,name:plain(p.name,50)}
      pictures.push(v)
      byUrl.set(v.url,v)
    }else if(photo&&ai)photo.ai=true
    const held=paused.some(d=>d.id===p.id)
    return {id:Number(p.id),name:plain(p.name),category:plain(p.category,50),price:Number(p.price),
      image:plain(p.image,320),ai,soldout:yes(p.soldout)||p.stock===0||held,...(held?{wait:true}:{})}
  })
  let link=''
  try{
    const u=new URL(origin(req))
    if(!u.username&&!u.password&&/^https?:$/.test(u.protocol)&&!u.search&&!u.hash){
      link=u.origin+u.pathname.replace(/\/+$/,'')+'/'
    }
  }catch{}
  const data={
    demo:!!demo,items,images:pictures,link,paused,
    store:{name:plain(shop.name||'门店'),city:plain(shop.city||'',32),hours:plain(shop.hours||'',46)}
  }
  data.stamp=hash(draftSummary(data))
  return data
}
function checked(ctx,source,body) {
  const {fail}=ctx
  if(!source.items.length)fail(400,'请先上架一道菜')
  if(source.items.length>160)fail(400,'单套菜单最多可排 160 道菜')
  if(body?.stamp!==source.stamp)fail(409,'菜单已更新，请重新同步')
  const s=body.spec
  if(!s||typeof s!=='object'||!Array.isArray(s.cards)||s.cards.length!==9)fail(400,'请核对整套稿件')
  if(!source.items.some(x=>x.id===s.hero))fail(409,'主推菜已下架，请换一道')
  if(!['classic','tea','plum'].includes(s.color))fail(400,'请选择配色')
  if(s.qr&&!source.link)fail(400,'请先设置点单地址')
  const invalidMenu=blocked([source.store.name,source.store.hours,...source.items.map(p=>p.name+' '+p.category)].join(' '))
  if(invalidMenu)fail(400,'门店资料中有不合适的内容，'+invalidMenu)
  const fields=(value,name,max,allowLines=false)=>{
    if(typeof value!=='string'||!value.trim())fail(400,'请填写'+name)
    const text=value.normalize('NFC').trim()
    if([...text].length>max)fail(400,name+'请控制在 '+max+' 字内')
    if((!allowLines&&/[\n\r]/.test(text))||/[\u0000-\u0009\u000B-\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069<>]/u.test(text))fail(400,'请去掉特殊符号')
    const issue=copyIssue(text)
    if(issue)fail(400,issue)
    return text
  }
  const cards=s.cards.map((c,i)=>{
    if(!c||typeof c!=='object')fail(400,'请核对稿件')
    if(c.image&&!source.images.some(m=>m.url===c.image))fail(409,'该图已移出图库，请重新选图')
    return {title:fields(c.title,'标题',limits.title),line:fields(c.line,'短句',limits.line),image:c.image||'',
      copy:i<3?'':fields(c.copy,'配文',limits.copy,true)}
  })
  return {hero:s.hero,color:s.color,qr:!!s.qr,cards}
}
function reasons(data,source,qr){
  const list=[]
  if(!same(data.store,source.store))list.push('门店资料已改')
  if(qr&&data.link!==source.link)list.push('点单地址已改')
  const current=new Map(source.items.map(p=>[p.id,p]))
  for(const item of data.items){
    const next=current.get(item.id)
    if(!next)list.push(item.name+'已下架')
    else if(next.price!==item.price)list.push(item.name+'已改价')
    else if(next.image!==item.image||next.ai!==item.ai)list.push(item.name+'已换图')
    else if(next.soldout!==item.soldout||!!next.wait!==!!item.wait)list.push(item.name+'供应已变')
    else if(!same(item,next))list.push(item.name+'资料已改')
    current.delete(item.id)
  }
  if(current.size)list.push('新增 '+current.size+' 道菜')
  if(!list.length&&!same(data.items,source.items))list.push('菜品顺序已改')
  return list
}
function details(row,source) {
  const snapshot=JSON.parse(row.snapshot),spec=JSON.parse(row.spec)
  const issues=reasons(snapshot,source,spec.qr)
  if(spec.cards.some(c=>c.image&&!source.images.some(x=>x.url===c.image)))issues.push('原图已移除')
  const stale=!!issues.length
  return {
    id:row.id,hero:snapshot.items.find(i=>i.id===spec.hero)?.name||'门店宣传',
    title:spec.cards[0].title,approved:!!row.approved,created:row.created,
    retired:!!row.retired,printed:!!row.printed,downloads:row.downloads,
    stale,issues,replace:stale&&!!row.printed&&!row.retired
  }
}
function needed(spec,source,format,index,page) {
  const set=new Set()
  const hero=source.items.find(i=>i.id===spec.hero)
  const {side,drink}=related(source.items,hero)
  const all=format==='bundle'
  if(all||index===2){
    const list=all||['print','bleed'].includes(format)?source.items:source.items.slice(page*8,page*8+8)
    for(const p of list)set.add(p.image)
  }
  if(all||index!==2)set.add(hero.image)
  if(all||[6,8].includes(index))set.add(side?.image)
  if(all||[7,8].includes(index))set.add(drink?.image)
  if(all)spec.cards.forEach(c=>set.add(c.image))
  else set.add(spec.cards[index]?.image)
  return [...set].filter(Boolean)
}
function pool(){
  const backlog=[]
  let thread=null,current=null,idle=null,kill=null
  const finish=result=>{
    clearTimeout(kill)
    current?.done(result)
    current=null
    if(backlog.length)return next()
    if(thread){
      thread.unref()
      idle=setTimeout(()=>{
        const old=thread;thread=null
        old?.terminate().catch(()=>{})
      },180000)
      idle.unref()
    }
  }
  const start=()=>{
    const w=new Worker(new URL('./studio-exports.js',import.meta.url),{execArgv:[]})
    thread=w
    w.on('message',r=>{if(w===thread)finish(r)})
    const stop=()=>{
      if(w!==thread)return
      thread=null
      finish({error:'排版服务刚重启，请重试'})
    }
    w.on('error',stop);w.on('exit',stop)
  }
  function next(){
    clearTimeout(idle)
    if(current||!backlog.length)return
    current=backlog.shift()
    if(!thread)start()
    thread.ref()
    thread.postMessage(current.job)
    kill=setTimeout(()=>{
      const old=thread;thread=null
      old?.terminate().catch(()=>{})
      finish({error:'生成超时，请分开下载'})
    },current.job.format==='bundle'?120000:50000)
  }
  return job=>new Promise(done=>{
    if(backlog.length>=14)return done({error:'生成任务较多，稍后再试'})
    backlog.push({job,done})
    next()
  })
}
export function install(ctx) {
  const {app,db,only,fail,audit,notify,imagePath}=ctx
  const work=pool()
  const allowed=only('owner','marketing'),owner=only('owner')
  db.exec('CREATE TABLE IF NOT EXISTS s_editions(id INTEGER PRIMARY KEY AUTOINCREMENT, spec TEXT NOT NULL, snapshot TEXT NOT NULL, fingerprint TEXT NOT NULL, created TEXT NOT NULL, made_by INTEGER NOT NULL, approved TEXT, approved_by INTEGER, printed TEXT, downloads INTEGER NOT NULL DEFAULT 0, retired TEXT)')
  db.exec('CREATE INDEX IF NOT EXISTS s_edition_hash ON s_editions(fingerprint)')
  let imageUses=null
  const find=id=>{
    const row=db.prepare('SELECT * FROM s_editions WHERE id=?').get(asNumber(id))
    if(!row)fail(404,'没有找到这份稿件')
    return row
  }
  const area='/api/studio'
  app.get(area+'/state',allowed,(req,res)=>{
    const s=sceneSource(ctx,req)
    const offset=Math.max(0,asNumber(req.query.offset||0))
    const versions=db.prepare('SELECT * FROM s_editions ORDER BY id DESC LIMIT 25 OFFSET ?').all(offset)
    const prev=db.prepare('SELECT * FROM s_editions WHERE printed IS NOT NULL AND retired IS NULL ORDER BY id DESC').all()
    const total=db.prepare('SELECT COUNT(*) count FROM s_editions').get().count
    const replacements=prev.map(row=>details(row,s)).filter(r=>r.replace)
    res.json({...s,versions:versions.map(v=>details(v,s)),total,offset,replacements,plateNames,limits,spec:defaults(s,asNumber(req.query.hero))})
  })
  app.get(area+'/edition/:id',allowed,(req,res)=>{
    const row=find(req.params.id)
    const s=sceneSource(ctx,req)
    res.json({...details(row,s),spec:JSON.parse(row.spec),menu:JSON.parse(row.snapshot).items})
  })
  app.post(area+'/write',allowed,async(req,res)=>{
    const s=sceneSource(ctx,req),draft=checked(ctx,s,req.body)
    if(s.paused.some(d=>d.id===draft.hero))fail(409,'主推菜正在等补料，请换一道')
    const i=asNumber(req.body.index)
    if(i<0||i>=plateNames.length)fail(400,'请选择稿件')
    const info=ctx.menu().find(d=>d.id===draft.hero&&d.active)
    const source={...s,items:s.items.map(item=>item.id===info?.id?{...item,desc:info.desc}:item)}
    const result=await writeWithModel({ask:ctx.askFor?.(req,res)||ctx.ask},source,draft,i)
    if(ctx.resolveSession&&!ctx.resolveSession(req.sessionID))fail(401,'请重新登录')
    if(sceneSource(ctx,req).stamp!==s.stamp||ctx.menu().find(d=>d.id===draft.hero&&d.active)?.desc!==info?.desc)fail(409,'菜单有变，请刷新重写')
    res.json(result)
  })
  app.post(area+'/save',allowed,(req,res)=>{
    const s=sceneSource(ctx,req),draft=checked(ctx,s,req.body)
    const snapshot=draftSummary(s)
    const fp=hash([draft,snapshot])
    const old=db.prepare('SELECT * FROM s_editions WHERE fingerprint=? AND retired IS NULL ORDER BY id DESC LIMIT 1').get(fp)
    if(old)return res.json(details(old,s))
    const inserted=db.prepare('INSERT INTO s_editions(spec,snapshot,fingerprint,created,made_by) VALUES(?,?,?,?,?)')
      .run(JSON.stringify(draft),JSON.stringify(snapshot),fp,now(),req.user.id)
    const id=Number(inserted.lastInsertRowid)
    imageUses=null
    audit(req.user,'保存宣传稿','第 '+id+' 版')
    notify('studio')
    res.json(details(find(id),s))
  })
  function requireCurrent(id,source,approved=true){
    const row=find(id)
    if(row.retired)fail(409,'这份稿件已停用，请另存新稿')
    const info=details(row,source)
    if(info.stale)fail(409,info.issues[0]+'，请重新出稿')
    if(approved&&!row.approved)fail(403,'请店主先确认这套稿件')
    const spec=checked(ctx,source,{stamp:source.stamp,spec:JSON.parse(row.spec)})
    if(source.paused.some(d=>d.id===spec.hero))fail(409,'主推菜正在等补料，请换一道')
    return {row,spec,info}
  }
  app.post(area+'/approve/:id',owner,(req,res)=>{
    const s=sceneSource(ctx,req)
    const {row,spec}=requireCurrent(req.params.id,s,false)
    if(req.body?.confirmed!==true)fail(400,'请核对菜品和素材授权再确认')
    if(!row.approved){
      if(s.items.find(p=>p.id===spec.hero)?.soldout)fail(409,'主推菜已售罄，请更换主推菜')
      db.prepare('UPDATE s_editions SET approved=?,approved_by=? WHERE id=?').run(now(),req.user.id,row.id)
      audit(req.user,'确认宣传稿','第 '+row.id+' 版')
      notify('studio')
    }
    res.json(details(find(row.id),s))
  })
  app.post(area+'/printed/:id',allowed,(req,res)=>{
    const s=sceneSource(ctx,req)
    const {row}=requireCurrent(req.params.id,s)
    db.prepare('UPDATE s_editions SET printed=? WHERE id=?').run(now(),row.id)
    audit(req.user,'标记已印','第 '+row.id+' 版')
    notify('studio')
    res.json(details(find(row.id),s))
  })
  app.post(area+'/retire/:id',owner,(req,res)=>{
    const s=sceneSource(ctx,req)
    const row=find(req.params.id)
    if(req.body?.confirmed!==true)fail(400,'请确认旧稿已撤换')
    db.prepare('UPDATE s_editions SET retired=? WHERE id=?').run(now(),row.id)
    imageUses=null
    audit(req.user,'停用宣传稿','第 '+row.id+' 版')
    notify('studio')
    res.json(details(find(row.id),s))
  })
  async function build(req,res,source,spec,info,preview=false){
    const params=preview?req.body:req.query
    const index=asNumber(params.index||0),page=asNumber(params.page||0)
    if(index<0||index>8||page<0||page>=(index===2?Math.ceil(source.items.length/8):1))fail(400,'版面编号有误')
    const format=preview?'preview':params.format||'bundle'
    if(!preview&&!['png','svg','print','bleed','bundle'].includes(format))fail(400,'请选择文件格式')
    if(['print','bleed'].includes(format)&&index>=3)fail(400,'图文请下载图片')
    const refs=needed(spec,source,format,index,page).map(asset=>{
      const photo=source.images.find(p=>p.url===asset)
      if(!photo)fail(409,'有图片已被移除，请重新选图')
      return {...photo,path:imagePath(asset)}
    })
    if(!preview&&format==='png'&&index>=3&&params.text==='1'){
      const card=spec.cards[index]
      return res.attachment('图文配文-'+(index-2)+'.txt').type('text/plain; charset=utf-8').send(card.title+'\n\n'+card.copy+'\n')
    }
    const result=await work({source,spec,index,page,format,refs,width:Math.max(190,Math.min(1500,asNumber(params.width||820)))})
    if(res.destroyed)return
    if(result.error)fail(422,result.error)
    if(info){
      requireCurrent(info.id,sceneSource(ctx,req))
      db.prepare('UPDATE s_editions SET downloads=downloads+1 WHERE id=?').run(info.id)
      audit(req.user,'下载宣传稿','第 '+info.id+' 版 · '+(format==='bundle'?'整套':plateNames[index]))
      res.attachment(result.name+'-第'+info.id+'版.'+result.ext)
    }
    res.set('Cache-Control','private, no-store')
    if(format!=='bundle'){
      res.set('X-Studio-Photo-Ppi',String(result.minPpi))
      res.set('X-Studio-Ai',String(result.ai))
      res.set('X-Studio-Pictures',String(result.count))
    }
    res.type(result.type).send(Buffer.from(result.data))
  }
  app.post(area+'/preview',allowed,async(req,res)=>{
    const s=sceneSource(ctx,req),draft=checked(ctx,s,req.body)
    await build(req,res,s,draft,null,true)
  })
  app.get(area+'/download/:id',allowed,async(req,res)=>{
    const s=sceneSource(ctx,req),{spec,info}=requireCurrent(req.params.id,s)
    await build(req,res,s,spec,info)
  })
  return {
    usesImage(url){
      if(!url)return false
      if(!imageUses){
        imageUses=new Set()
        for(const r of db.prepare('SELECT snapshot,spec FROM s_editions WHERE retired IS NULL').iterate()){
          for(const p of JSON.parse(r.snapshot).items)if(p.image)imageUses.add(p.image)
          for(const c of JSON.parse(r.spec).cards)if(c.image)imageUses.add(c.image)
        }
      }
      return imageUses.has(url)
    }
  }
}
