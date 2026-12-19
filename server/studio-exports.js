// 运行在独立工作线程内，印刷导出不会堵住顾客点单。
import JSZip from 'jszip'
import {readPhotos,bitmap,editableSvg,printPdf} from './studio-canvas.js'
import {compose} from './studio-design.js'
import {plateNames,related} from './studio-copy.js'
import {parentPort} from 'node:worker_threads'

const pad=n=>String(n).padStart(2,'0')
const printName=i=>pad(i+1)+'-'+plateNames[i]+'-'+(i===2?'A3':'A2')
const socialName=i=>pad(i-2)+'-'+plateNames[i]
const pageSuffix=p=>p.index===2&&p.source.items.length>8?'-第'+(p.num+1)+'页':''
export function spelling(index) {return index<3?printName(index):socialName(index)}
export function captions(spec,index) {
  const c=spec.cards[index]
  return c.title+'\n\n'+c.copy+'\n'
}
function readme(source,spec,groups){
  const served=source.items.find(x=>x.id===spec.hero)
  const ai=groups.flat().flatMap(p=>p.pictures).some(p=>p.ai)
  const print=groups.flat().filter(p=>p.index<3)
  const ppi=print.map(p=>{
    const pics=p.pictures.filter(x=>x.ppi)
    return spelling(p.index)+pageSuffix(p)+'  '+(pics.length?'照片有效清晰度最低 '+Math.floor(Math.min(...pics.map(x=>x.ppi)))+' 像素/英寸':'全矢量')
  })
  return [
    source.store.name+' · '+served.name+'  |  印刷与图文',
    '',
    '两份海报的成品尺寸为 420 × 594 毫米，菜单为 297 × 420 毫米，均为竖版。',
    '按实际大小打印。印厂需要出血时，使用“含出血”文件夹中四边各加 3 毫米的版本，按裁切框裁切。印刷文件的文字已转曲，不依赖印厂字体。',
    '“可编辑源稿”中的每份图都可单独打开。照片嵌入文件，标题和正文可改，建议安装思源宋体及思源黑体简体中文版，换字后复查版面。',
    '菜单图为每英寸 300 像素的整版文件。照片保留实际清晰度，文字与装饰在印刷文件中保留为矢量。',
    ...ppi,
    '',
    '图文的 01 为封面，02 至 06 为正文图。每张图片为 1440 × 1920 像素，配有同名短文。整组发布可使用“整组配文”。',
    ai?'本套含生成图片，已在每处生成图片上标明“AI 生成”。发布及改稿时请保留标识。':'使用的图片来自店主确认的图库。',
    source.demo?'演示门店采用示例菜名和价格。用于真实经营前，请核对菜品、图片授权与售价。':'上墙前请复核门店价格、图片授权及实际供应。',
    spec.qr?'印刷前请在顾客所在网络扫码核对菜单。更换点单地址后请重新出稿。':'本稿没有点单码。'
  ].join('\n')+'\n'
}
function combined(source,spec){
  const hero=source.items.find(x=>x.id===spec.hero)
  const side=related(source.items,hero)
  const combo=[side.side?.name,side.drink?.name].filter(Boolean).join('、')
  const base=spec.cards[3].copy.trim().split(/\n{2,}#/)[0]
  const tags=spec.cards[3].copy.match(/(?:^|\s)#[\p{L}\p{N}_]+/gu)?.map(t=>t.trim()).join(' ')||''
  return [spec.cards[3].title,base,combo?'想加点别的，翻到后面看看'+combo+'。图里都是可以单点的菜品，按胃口来就好。':'吃多少，点多少。堂食、打包都可以。',tags].filter(Boolean).join('\n\n')+'\n'
}
async function png(p){
  return bitmap(p,p.mm?Math.round(p.mm[0]*300/25.4):1440)
}
async function archive(source,spec,photos){
  const groups=plateNames.map((name,i)=>Array.from({length:i===2?Math.ceil(source.items.length/8):1},(_,pg)=>compose(i,source,spec,photos,pg)))
  const zip=new JSZip()
  const add=(path,data,compress=false)=>zip.file(path,data,{compression:compress?'DEFLATE':'STORE',compressionOptions:{level:3}})
  for(const [i,pages] of groups.entries()){
    const name=spelling(i)
    if(i<3){
      add('01-门店印刷/'+name+'.pdf',await printPdf(pages))
      add('01-门店印刷/含出血/'+name+'-出血3mm.pdf',await printPdf(pages,true))
    }else{
      add('02-小红书图文/'+name+'.png',await png(pages[0]))
      add('02-小红书图文/配文/'+name+'.txt',captions(spec,i))
    }
    for(const page of pages){
      const full=name+pageSuffix(page)
      if(i===2)add('01-门店印刷/'+full+'.png',await png(page))
      add('03-可编辑源稿/'+(i<3?'印刷/':'图文/')+full+'.svg',editableSvg(page),true)
    }
  }
  add('02-小红书图文/整组配文.txt',combined(source,spec))
  add('印刷与发布说明.txt',readme(source,spec,groups))
  return zip.generateAsync({type:'nodebuffer',platform:'DOS'})
}

export async function renderJob(job) {
  const {source,spec,index=0,page=0,format,width=850,refs}=job
  const photos=await readPhotos(refs,format==='preview')
  if(format==='bundle'){
    const data=await archive(source,spec,photos)
    return {data,ext:'zip',type:'application/zip',name:'门店宣传整套'}
  }
  const p=compose(index,source,spec,photos,page)
  const name=spelling(index)+pageSuffix(p)
  const pics=p.pictures.filter(x=>x.ppi)
  const info={
    minPpi:pics.length?Math.floor(Math.min(...pics.map(x=>x.ppi))):0,
    ai:p.pictures.filter(x=>x.ai).length,
    count:p.pictures.length
  }
  if(format==='preview') return {data:await bitmap(p,width,true),type:'image/jpeg',name,ext:'jpg',...info}
  if(format==='png')return {data:await png(p),type:'image/png',name,ext:'png',...info}
  if(format==='svg')return {data:editableSvg(p),type:'image/svg+xml',name,ext:'svg',...info}
  if((format==='print'||format==='bleed')&&index<3){
    const pages=index===2?Array.from({length:Math.ceil(source.items.length/8)},(_,pg)=>compose(index,source,spec,photos,pg)):[p]
    return {data:await printPdf(pages,format==='bleed'),type:'application/pdf',ext:'pdf',name:spelling(index)+(format==='bleed'?'-出血3mm':''),...info}
  }
  throw Error('请选择下载格式')
}

if(parentPort) parentPort.on('message',async job=>{
  try{
    const result=await renderJob(job)
    const arr=Uint8Array.from(result.data)
    parentPort.postMessage({...result,data:arr},[arr.buffer])
  }catch(error){
    const msg=error?.message||''
    const safe=/^(?:缺少中文字体|字体不支持|排版超出|请选择|主推菜已|选中的菜)/.test(msg)
    parentPort.postMessage({error:safe?msg:'生成失败，请检查图片和文字'})
  }
})
