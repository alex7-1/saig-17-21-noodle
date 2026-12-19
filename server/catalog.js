import path from 'node:path'
import fs from 'node:fs'
import sharp from 'sharp'
import QRCode from 'qrcode'
import {randomBytes} from 'node:crypto'
import {fail,clean,number,safeText,secret} from './base.js'
export function catalog(ctx){
 const {db,app,only,menu,images,imagePath,meta,set,store,audit,notify,tx,dataDir}=ctx
 const owner=only('owner'), art=only('owner','marketing')
 const categories=()=>db.prepare('SELECT * FROM categories ORDER BY position,id').all()
 const lookup=key=>images().find(item=>item.url===key)
 const changed=()=>{set('menuVer',meta('menuVer')+1);notify('catalog');ctx.refreshSupply?.()}
 ctx.menuChanged=changed
 ctx.catalog=()=>{
  const s=store()
  const plan=ctx.plan(),dishes=plan.dishes().filter(d=>d.active)
  const pick=dishes.find(d=>d.name===s.sub&&!d.soldout&&!d.wait)??dishes.find(d=>!d.soldout&&!d.wait)
  const result={store:{...s,bannerAi:!!lookup(s.banner)?.ai,logoAi:!!lookup(s.logo)?.ai},feature:pick?.id??null,menu:dishes,categories:categories(),ver:meta('menuVer'),demo:ctx.demo,paused:plan.paused}
  return result
 }
 // 码印好后编号不变，换绑后旧页面必须重新扫码。
 const spots=()=>meta('tableSpots',[])||[]
 const tag=()=>randomBytes(12).toString('hex')
 ctx.tableSpot=id=>spots().find(p=>p.id===id)
 app.get('/api/menu',(req,res)=>{
  const c=ctx.catalog()
  if(req.query.spot!==undefined){
   const p=ctx.tableSpot(req.query.spot)
   c.binding=p&&c.store.tables.includes(p.table)?p.stamp:null
  }
  res.json(c)
 })
 app.get('/api/manage',only(),(req,res)=>{
  const c=ctx.catalog()
  if(['owner','marketing'].includes(req.user.role))c.menu=menu()
  if(['owner','cashier'].includes(req.user.role))c.spots=spots().map(({id,table,label})=>({id,table,label}))
  res.json({...c,user:req.user,origin:ctx.origin(req)})
 })
 app.post('/api/table-spots',owner,(req,res)=>{
  const {revision,id,remove,create}=req.body
  if(revision!==meta('menuVer'))fail(409,'桌码已更新，请刷新')
  const s=store(),list=spots(),old=list.find(p=>p.id===id)
  if((id!==undefined||remove)&&!old)fail(404,'桌码已停用')
  let bound
  if(remove)list.splice(list.indexOf(old),1)
  else{
   const table=safeText(req.body.table,12,true),label=safeText(req.body.label??'',12)
   if(/[，,、\r\n]/.test(table)||/[\r\n]/.test(label))fail(400,'请只填一个位置')
   if(create){
    if(s.tables.includes(table))fail(409,'桌号已存在')
    if(s.tables.length>=200)fail(400,'最多可设 200 桌')
    s.tables.push(table)
   }
   if(!s.tables.includes(table))fail(400,'请选已有桌子')
   if(!old&&list.length>=2000)fail(400,'请先停用闲置码')
   const names=new Set(list.filter(p=>p!==old&&p.table===table).map(p=>p.label))
   let n=1
   while(names.has('位置 '+n))n++
   const name=label||'位置 '+n
   if(names.has(name))fail(409,'请换个位置名')
   bound={id:old?.id??tag(),table,label:name,stamp:old?.table===table?old.stamp:tag()}
   if(old)list[list.indexOf(old)]=bound
   else list.unshift(bound)
  }
  tx(()=>{
   if(create&&!remove)set('store',s)
   set('tableSpots',list)
   audit(req.user,remove?'停用桌码':old?'修改桌码':'新增桌码',(bound||old).table)
  })
  changed()
  res.json({ok:true,id:bound?.id})
 })
 app.post('/api/store',owner,(req,res)=>{
  const b=req.body,s=store()
  let next={...s}
  if(typeof b.open==='boolean')next.open=b.open
  for(const [prop,n] of [['name',18],['sub',26],['city',20],['hours',40]])if(b[prop]!==undefined)next[prop]=safeText(b[prop],n,true)
  if(b.tables!==undefined){
   if(!Array.isArray(b.tables)||!b.tables.length||b.tables.length>200)fail(400,'请保留 1 到 200 个桌号')
   next.tables=b.tables.map(v=>safeText(v,12,true))
   if(new Set(next.tables).size!==next.tables.length)fail(400,'桌号不能重复')
  }
  for(const k of ['logo','banner'])if(b[k]!==undefined){
   if(!(k==='logo'&&b[k]==='')&&!lookup(b[k]))fail(400,'请从图库选图')
   next[k]=b[k]
  }
  if(next.sub!==s.sub&&next.banner===s.banner){
   const dish=menu().find(x=>x.name===next.sub)
   if(dish)next.banner=dish.image
  }
  if(b.revision&&b.revision!==meta('menuVer'))fail(409,'门店已有更新，请刷新后再改')
  tx(()=>{
   if(b.tables!==undefined)set('tableSpots',spots().filter(p=>next.tables.includes(p.table)))
   set('store',next);audit(req.user,'修改门店',next.open?'营业':'暂停接单')
  })
  changed()
  res.json(ctx.catalog())
 })
 app.get('/api/code',async(req,res)=>{
  let seat=String(req.query.seat||'')
  if(seat&&!store().tables.includes(seat))fail(404,'未设置此桌')
  const spot=req.query.spot
  if(spot!==undefined&&(!ctx.tableSpot(spot)||seat||req.query.staff))fail(404,'桌码不可用')
  const query=spot?'?spot='+encodeURIComponent(spot):seat?'?seat='+encodeURIComponent(seat):''
  const dest=ctx.origin(req)+(req.query.staff==='1'?'/staff':'/'+query)
  res.type('png').send(await QRCode.toBuffer(dest,{width:660,margin:4,errorCorrectionLevel:'M',color:{dark:'#123c31',light:'#ffffff'}}))
 })
 app.post('/api/categories',owner,(req,res)=>{
  const {id,remove}=req.body
  if(id&&!categories().some(x=>x.id===id))fail(404,'分类已变更')
  if(remove&&id){
   if(db.prepare('SELECT id FROM dishes WHERE removed=0 AND cat=?').get(id))fail(409,'先将菜品移到别的分类')
   db.prepare('DELETE FROM categories WHERE id=?').run(id)
  }else{
   const name=safeText(req.body.name,12,true),pos=number(req.body.position??categories().length+1,0,9999)
   if(categories().some(c=>c.name===name&&c.id!==id))fail(409,'已有同名分类')
   if(id)db.prepare('UPDATE categories SET name=?,position=? WHERE id=?').run(name,pos,id)
   else db.prepare('INSERT INTO categories(name,position) VALUES(?,?)').run(name,pos)
  }
  audit(req.user,'管理分类');changed();res.json({categories:categories()})
 })
 const save=(user,b)=>{
  const old=b.id?menu().find(d=>d.id===b.id):null
  if(b.id&&!old)fail(404,'菜品已移除')
  if(old&&b.version!==old.version)fail(409,'菜品已变化，请刷新后再改')
  if(b.remove&&old){
   db.prepare('UPDATE dishes SET removed=1,active=0,version=version+1 WHERE id=?').run(old.id)
   audit(user,'移除菜品',old.name);return old.id
  }
  const d={...old,...b},name=safeText(d.name,24,true),desc=safeText(d.desc??'',100)
  if(old&&b.originalStock!==undefined&&old.stock!==b.originalStock){
   if(b.stock!==undefined&&b.stock!==b.originalStock)fail(409,'可售份数已变化，请重新打开核对')
   d.stock=old.stock
  }
  if(!categories().some(c=>c.id===d.cat))fail(400,'请选择菜品分类')
  if(menu().some(x=>x.id!==b.id&&x.name===name))fail(409,'已有同名菜品')
  if(!lookup(d.image))fail(400,'请从图库选图')
  if(!Array.isArray(d.opts??[])||(d.opts?.length||0)>10)fail(400,'加料选项过多')
  const opts=(d.opts||[]).map(x=>({name:safeText(x.name,12,true),price:number(x.price,0,999900),group:x.group==='size'?'size':'extra'}))
  if(new Set(opts.map(x=>x.name)).size!==opts.length)fail(400,'选项重名')
  const args=[name,desc,d.cat,number(d.price,1,999900),d.image,number(d.stock??-1,-1,99999),d.offsale?1:0,d.active===false?0:1,JSON.stringify(opts),number(d.position??99,0,9999)]
  const id=old?old.id:db.prepare('INSERT INTO dishes(name,description,cat,price,image,stock,offsale,active,opts,position) VALUES(?,?,?,?,?,?,?,?,?,?)').run(...args).lastInsertRowid
  if(old)db.prepare('UPDATE dishes SET name=?,description=?,cat=?,price=?,image=?,stock=?,offsale=?,active=?,opts=?,position=?,version=version+1 WHERE id=?').run(...args,id)
  if(old&&old.name===store().sub){
   const info=store()
   info.sub=name
   if(info.banner===old.image&&d.image!==old.image)info.banner=d.image
   set('store',info)
  }
  audit(user,old?'更新菜品':'上新菜品',name+(old&&old.price!==d.price?' · ¥'+old.price/100+' → ¥'+d.price/100:'')+(d.offsale?' 已售罄':'')+(d.active===false?' 已下架':''))
  return id
 }
 app.post('/api/dishes',owner,(req,res)=>{
  const id=tx(()=>save(req.user,req.body));changed();res.json({id,menu:menu()})
 })
 function refs(url){
  let a=menu().filter(d=>d.image===url).map(d=>d.name)
  if(store().banner===url||store().logo===url)a.push('店面')
  if(ctx.studio?.usesImage?.(url))a.push('宣传稿')
  return a
 }
 app.get('/api/images',art,(req,res)=>res.json({images:images().map(i=>({...i,refs:refs(i.url)}))}))
 app.post('/api/images/:id/position',art,(req,res)=>{
  const ids=images().map(x=>x.id),from=ids.indexOf(Number(req.params.id))
  if(from<0)fail(404,'图片已移除')
  if(ids.join(',')!==req.body.order)fail(409,'图片顺序已更新，请刷新后再排')
  const pos=number(req.body.index,1,ids.length)-1
  ids.splice(pos,0,ids.splice(from,1)[0])
  set('photoOrder',ids);audit(req.user,'调整图片顺序','第 '+(pos+1)+' 张');notify('images');res.json({ok:true})
 })
 app.post('/api/images',art,async(req,res)=>{
  const b=req.body, name=safeText(b.name,28,true)
  if(!(b.ai===true||b.authorized===true))fail(400,'请确认图片有使用许可')
  if(typeof b.data!=='string'||b.data.length>11500000)fail(400,'每张图片不超过 8 兆')
  const raw=Buffer.from(b.data.slice(b.data.indexOf(',')+1),'base64')
  if(images().length>=400)fail(409,'图库已满，请清理未用图片')
  let jpeg
  try {
   const im=sharp(raw,{limitInputPixels:48000000,failOn:'error'})
   const meta=await im.metadata()
   if(!['jpeg','webp','png','avif','heif'].includes(meta.format)||meta.width<64||meta.height<64||meta.pages>1)throw Error()
   jpeg=await im.rotate().resize(3600,3600,{fit:'inside',withoutEnlargement:true}).flatten({background:'white'}).jpeg({quality:92}).toBuffer()
  }catch{fail(400,'请用清晰的静态照片，支持 JPG、PNG 和 WebP')}
  if(!ctx.resolveSession(req.sessionID)||!['marketing','owner'].includes(ctx.resolveSession(req.sessionID).role))fail(403,'账号已失效')
  const url='/uploads/'+secret().slice(0,24)+'.jpg', file=path.join(dataDir,url)
  fs.writeFileSync(file,jpeg,{flag:'wx',mode:0o600})
  try{
   db.prepare('INSERT INTO pictures(url,name,ai,source,builtin,created) VALUES(?,?,?,?,0,?)').run(url,name,b.ai?1:0,b.ai?'AI 生成':'自有或已授权',Date.now())
  }catch(e){fs.unlinkSync(file);throw e}
  audit(req.user,'上传图片',name);notify('images');res.json(lookup(url))
 })
 app.post('/api/images/:id/remove',art,(req,res)=>{
  let i=images().find(x=>x.id===+req.params.id)
  if(!i||i.builtin)fail(400,'示例图不能删除')
  let used=refs(i.url)
  if(used.length)fail(409,'正在使用 '+used.join('、'))
  const file=imagePath(i.url)
  db.prepare('DELETE FROM pictures WHERE id=?').run(i.id)
  if(fs.existsSync(file))fs.unlinkSync(file)
  audit(req.user,'删除图片',i.name);notify('images');res.json({ok:true})
 })
 // Only published pictures can be requested without a login.
 app.get('/uploads/:file',(req,res)=>{
  const url='/uploads/'+req.params.file
  if(!lookup(url))fail(404,'图片已移除')
  if(!['marketing','owner'].includes(req.user?.role)&&store().banner!==url&&store().logo!==url&&!menu().some(d=>d.active&&d.image===url))fail(404,'图片未发布')
  res.sendFile(path.basename(imagePath(url)),{root:path.dirname(imagePath(url)),maxAge:0,cacheControl:false})
 })
 const small=new Map()
 app.get('/api/thumb',async(req,res)=>{
  const link=String(req.query.pic||''),key=link+(req.query.w==='large'?'large':'small')
  if(!lookup(link)||(!['marketing','owner'].includes(req.user?.role)&&store().banner!==link&&store().logo!==link&&!menu().some(d=>d.active&&d.image===link)))fail(404,'图片未发布')
  if(!small.has(key)){
   const out=await sharp(imagePath(link)).resize({width:req.query.w==='large'?1080:420,withoutEnlargement:true}).webp({quality:84}).toBuffer()
   if(small.size>150)small.delete(small.keys().next().value)
   small.set(key,out)
  }
  res.set('Cache-Control','private, max-age=1800').type('webp').send(small.get(key))
 })
}
