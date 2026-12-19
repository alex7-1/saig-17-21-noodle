import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createApp} from '../server.js'
import {readText,sayPrice,sayItem,talkDir} from '../server/narrate.js'
import {talkFiles} from '../server/talk-files.js'
import {shapePcm,tones} from '../server/voice-shape.js'
test('17 · 朗读分、角、元和营业时间，汤面按碗，饮品按杯',()=>{
 assert.equal(sayPrice(1),'一分')
 assert.equal(sayPrice(1010),'十元一角')
 assert.equal(sayPrice(2005),'二十元零五分')
 assert.equal(sayPrice(100050),'一千元五角')
 assert.equal(sayPrice(111000),'一千一百一十元')
 assert.equal(readText('06:30 – 20:30，¥18.50'),'六点三十分到二十点三十分，十八元五角')
 assert.equal(sayItem({name:'鱼籽炸酱面',price:1800}),'鱼籽炸酱面，一碗十八元。')
 assert.equal(sayItem({name:'酸梅汤',price:600}),'酸梅汤，一杯六元。')
 assert.equal(sayItem({name:'藕汤',price:1200,soldout:true}),'藕汤，已售罄。')
})
test('17 · 无手机语音时生成菜单音频，拒绝任意文本、未知菜和旧价，支持手机分段播放',{skip:!talkFiles.every(([name])=>existsSync(join(talkDir(),name)))},async()=>{
 const tmp=mkdtempSync(join(tmpdir(),'speak17-'))
 const ctx=createApp({demo:true,dataDir:tmp})
 const srv=ctx.app.listen(0,'127.0.0.1')
 await once(srv,'listening')
 try{
  const api='http://127.0.0.1:'+srv.address().port+'/api/'
  const a=await (await fetch(api+'ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:'招牌面多少钱',smart:false})})).json()
  assert.ok(a.reading)
  const get=(s,o)=>fetch(api+'reading/'+s,o)
  const [r,r2]=await Promise.all([get(a.reading),get(a.reading)])
  assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/audio\/wav/)
  const b=Buffer.from(await r.arrayBuffer())
  assert.equal(b.toString('ascii',0,4),'RIFF')
  assert.equal(b.readUInt32LE(24),22050)
  assert.ok(b.length>58000&&b.length<720000)
  assert.ok(b.subarray(44).some(n=>n>120))
  assert.ok(b.equals(Buffer.from(await r2.arrayBuffer())))
  const part=await get(a.reading,{headers:{range:'bytes=0-1'}})
  assert.equal(part.status,206)
  assert.equal((await part.arrayBuffer()).byteLength,2)
  const version=ctx.meta('menuVer')
  const d=await get('dish-1-'+version)
  assert.equal(d.status,200);assert.ok((await d.arrayBuffer()).byteLength>b.length)
  assert.equal((await get('abc?text=hello')).status,404)
  assert.equal((await get('dish-1000-'+version)).status,404)
  ctx.menuChanged()
  assert.equal((await get(a.reading)).status,404)
  assert.equal((await get('dish-1-'+version)).status,404)
 }finally{
  srv.closeAllConnections();await new Promise(ok=>srv.close(ok));ctx.dispose()
  rmSync(tmp,{recursive:true,force:true})
 }
})

// 22.05kHz 16 位声音的中位音高：只算有声段，自相关取 80～500Hz。
function medianPitch(wav){
 const rate=wav.readUInt32LE(24),n=(wav.length-44)>>1,x=new Float64Array(n)
 for(let i=0;i<n;i++)x[i]=wav.readInt16LE(44+i*2)/32768
 const size=1024,frames=[]
 let loud=0
 for(let s=0;s+size<n;s+=512){let e=0;for(let i=s;i<s+size;i++)e+=x[i]*x[i];frames.push([s,e]);loud=Math.max(loud,e)}
 const found=[]
 for(const [s,e] of frames){
  if(e<loud*.08)continue
  let best=0,lag=0
  for(let l=Math.floor(rate/500);l<=Math.ceil(rate/80);l++){
   let c=0,a=0,b=0
   for(let i=s;i<s+size-l;i++){c+=x[i]*x[i+l];a+=x[i]*x[i];b+=x[i+l]*x[i+l]}
   const r=c/Math.sqrt(a*b||1)
   if(r>best){best=r;lag=l}
  }
  if(best>.6)found.push(rate/lag)
 }
 found.sort((p,q)=>p-q)
 return {pitch:found[found.length>>1]||0,voiced:found.length,seconds:n/rate}
}
const wave=pcm=>{const b=Buffer.alloc(44);b.write('RIFF');b.writeUInt32LE(pcm.length+36,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(22050,24);b.writeUInt32LE(44100,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(pcm.length,40);return Buffer.concat([b,pcm])}
test('豚豚童声｜原声通路逐字节不变，童声音高抬高约四分之一',()=>{
 const src=Float32Array.from({length:44100},(_,i)=>.4*Math.sin(2*Math.PI*200*i/44100)+.1*Math.sin(2*Math.PI*9500*i/44100+.3))
 // 原来的转换写法，原样保留做对照。
 const count=Math.ceil(src.length/2),old=Buffer.alloc((count+5000)*2)
 let peak=0
 for(let i=0;i<src.length;i++)peak=Math.max(peak,Math.abs(src[i]))
 const volume=Math.min(5,.92/peak)*32767
 for(let i=0;i<count;i++){const n=i*2;const value=((src[n-2]||0)+4*(src[n-1]||0)+6*src[n]+4*(src[n+1]||0)+(src[n+2]||0))/16;old.writeInt16LE(Math.round(value*volume),i*2)}
 assert.ok(shapePcm(src,1).equals(old))
 assert.deepEqual(tones.plain,{speed:.86,lift:1})
 const plain=medianPitch(wave(shapePcm(src,1))),child=medianPitch(wave(shapePcm(src,tones.child.lift)))
 assert.ok(Math.abs(plain.pitch-200)<4,String(plain.pitch))
 assert.ok(Math.abs(child.pitch-250)<5,String(child.pitch))
 // 合成时先按同一比例放慢，取样后语速约为原声的 0.92/0.86 倍，略快一点。
 assert.ok(Math.abs(tones.child.speed*tones.child.lift-.92)<1e-9)
 assert.throws(()=>shapePcm(new Float32Array(500),1.25),/silence/)
})
test('豚豚童声｜门店实际合成：豚豚回答比菜单朗读高，菜单朗读仍是原声',{skip:!talkFiles.every(([name])=>existsSync(join(talkDir(),name)))},async()=>{
 const tmp=mkdtempSync(join(tmpdir(),'kid17-'))
 const ctx=createApp({demo:true,dataDir:tmp})
 const srv=ctx.app.listen(0,'127.0.0.1')
 await once(srv,'listening')
 try{
  const api='http://127.0.0.1:'+srv.address().port+'/api/'
  const a=await (await fetch(api+'ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:'招牌面多少钱',smart:false})})).json()
  const menu=Buffer.from(await (await fetch(api+'reading/'+a.reading)).arrayBuffer())
  const text='还有多少单呢？我在，你说。'
  const kid=await ctx.buddyAudio(text)
  assert.ok(kid.equals(await ctx.buddyAudio(text)))
  assert.equal(kid.readUInt32LE(24),22050)
  const m=medianPitch(menu),k=medianPitch(kid)
  assert.ok(m.voiced>10&&k.voiced>10)
  assert.ok(k.pitch>m.pitch*1.15,JSON.stringify({m,k}))
  // 同一合成器、同一缓存：童声不会混进菜单朗读。
  assert.ok(menu.equals(Buffer.from(await (await fetch(api+'reading/'+a.reading)).arrayBuffer())))
 }finally{
  srv.closeAllConnections();await new Promise(ok=>srv.close(ok));ctx.dispose()
  rmSync(tmp,{recursive:true,force:true})
 }
})
