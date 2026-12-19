// 矢量图层同时驱动预览、可编辑源稿、成品图与印刷 PDF，避免各端稿件不同。
import {existsSync} from 'node:fs'
import {stat} from 'node:fs/promises'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'
import {Resvg} from '@resvg/resvg-js'
import sharp from 'sharp'
import {plateNames} from './studio-copy.js'
const {openSync} = createRequire(import.meta.resolve('pdfkit'))('fontkit')
const pt=72/25.4
const round=x=>Math.round(x*1000)/1000
const imageData=(mime,bytes)=>'data:'+mime+';base64,'+bytes.toString('base64')
const xml=s=>String(s).replace(/[&"<>']/g,k=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;',"'":'&apos;'})[k])
const families = new Map()
const glyphCache = new Map()
function font(family,weight) {
  const fontStyle=family+weight
  if(families.has(fontStyle)) return families.get(fontStyle)
  const serif=family==='serif'
  const n=serif?'Serif':'Sans'
  const win=join(process.env.WINDIR||'C:/Windows','Fonts')
  const paths=[
    process.env[serif?'STUDIO_SERIF':'STUDIO_SANS'],
    '/opt/saig17/fonts/Noto'+n+'SC.ttf',
    join(win,'Noto'+n+'SC-VF.ttf'),
    '/usr/share/fonts/opentype/noto/Noto'+n+'CJK-'+(weight>=700?'Bold':'Regular')+'.ttc',
    '/usr/share/fonts/opentype/noto/Noto'+n+'CJK-Regular.ttc',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
    '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
    '/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc',
    '/usr/share/fonts/noto/NotoSansCJK-Regular.ttc',
    '/System/Library/Fonts/PingFang.ttc',
    join(win,serif?'simkai.ttf':weight>=700?'msyhbd.ttc':'msyh.ttc'),join(win,'simhei.ttf')
  ].filter(Boolean)
  const path=paths.find(existsSync)
  if(!path) throw Error('缺少中文字体，请安装思源黑体或指定中文字库')
  let source=families.get(path)
  if(!source){
    source=openSync(path)
    if(source.fonts) source=source.fonts.find(f=>/SC|简体/.test(f.familyName))||source.fonts[0]
    families.set(path,source)
  }
  if(source.variationAxes?.wght) source=source.getVariation({wght:weight})
  families.set(fontStyle,source)
  return source
}

function shape(s,kind,weight,tracking) {
  const f=font(kind,weight), u=f.unitsPerEm
  let cursor=0
  const glyphs=[]
  for(const ch of s){
    const key=kind+weight+ch
    let d=glyphCache.get(key)
    if(!d){
      const g=f.glyphForCodePoint(ch.codePointAt(0))
      if(!g.id && ch.trim()) throw Error('字体不支持“'+ch+'”，请换个字')
      d={path:g.path.toSVG(),advance:g.advanceWidth/u}
      if(glyphCache.size>4096) glyphCache.clear()
      glyphCache.set(key,d)
    }
    if(d.path)glyphs.push({x:cursor,path:d.path})
    cursor+=d.advance+tracking
  }
  return {glyphs,u,length:cursor-tracking,name:f.familyName}
}
export class Page {
  constructor(index, source, spec, photos, page=0){
    this.index=index
    this.source=source
    this.spec=spec
    this.photos=photos
    this.num=page
    this.w=1080
    this.mm=index<2?[420,594]:index===2?[297,420]:null
    this.h=this.mm?this.w*this.mm[1]/this.mm[0]:1440
    this.bleed=this.mm?3*this.w/this.mm[0]:0
    this.items=[]
    this.pictures=[]
    this.texts=[]
    this.name=plateNames[index]
    this.seq=0
  }
  add(type,props){this.items.push({type,...props})}
  bg(fill){const b=this.bleed;this.rect(-b,-b,this.w+2*b,this.h+2*b,fill)}
  rect(x,y,w,h,fill,r=0,stroke=null,line=1){this.add('rect',{x,y,w,h,fill,r,stroke,line})}
  circle(x,y,r,fill,stroke=null,line=1){this.add('circle',{x,y,r,fill,stroke,line})}
  path(d,fill=null,stroke=null,line=1,cap='round'){this.add('path',{d,fill,stroke,line,cap})}
  rule(x,y,x2,y2,color,line=1){this.path('M'+x+' '+y+'L'+x2+' '+y2,null,color,line)}
  text(s,x,y,size,fill,options={}){
    s=String(s||'').replace(/\s+/g,' ').trim()
    if(!s) return 0
    const {family='sans',weight=600,align='left',max=1010,tracking=0}=options
    const shaped=shape(s,family,weight,tracking)
    const scale=Math.min(size,max/Math.max(0.01,shaped.length))
    const width=shaped.length*scale
    const left=x-(align==='center'?width/2:align==='right'?width:0)
    if(left<0||left+width>this.w+.1||y<scale*.79||y+scale*.10>this.h+.1) throw Error('排版超出边界，请缩短文字')
    this.add('text',{s,x:left,y,size:scale,fill,family,weight,width,tracking,shaped})
    this.texts.push({text:s,pt:round(scale*(this.mm?this.mm[0]*pt/this.w:1)),x:round(left),y:round(y),w:round(width)})
    return width
  }
  centered(s,y,size,fill,options={}){return this.text(s,540,y,size,fill,{align:'center',max:946,...options})}
  photo(url,x,y,w,h,r=0,{zoom=1,dx=.5,dy=.5,tag=true}={}){
    const p=this.photos.get(url)
    if(!p) throw Error('选中的菜品图片不可用，请换图')
    const ratio=Math.max(w/p.w,h/p.h)*zoom
    const iw=p.w*ratio,ih=p.h*ratio
    const ix=x+(w-iw)*dx, iy=y+(h-ih)*dy
    // 预览中缩图只用于省流量。有效清晰度按印刷稿实际包含的像素与裁切尺寸计。
    const ppi=this.mm?round(25.4*this.w/this.mm[0]*Math.min(p.printW/iw,p.printH/ih)):null
    this.add('photo',{p,x,y,w,h,r,ix,iy,iw,ih})
    this.pictures.push({ai:p.ai,name:p.name,sourceSize:[p.w,p.h],ppi,tag:p.ai&&tag})
    if(!p.ai||!tag)return
    const z=Math.min(23,Math.max(this.mm?15:18,Math.min(h,w)*.075))
    const tw=z*4.65,th=z*1.65
    const mid=r>=Math.min(w,h)*.45
    const tx=mid?x+(w-tw)/2:x+w-tw-Math.min(16,w*.055)
    const ty=mid?y+h-th-Math.max(h*.07,z*.75):y+h-th-Math.min(16,w*.055)
    this.rect(tx,ty,tw,th,'#153B32',th/2)
    this.text('AI 生成',tx+tw*.5,ty+th*.724,z,'#FFF8E9',{align:'center',weight:500,max:tw-z*.75})
  }
  qr(x,y,w){
    if(!this.spec.qr||!this.source.link) return
    const modules=QRCode.create(this.source.link,{errorCorrectionLevel:'M'}).modules
    const pitch=w/(modules.size+8)
    let path=''
    this.rect(x,y,w,w,'#FFFFFF',5)
    for(let r=0;r<modules.size;r++){
      for(let col=0;col<modules.size;col++)if(modules.get(r,col)){
        const xx=round(x+(col+4)*pitch), yy=round(y+(r+4)*pitch)
        const s=round(pitch+.012)
        path+='M'+xx+' '+yy+'h'+s+'v'+s+'h-'+s+'Z'
      }
    }
    this.path(path,'#0C2923')
  }
}

const photoCache=new Map()
export async function readPhotos(refs,preview=false) {
  const photos=new Map()
  for(const ref of refs){
    const st=await stat(ref.path)
    const key=[ref.path,st.size,st.mtimeMs,preview].join('|')
    let p=photoCache.get(key)
    if(p){
      photos.set(ref.url,{...p,name:ref.name,ai:ref.ai})
      continue
    }
    const cap=preview?1230:5600
    const input=sharp(ref.path,{limitInputPixels:65_000_000}).rotate()
      .resize(cap,cap,{fit:'inside',withoutEnlargement:true})
      .flatten({background:'#fff7eb'}).toColourspace('srgb')
    const meta=await input.metadata()
    const {data,info}=await input.jpeg({quality:preview?88:98,chromaSubsampling:'4:4:4'}).toBuffer({resolveWithObject:true})
    const portrait=[5,6,7,8].includes(meta.orientation)
    const ratio=Math.min(1,5600/Math.max(meta.width,meta.height))
    p={bytes:data,w:info.width,h:info.height,printW:Math.round((portrait?meta.height:meta.width)*ratio),printH:Math.round((portrait?meta.width:meta.height)*ratio)}
    while(photoCache.size>36||[...photoCache.values()].reduce((a,b)=>a+b.bytes.length,0)>36000000)photoCache.delete(photoCache.keys().next().value)
    photoCache.set(key,p)
    photos.set(ref.url,{...p,name:ref.name,ai:ref.ai})
  }
  return photos
}

function toSvg(page,editable=false){
  const w=page.w,h=page.h, mm=page.mm
  const ww=editable&&mm?mm[0]+'mm':w, hh=editable&&mm?mm[1]+'mm':h
  let out='<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+ww+'" height="'+hh+'" viewBox="0 0 '+w+' '+h+'"><title>'+xml(page.name)+'</title>\n'
  const clips=[]
  for(const [id,a] of page.items.entries()){
    const color=' fill="'+(a.fill||'none')+'"'+(a.stroke?' stroke="'+a.stroke+'" stroke-width="'+a.line+'" stroke-linecap="'+(a.cap||'round')+'" stroke-linejoin="round"':'')
    if(a.type==='rect') out+='<rect x="'+a.x+'" y="'+a.y+'" width="'+a.w+'" height="'+a.h+'" rx="'+a.r+'"'+color+'/>'
    if(a.type==='circle')out+='<circle cx="'+a.x+'" cy="'+a.y+'" r="'+a.r+'"'+color+'/>'
    if(a.type==='path')out+='<path d="'+a.d+'"'+color+'/>'
    if(a.type==='text'){
      if(editable){
        const fallback=a.family==='serif'?'Noto Serif SC,Source Han Serif SC,SimSun,serif':'Noto Sans SC,Source Han Sans SC,Microsoft YaHei,sans-serif'
        out+='<text id="text-'+id+'" x="'+round(a.x)+'" y="'+round(a.y)+'" font-size="'+round(a.size)+'" font-family="'+xml(a.shaped.name)+','+fallback+'" font-weight="'+a.weight+'" letter-spacing="'+round(a.tracking*a.size)+'"'+color+'>'+xml(a.s)+'</text>'
      }else{
        out+='<g transform="translate('+a.x+' '+a.y+') scale('+(a.size/a.shaped.u)+' '+(-a.size/a.shaped.u)+')"'+color+'>'
        for(const g of a.shaped.glyphs) out+='<path transform="translate('+round(g.x*a.shaped.u)+' 0)" d="'+g.path+'"/>'
        out+='</g>'
      }
    }
    if(a.type==='photo'){
      clips.push('<clipPath id="mask-'+id+'"><rect x="'+a.x+'" y="'+a.y+'" width="'+a.w+'" height="'+a.h+'" rx="'+a.r+'"/></clipPath>')
      out+='<g id="photo-'+id+'" clip-path="url(#mask-'+id+')"><image width="'+a.iw+'" height="'+a.ih+'" x="'+a.ix+'" y="'+a.iy+'" xlink:href="'+imageData('image/jpeg',a.p.bytes)+'"/></g>'
    }
    out+='\n'
  }
  return out.replace('</title>','</title><defs>'+clips.join('')+'</defs>')+'</svg>'
}
export const editableSvg=page=>Buffer.from(toSvg(page,true))
export async function bitmap(page,width,preview=false) {
  const opt={fitTo:{mode:'width',value:width},font:{loadSystemFonts:false}}
  const engine=new Resvg(toSvg(page),opt)
  const rendered=engine.render()
  const raw=sharp(rendered.pixels,{raw:{width:rendered.width,height:rendered.height,channels:4}}).removeAlpha()
  if(preview)return raw.jpeg({quality:92,chromaSubsampling:'4:4:4'}).toBuffer()
  const out=page.mm?raw.withMetadata({density:300}):raw
  return out.png({compressionLevel:5}).toBuffer()
}

function drawPdf(page,doc,bleed){
  const [mw,mh]=page.mm
  const b=bleed?3*pt:0
  const w=mw*pt+2*b,h=mh*pt+2*b
  doc.addPage({size:[w,h],margin:0})
  const boxes=doc.page.dictionary.data
  boxes.TrimBox=[b,b,w-b,h-b]
  boxes.BleedBox=[0,0,w,h]
  boxes.CropBox=[0,0,w,h]
  doc.save().translate(b,b).scale(mw*pt/page.w)
  doc.lineJoin('round').lineCap('round')
  for(const a of page.items){
    if(a.type==='text'){
      doc.save().translate(a.x,a.y).scale(a.size/a.shaped.u,-a.size/a.shaped.u)
      for(const g of a.shaped.glyphs){
        doc.save().translate(g.x*a.shaped.u,0).path(g.path).fill(a.fill).restore()
      }
      doc.restore()
    }else if(a.type==='photo'){
      doc.save().roundedRect(a.x,a.y,a.w,a.h,a.r).clip()
      doc.image(a.p.bytes,a.ix,a.iy,{width:a.iw,height:a.ih})
      doc.restore()
    }else{
      doc.save().lineCap(a.cap||'round').lineWidth(a.line)
      if(a.type==='rect') doc.roundedRect(a.x,a.y,a.w,a.h,a.r)
      if(a.type==='circle') doc.circle(a.x,a.y,a.r)
      if(a.type==='path') doc.path(a.d)
      if(a.stroke&&a.fill)doc.fillAndStroke(a.fill,a.stroke)
      else if(a.stroke)doc.stroke(a.stroke)
      else doc.fill(a.fill)
      doc.restore()
    }
  }
  doc.restore()
}
export function printPdf(pages,bleed=false){
  return new Promise((resolve,reject)=>{
    const chunks=[]
    const doc=new PDFDocument({autoFirstPage:false,compress:true,info:{Title:pages[0].name,Author:pages[0].source.store.name,Creator:'门店宣传台'}})
    doc.on('data',x=>chunks.push(x))
    doc.on('end',()=>resolve(Buffer.concat(chunks))).on('error',reject)
    for(const p of pages) drawPdf(p,doc,bleed)
    doc.end()
  })
}
