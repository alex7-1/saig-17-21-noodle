import {join} from 'node:path'
import {readFileSync,writeFileSync,mkdirSync,renameSync,existsSync,copyFileSync,readdirSync,statSync,rmSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {fail,secret,matches} from './base.js'
export function archives(ctx){
 const {app,db,only,dataDir,audit,tx,notify,meta,set}=ctx
 const owner=only('owner'),dir=join(dataDir,'backups')
 const names=()=>db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all().map(r=>r.name).filter(n=>/^(?:[lrsm]_\w+|orders|events|categories|pictures|dishes)$/.test(n))
 const keys=['store','serial','menuVer','photoOrder','tableSpots']
 const list=()=>readdirSync(dir).filter(n=>/^\d{13}-[\w-]{8}$/.test(n)&&existsSync(join(dir,n,'store.gz'))).sort().reverse().map(id=>({id,at:+id.slice(0,13),bytes:statSync(join(dir,id,'store.gz')).size}))
 function save(){
  if(list().length>=25)fail(409,'已存 25 份备份，请先移除一份旧档')
  const id=Date.now()+'-'+secret().slice(0,8),d=join(dir,id)
  mkdirSync(d,{mode:0o700})
  const tables={},items={}
  for(const name of names())tables[name]=db.prepare('SELECT * FROM "'+name+'"').all()
  for(const k of keys)items[k]=meta(k)
  for(const p of tables.pictures.filter(p=>!p.builtin))copyFileSync(ctx.imagePath(p.url),join(d,p.url.split('/').pop()))
  const json=JSON.stringify({tables,items,demo:ctx.demo,format:1})
  writeFileSync(join(d,'safe.tmp'),gzipSync(json),{mode:0o600})
  renameSync(join(d,'safe.tmp'),join(d,'store.gz'));return id
 }
 app.get('/api/archives',owner,(req,res)=>res.json({list:list()}))
 app.post('/api/archives',owner,(req,res)=>{
  if(req.body.action==='new'){
   save();audit(req.user,'备份门店');return res.json({list:list()})
  }
  const id=req.body.id
  if(!list().some(x=>x.id===id))fail(404,'找不到备份')
  const d=join(dir,id)
  if(!matches(req.body.confirm,db.prepare('SELECT hash FROM staff WHERE id=?').get(req.user.id).hash))fail(403,'请核对店主密码')
  if(req.body.action==='delete'){
   rmSync(d,{recursive:true});audit(req.user,'移除备份')
   return res.json({list:list()})
  }
  if(req.body.action!=='restore')fail(400,'无法操作')
  const file=JSON.parse(gunzipSync(readFileSync(join(d,'store.gz'))).toString('utf8'))
  if(file.format===1&&file.tables&&!('m_card' in file.tables)&&!('m_trade' in file.tables)){
   if(db.prepare('SELECT 1 FROM m_trade LIMIT 1').get())fail(409,'旧备份不含会员账，请选择新版备份')
   file.tables=Object.fromEntries(Object.entries({...file.tables,m_card:[],m_trade:[]}).sort(([a],[b])=>a<b?-1:a>b?1:0))
  }
  if(file.demo!==ctx.demo||file.format!==1||names().join()!==Object.keys(file.tables).join())fail(409,'备份版本不匹配')
  if(db.prepare("SELECT count(*) AS n FROM orders WHERE stage IN ('new','cooking','ready')").get().n)fail(409,'当前有进行中订单，请先处理')
  save()
  const {tables,items}=file
  for(const p of tables.pictures.filter(p=>!p.builtin)){
   if(!/^\/uploads\/[\w-]+\.jpg$/.test(p.url))fail(409,'备份包含未知图片')
   copyFileSync(join(d,p.url.split('/').pop()),join(dataDir,p.url))
  }
  tx(()=>{
   db.exec('PRAGMA defer_foreign_keys=ON')
   for(const name of names())db.exec('DELETE FROM "'+name+'"')
   for(const name of names()){
    const rows=tables[name]
    if(!rows.length)continue
    const cols=Object.keys(rows[0])
    if(cols.some(c=>!/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(c)))fail(409,'备份格式不匹配')
    const sql=db.prepare('INSERT INTO "'+name+'" ("'+cols.join('","')+'") VALUES ('+cols.map(()=>'?').join(',')+')')
    for(const row of rows)sql.run(...cols.map(k=>row[k]))
   }
   for(const k of keys)set(k,items[k]??(['photoOrder','tableSpots'].includes(k)?[]:null))
   ctx.members.restored()
   set('menuVer',Date.now());audit(req.user,'恢复门店')
  })
  notify('catalog');notify('orders');notify('ledger');notify('reviews');notify('members')
  res.json({list:list()})
 })
}
