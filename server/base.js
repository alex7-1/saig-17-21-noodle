import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
export const ROOT=fileURLToPath(new URL('../',import.meta.url))
export const secret=()=>randomBytes(32).toString('base64url')
export const digest=x=>createHash('sha256').update(String(x)).digest('hex')
export function fail(status,message){throw Object.assign(new Error(message),{status,publicMessage:message})}
export const nowDay=(t=Date.now())=>new Date(t+8*3600000).toISOString().slice(0,10)
export function clean(x,max=60,must=false){
 if(typeof x!=='string'||Array.from(x.trim()).length>max||/[\x00-\x08\x0B-\x1f\x7f]/.test(x))fail(400,'内容太长或格式不符')
 const v=x.trim()
 if(!v&&must)fail(400,'请补全必填项')
 return v
}
export const sensitive=/1[3-9]\d{9}|[\w.+-]+@[\w.-]+\.|[a-z]{2}\d{19,}|(?:\d[ -]?){13,}|(?:密码|验证码|取件码|身份证|手机号|详细地址)/i
export const banned=/最正宗|第一|全球最|全国最|全城最|全网最|天花板|顶级|顶尖|国家级|绝对|百分百|100%|全市最|全省最|史上最|极品|全武汉最|最[好强优香佳棒高鲜大低美]|唯一|治[愈疗病]|抗癌|降糖|降压|降血|疗效|药效|美容养颜|助眠|补肾|减肥|养胃|增强免疫|祛湿|养生|排毒|功效|no\.?1/i
export function safeText(x,max,must){
 const v=clean(x,max,must)
 if(sensitive.test(v)||banned.test(v.replace(/[\s·!！,，。_]/g,'')))fail(400,'请去掉个人信息、夸张或功效宣传')
 return v
}
export function number(n,lo,hi){if(!Number.isSafeInteger(n)||n<lo||n>hi)fail(400,'数字超出范围');return n}
export function makePassword(p){
 if(typeof p!=='string'||p.length<10||p.length>96||!/[^\d]/.test(p)||!/\d/.test(p)||p.trim()!==p)fail(400,'密码需 10 到 96 位，含数字和非数字')
 const salt=secret()
 return salt+':'+scryptSync(p,salt,48,{N:32768,maxmem:67108864}).toString('hex')
}
export function matches(p,stored){
 if(typeof p!=='string'||p.length>96)return false
 const [s,k]=stored.split(':')
 const b=scryptSync(p,s,48,{N:32768,maxmem:67108864})
 return k?.length===96&&timingSafeEqual(b,Buffer.from(k,'hex'))
}
export const roles={owner:'店主',cashier:'收银',kitchen:'后厨',marketing:'运营',prep:'备料员'}
export function base(dataDir,demo){
 fs.mkdirSync(dataDir,{recursive:true,mode:0o700})
 for(const d of ['uploads','backups','private'])fs.mkdirSync(path.join(dataDir,d),{recursive:true,mode:0o700})
 const db=new DatabaseSync(path.join(dataDir,'store.sqlite'))
 db.exec('PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF;')
 db.exec([
 'CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS staff(id INTEGER PRIMARY KEY,username TEXT NOT NULL UNIQUE COLLATE NOCASE,name TEXT NOT NULL,role TEXT NOT NULL,hash TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,removed INTEGER NOT NULL DEFAULT 0,changed INTEGER NOT NULL)',
 "CREATE UNIQUE INDEX IF NOT EXISTS one_owner ON staff(role) WHERE role='owner'",
 'CREATE TABLE IF NOT EXISTS staffsessions(id TEXT PRIMARY KEY,uid INTEGER NOT NULL,expires INTEGER NOT NULL,FOREIGN KEY(uid) REFERENCES staff(id))',
 'CREATE TABLE IF NOT EXISTS tickets(id TEXT PRIMARY KEY,uid INTEGER NOT NULL,expires INTEGER NOT NULL,FOREIGN KEY(uid) REFERENCES staff(id))',
 'CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY, at INTEGER, uid INTEGER, actor TEXT, action TEXT, detail TEXT)',
 'CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,position INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS pictures(id INTEGER PRIMARY KEY AUTOINCREMENT,url TEXT UNIQUE,name TEXT,ai INTEGER,source TEXT,builtin INTEGER,created INTEGER)',
 'CREATE TABLE IF NOT EXISTS dishes(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT,description TEXT,cat INTEGER,price INTEGER,image TEXT,stock INTEGER,offsale INTEGER,active INTEGER,opts TEXT,position INTEGER,version INTEGER DEFAULT 1,removed INTEGER DEFAULT 0)',
 'CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT,code TEXT UNIQUE,nonce TEXT UNIQUE,fingerprint TEXT,receipt TEXT,created INTEGER,seen INTEGER,accepted INTEGER,made INTEGER,ended INTEGER,paid INTEGER,stage TEXT,kind TEXT,seat TEXT,items TEXT,total INTEGER,refunded INTEGER DEFAULT 0,note TEXT,operator INTEGER,revision INTEGER DEFAULT 1)',
 'CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,oid INTEGER,at INTEGER,uid INTEGER,action TEXT,detail TEXT,FOREIGN KEY(oid) REFERENCES orders(id))',
 'CREATE INDEX IF NOT EXISTS by_stage ON orders(stage,created)',
 'CREATE INDEX IF NOT EXISTS by_order ON events(oid)'
 ].join(';\n'))
 const meta=(k,fallback=null)=>{let r=db.prepare('SELECT v FROM meta WHERE k=?').get(k);return r?JSON.parse(r.v):fallback}
 const set=(k,v)=>db.prepare('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k,JSON.stringify(v))
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{let v=fn(); if(v?.then)throw new Error('sync transaction only'); db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}}
 const audit=(u,act,detail='')=>db.prepare('INSERT INTO history(at,uid,actor,action,detail) VALUES(?,?,?,?,?)').run(Date.now(),u?.id||0,u?.name||'系统',act,String(detail).slice(0,120))
 if(meta('mode')!==null&&meta('mode')!==demo)throw new Error('演练店和空白店必须选择不同目录')
 if(!meta('store'))tx(()=>{
 set('mode',demo);set('store',{name:'一碗江城',sub:'鱼籽炸酱面',city:'武汉',hours:'06:30 – 20:30',logo:'',open:demo,tables:['01','02','03','04','05','06','07','08'],banner:'/pics/lift.png',sound:true})
 set('serial',0);set('menuVer',1)
 const names=['鱼籽炸酱面','热干面','牛肉面','蛋酒','酸梅汤','藕汤','豆皮','拍黄瓜','鱼籽炸酱面 · 俯拍','鱼籽酱特写','挑面横图']
 names.forEach((v,i)=>db.prepare('INSERT INTO pictures(url,name,ai,source,builtin,created) VALUES(?,?,1,?,1,?)').run('/pics/'+(i===0?'1.png':i===10?'lift.png':(i+1)+'.jpg'),v,'AI 生成',Date.now()))
 ;['招牌面食','武汉小吃','汤饮','凉菜'].forEach((s,i)=>db.prepare('INSERT INTO categories(name,position) VALUES(?,?)').run(s,i+1))
 const initial=[
 [1,1800,'鱼籽爆珠 · 肉酱慢炒 · 黄瓜丝，含鱼、猪肉和小麦'],
 [1,800,'芝麻酱拌碱面，萝卜丁和葱花，含芝麻、小麦'],
 [1,2200,'慢炖牛肉配细面和青菜，微辣，含小麦'],
 [3,500,'米酒、鸡蛋，温热清甜，含酒精'],
 [3,600,'乌梅慢熬，酸甜冰饮，不含酒精'],
 [3,1200,'莲藕排骨汤，热汤，含猪肉'],
 [2,900,'蛋皮裹糯米、肉丁和香菇，含鸡蛋、猪肉'],
 [4,700,'蒜香黄瓜，微辣爽脆']
 ]
 initial.forEach(([cat,price,desc],i)=>{
 let opts=i<3?[{name:'加面',price:200},{name:'加煎蛋',price:300}]:[]
 db.prepare('INSERT INTO dishes(name,description,cat,price,image,stock,offsale,active,opts,position) VALUES(?,?,?,?,?,-1,0,?,?,?)').run(names[i],desc,cat,price,i===0?'/pics/1.png':'/pics/'+(i+1)+'.jpg',demo?1:0,JSON.stringify(opts),i+1)
 })
 })
 const store=()=>meta('store')
 const menu=()=>db.prepare('SELECT d.id,d.name,d.description AS "desc",d.cat,c.name AS category,d.price,d.image,d.stock,d.offsale,d.active,d.opts,d.position,d.version,p.ai FROM dishes d JOIN categories c ON d.cat=c.id LEFT JOIN pictures p ON p.url=d.image WHERE d.removed=0 ORDER BY c.position,d.position,d.id').all().map(v=>({...v,opts:JSON.parse(v.opts),ai:!!v.ai,active:!!v.active,offsale:!!v.offsale,soldout:!!v.offsale||v.stock===0}))
 const images=()=>{
  const pos=new Map((meta('photoOrder')||[]).map((id,i)=>[id,i]))
  return db.prepare('SELECT * FROM pictures ORDER BY created DESC,id ASC').all().map(v=>({...v,ai:!!v.ai,builtin:!!v.builtin})).sort((a,b)=>(pos.get(a.id)??-1)-(pos.get(b.id)??-1))
 }
 const imagePath=url=>{
 if(typeof url!=='string'||!/^\/(pics|uploads)\/[\w-]+\.(jpg|webp|png)$/.test(url)||!db.prepare('SELECT id FROM pictures WHERE url=?').get(url))fail(400,'找不到这张图')
 return path.join(url.startsWith('/pics/')?path.join(ROOT,'public'):dataDir,url)
 }
 return {db,meta,set,audit,tx,dataDir,demo,fail,nowDay,store,menu,images,imagePath}
}
