// 在店主的浏览器线程内分行、识别。只有固定的本站识别组件可下载。
import * as ort from './vision/ort.wasm.min.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.proxy=false
ort.env.wasm.wasmPaths=new URL('./vision/',self.location).href
let engine,labels
async function start(){
 if(engine)return
 const [keys,model]=await Promise.all(['keys.txt','recognizer.onnx'].map(async name=>{
  const r=await fetch('./vision/'+name,{credentials:'same-origin',cache:'default'})
  if(!r.ok)throw Error('识别组件未就绪')
  return name==='keys.txt'?r.text():r.arrayBuffer()
 }))
 labels=['',...keys.trimEnd().split(/\r?\n/),' ']
 engine=await ort.InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'all'})
}
function lines(bytes,w,h){
 const gray=new Uint8Array(w*h),marks=new Uint8Array(w*h)
 let light=0
 for(let j=0;j<w*h;j+=16)if(bytes[j*4+1]>140)light++
 const dark=light*32<w*h
 const pad=Math.max(2,Math.floor(w*.009)),edge=w-pad
 const limits=new Uint32Array(h)
 // 排除偏色的星星、头像和色块，按每行深色笔画的密度找文字。
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const n=y*w+x,j=n*4,r=bytes[j],g=bytes[j+1],b=bytes[j+2]
  const lum=(r+2*g+b)>>2
  gray[n]=dark?255-lum:lum
  if(x>=pad&&x<edge&&gray[n]<157&&Math.max(r,g,b)-Math.min(r,g,b)<64){
   marks[n]=1;limits[y]++
  }
 }
 const floor=Math.max(4,Math.floor(w*.009)),bands=[]
 let a=-1,last=-1
 for(let y=0;y<h+4;y++){
  if(limits[y]>=floor&&limits[y]<w*.76){if(a<0)a=y;last=y}
  else if(a>=0&&y-last>=3){
   if(last-a>=Math.max(6,w*.012)&&last-a<Math.max(68,w*.153))bands.push([a,last])
   a=-1
  }
 }
 const rows=[]
 for(const [a,b] of bands){
  const high=b-a+1
  let left=w,right=0,n=0
  for(let x=pad;x<edge;x++){
   let c=0
   for(let y=a;y<=b;y++)c+=marks[y*w+x]
   if(c){left=Math.min(x,left);right=x;n+=c}
  }
  if(right-left<high*1.6||n<(right-left)*high*.025)continue
  const gap=Math.max(2,Math.round(high*.16))
  const top=Math.max(0,a-gap),bottom=Math.min(h-1,b+gap)
  rows.push({left:Math.max(0,left-gap),right:Math.min(w-1,right+gap),top,bottom,high,y:a})
 }
 return {rows,gray}
}
async function recognize(row,gray,w){
 const sh=row.bottom-row.top+1,sw=row.right-row.left+1,height=48
 const width=Math.min(1728,Math.max(32,Math.ceil(sw*48/sh)))
 const stride=Math.ceil(width/8)*8,n=height*stride
 const floats=new Float32Array(3*n)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const yy=row.top+(y+.5)*sh/height-.5,xx=row.left+(x+.5)*sw/width-.5
  const l=Math.max(0,Math.floor(xx)),t=Math.max(0,Math.floor(yy)),r=Math.min(w-1,l+1),b=Math.min(row.bottom,t+1)
  const dx=xx-l,dy=yy-t
  const v=((gray[t*w+l]*(1-dx)+gray[t*w+r]*dx)*(1-dy)+(gray[b*w+l]*(1-dx)+gray[b*w+r]*dx)*dy)/127.5-1
  const k=y*stride+x;floats[k]=v;floats[k+n]=v;floats[k+2*n]=v
 }
 const inputs=new ort.Tensor('float32',floats,[1,3,48,stride])
 const out=(await engine.run({[engine.inputNames[0]]:inputs}))[engine.outputNames[0]]
 const [batch,size,chars]=out.dims
 if(batch!==1||labels.length!==chars)throw Error('字典不匹配')
 let text='',prev=-1,sum=0,count=0
 for(let i=0;i<size;i++){
  const p=i*chars
  let k=0
  for(let j=1;j<chars;j++)if(out.data[p+j]>out.data[p+k])k=j
  if(k&&k!==prev){text+=labels[k];sum+=out.data[p+k];count++}
  prev=k
 }
 inputs.dispose();out.dispose()
 return {text:text.trim(),confidence:sum/Math.max(1,count),y:row.y,h:row.high,x:row.left}
}
self.onmessage=async e=>{
 const {buffer,w,h}=e.data
 try{
  if(w>1320||h>7800||w*h>8000000||w*h*4!==buffer.byteLength)throw Error('尺寸不合适')
  const {rows,gray}=lines(new Uint8ClampedArray(buffer),w,h)
  if(rows.length>130){postMessage({error:'请分段截图，每张少于 120 行'});return}
  if(!rows.length){postMessage({error:'没找到文字，请截取评价正文'});return}
  await start()
  const items=[]
  for(const row of rows){
   const rec=await recognize(row,gray,w)
   if(rec.text&&rec.confidence>.55)items.push(rec)
   postMessage({at:rows.indexOf(row)+1,total:rows.length})
  }
  gray.fill(0)
  postMessage({items})
 }catch{postMessage({error:'没能识别，请刷新后重试或粘贴文字'})}
}
