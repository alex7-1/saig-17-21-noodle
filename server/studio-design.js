// 一份几何稿，同步印刷品、门店菜单与六张图文。坐标按 1080 单位宽设计。
import {Page} from './studio-canvas.js'
import {related} from './studio-copy.js'
const cream='#FFF2D4',ivory='#FFF9EB',ink='#123D31',tomato='#CE4123',jade='#155040',black='#16342D',sun='#FFBE43'
const themes={
  classic:{red:tomato,green:jade,ink,cream,gold:sun,white:ivory},
  tea:{red:'#AD4C29',green:'#235750',ink:'#153E3F',cream:'#F8ECD7',gold:'#F6B65F',white:'#FFFBF1'},
  plum:{red:'#9E302F',green:'#34453C',ink:'#37282A',cream:'#FFEDDA',gold:'#FDA94D',white:'#FFFAF4'}
}
const right=(max=420,weight=650)=>({max,align:'right',weight})
const mid=(max=800,weight=700)=>({max,weight,align:'center'})
const serif=(max=952,weight=880)=>({family:'serif',max,weight})
const money=price=>(price/100).toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1')
const digits=n=>String(n).padStart(2,'0')
const PI=Math.PI
const n=a=>Math.round(a*100)/100

function logo(p,x,y,z,fg,accent) {
  const s=z/64
  const a=(X,Y)=>n(x+X*s)+' '+n(y+Y*s)
  p.circle(x+30*s,y+19*s,11*s,accent)
  p.path('M'+a(2,30)+'L'+a(62,30)+'Q'+a(56,56)+' '+a(32,56)+'Q'+a(8,56)+' '+a(2,30)+'Z',fg)
  p.rule(x+22*s,y+59*s,x+42*s,y+59*s,fg,4*s)
  p.rule(x+36*s,y+25*s,x+58*s,y+4*s,fg,3.4*s)
  p.rule(x+44*s,y+25*s,x+64*s,y+11*s,fg,3.4*s)
  p.circle(x+10*s,y+19*s,3*s,accent)
  p.circle(x+16*s,y+9*s,2.3*s,accent)
}
function brand(p,x,y,{fg=ink,mark=tomato,z=36,max=510}={}){
  logo(p,x,y-z*1.10,z*1.52,fg,mark)
  p.text(p.source.store.name,x+z*1.9,y,z,fg,{family:'serif',weight:880,tracking:.085,max:max-z*1.9})
}
function flag(p,title,x,y,col,fg,max=232){
  const w=Math.min(max,31*title.length+48)
  p.rect(x,y,w,56,col,28)
  p.text(title,x+w/2,y+38,28,fg,mid(w-28))
}
function radial(p,cx,cy,r1,r2,count,color,w,from=0,to=2*PI) {
  for(let i=0;i<count;i++){
    const a=from+(to-from)*i/count
    p.rule(cx+r1*Math.cos(a),cy+r1*Math.sin(a),cx+r2*Math.cos(a),cy+r2*Math.sin(a),color,w)
  }
}
function petal(p,x,y,r,color,petals=16,amp=.055){
  let d=''
  for(let i=0;i<=petals*6;i++){
    const t=PI*2*i/(petals*6)
    const len=r*(1+Math.cos(t*petals)*amp)
    d+=(i?'L':'M')+n(x+Math.cos(t)*len)+' '+n(y+Math.sin(t)*len)
  }
  p.path(d+'Z',color)
}
function roe(p,x,y,r,c1,c2){
  p.circle(x,y,r,c1)
  p.circle(x-r*.24,y-r*.3,r*.25,c2)
}
function noodles(p,x,y,w,h,count,stroke,color,offset=0){
  for(let i=0;i<count;i++){
    const Y=y+i*offset
    p.path('M'+x+' '+Y+'c'+n(w*.25)+' '+(-h)+' '+n(w*.38)+' '+h+' '+n(w*.66)+' '+n(-h*.25)+'S'+n(x+w*.95)+' '+n(Y+h*.2)+' '+n(x+w)+' '+n(Y-h*.1),null,color,stroke)
  }
}
function sideStamp(p,x,y,txt,fg,bg){
  p.rect(x,y,73,35+txt.length*47,bg,6)
  p.rect(x+6,y+6,61,23+txt.length*47,null,3,fg,1.7)
  ;[...txt].forEach((t,i)=>p.text(t,x+36.5,y+54+i*47,41,fg,{family:'serif',weight:870,align:'center'}))
}
function onCard(p,card,hero) {
  return card.image||hero.image
}
function picture(p,url,x,y,w,h,r,options={}){
  if(url&&p.photos.has(url))p.photo(url,x,y,w,h,r,options)
  else{
    const {green,cream,red}=p.palette
    p.rect(x,y,w,h,cream,r)
    const z=Math.min(w,h)*.62
    logo(p,x+(w-z)/2,y+(h-z)/2,z,green,red)
  }
}
function qrPanel(p,x,y,z=143,fg=ink) {
  if(!p.spec.qr||!p.source.link)return
  p.qr(x,y,z)
  p.text('扫码点单',x+z/2,y+z+29,23,fg,{...mid(z),tracking:.08})
}
function demoMark(p,x,y,fg,anchor='left'){
  if(!p.source.demo)return
  p.text('示例菜单',x,y,19,fg,{align:anchor,max:140,tracking:.1,weight:500})
}
function priceTag(p,hero,cx,cy,red,cream){
  petal(p,cx,cy,121,red,18,.038)
  p.circle(cx,cy,107,null,cream,2)
  p.text(hero.soldout?'售罄':'¥'+money(hero.price),cx,cy+22,86,cream,{...mid(177,900),family:'serif'})
  p.text(hero.soldout?'今日':'每份',cx,cy+65,24,cream,{...mid(148,550),tracking:.055})
}
function posterSun(p,card,hero){
  const {cream,green,red,ink,gold}=p.palette
  const h=p.h,b=p.bleed
  p.bg(cream)
  p.rect(-b,-b,1080+2*b,23+b,red)
  brand(p,61,113,{fg:green,mark:red,z:44})
  p.text('堂食  /  打包',1019,111,31,ink,{...right(),tracking:.06})
  p.rule(61,150,1019,150,green,2.5)
  p.rule(61,159,1019,159,green,1.3)
  p.centered(card.title,368,184,ink,{...serif(965,900),tracking:.025})
  p.centered(card.line,449,39,red,{max:948,weight:700,tracking:.035})
  p.circle(540,811,320,green)
  p.circle(540,811,304,null,cream,3)
  radial(p,540,811,278,294,96,gold,3.5)
  for(const [x,y,r] of [[131,577,35],[215,626,17],[95,665,12],[919,501,18],[997,556,36],[881,584,10],[107,1077,26],[213,1087,17],[55,1115,10],[682,1145,14]])roe(p,x,y,r,red,cream)
  noodles(p,-30,760,1140,185,9,12,red,24)
  p.circle(540,811,279,cream)
  p.circle(540,811,271,green)
  picture(p,onCard(p,card,hero),280,551,520,520,260)
  priceTag(p,hero,854,1039,red,cream)
  p.rule(61,1191,1019,1191,green,2.5)
  p.rule(61,1200,1019,1200,green,1.3)
  p.text(card.title===hero.name?(/面/.test(hero.name)?'面上桌，趁热拌':'今天，就点这份'):hero.name,61,1316,73,ink,serif(730))
  p.text(p.source.store.hours?'营业时间  '+p.source.store.hours:'进店坐坐，也可以打包。',65,1400,33,green,{max:700,tracking:.02})
  demoMark(p,65,1466,green)
  if(p.spec.qr) qrPanel(p,839,1247,171,ink)
  else sideStamp(p,921,1280,hero.soldout?'售罄':'单点',cream,red)
  p.rect(-b,h-23,1080+2*b,b+23,red)
}
function posterStir(p,card,hero){
  const {green,cream,red,ink,gold,white}=p.palette
  const b=p.bleed
  p.bg(green)
  brand(p,60,108,{fg:cream,mark:gold,z:42})
  p.text('堂食  /  打包',1020,107,32,cream,{...right(),tracking:.055})
  p.rule(61,147,1019,147,cream,2)
  p.centered(card.title,347,158,cream,{...serif(967,880),tracking:.04})
  p.centered(card.line,435,38,gold,{weight:560,tracking:.055})
  p.circle(419,810,302,red)
  p.path('M-10 1076 Q86 992 211 1050 T497 1058 T767 1042 T1092 1049 V1700 H-10Z',cream)
  for(let i=0;i<9;i++){
    const x=166+i*26,y=644-i*7
    p.path('M'+x+' '+y+'C'+(x-62)+' '+(y+132)+' '+(x+110)+' '+(y+212)+' '+(x+31)+' '+(y+355)+'S'+(x+105)+' 1060 '+(x+68)+' 1090',null,gold,15)
  }
  p.rule(93,635,894,468,white,20)
  p.rule(99,682,933,475,white,17)
  p.path('M60 913 H565 Q495 1130 311 1130 Q132 1130 60 913Z',ink,cream,6)
  p.path('M71 939 H555 Q547 963 534 978 H91Z',gold)
  p.rule(227,1135,397,1135,ink,22)
  for(let i=0;i<8;i++)p.circle(158+i*40,1011,9,cream)
  p.circle(747,829,277,gold)
  p.circle(747,829,268,green)
  radial(p,747,829,239,258,56,gold,3.2)
  p.circle(747,829,228,cream)
  picture(p,onCard(p,card,hero),525,607,444,444,222,{dx:.98})
  for(const [x,y,r] of [[94,770,24],[133,846,15],[54,859,9],[999,518,25],[940,558,12]])roe(p,x,y,r,gold,cream)
  p.text(hero.name,63,1283,84,ink,serif(721))
  const amt=p.text(hero.soldout?'今日售罄':'¥'+money(hero.price),61,1423,108,red,{max:405,weight:880})
  if(!hero.soldout)p.text('/ 份',84+amt,1418,31,ink,{max:123})
  demoMark(p,65,1481,ink)
  if(p.spec.qr)qrPanel(p,817,1213,185,ink)
  else brand(p,578,1431,{fg:green,mark:red,z:37,max:430})
}

function menu(p,card,hero){
  const {white,green,ink,red,gold,cream}=p.palette,b=p.bleed
  const items=p.source.items.slice(p.num*8,p.num*8+8)
  const pages=Math.ceil(p.source.items.length/8)
  p.bg(white)
  p.rect(-b,-b,1080+b*2,234+b,green)
  brand(p,52,77,{fg:cream,mark:gold,z:32})
  p.text(card.title,48,191,86,cream,serif(561))
  p.text(card.line,1021,181,30,gold,right(378))
  const step=268
  items.forEach((item,i)=>{
    const x=i%2===0?50:563, y=284+Math.floor(i/2)*step
    const img=item.id===hero.id&&card.image?card.image:item.image
    picture(p,img,x,y,192,192,96)
    const xx=x+211
    p.text(item.category||'单点',xx,y+42,26,green,{max:241,tracking:.085})
    const name=[...item.name]
    if(name.length<=9)p.text(item.name,xx,y+103,41,ink,{...serif(249),weight:800})
    else{
      const split=Math.ceil(name.length/2)
      p.text(name.slice(0,split).join(''),xx,y+81,28,ink,serif(249,780))
      p.text(name.slice(split).join(''),xx,y+115,28,ink,serif(249,780))
    }
    p.text(item.wait?'等补料':item.soldout?'今日售罄':'¥'+money(item.price),xx,y+173,46,red,{max:248,weight:780})
    p.rule(x,y+225,x+465,y+225,green,1)
  })
  if(items.length>1) p.rule(540,280,540,Math.min(1302,Math.ceil(items.length/2)*step+242),'#D3D2C5',1.6)
  p.rect(-b,1350,1080+2*b,p.h-1350+b,cream)
  p.text('堂食  /  打包',51,1422,35,ink,{max:325,weight:820,tracking:.05})
  p.text(p.source.store.hours?'营业时间  '+p.source.store.hours:'按份计价',51,1482,26,green,{max:500,weight:520})
  demoMark(p,643,1480,green)
  if(pages>1)p.text((p.num+1)+' / '+pages,643,1421,29,green,{max:121})
  if(p.spec.qr){
    p.qr(900,1370,133)
    p.text('扫码点单',880,1448,24,ink,right(130))
  }else logo(p,918,1387,90,green,red)
}
function noteHeader(p,num,fg,accent){
  brand(p,61,92,{fg,mark:accent,z:37})
  p.text(digits(num)+'   /   06',1018,91,31,fg,{...right(),tracking:.04})
  p.rule(61,132,1019,132,fg,2)
}
function noteFooter(p,fg=ink){
  p.rule(61,1322,1019,1322,fg,2)
  const item=p.source.items.find(x=>x.id===p.spec.hero)
  p.text(item.name,61,1390,27,fg,{max:535,weight:610,tracking:.06})
  if(p.source.demo)p.text('示例菜单',1019,1389,24,fg,right())
  else p.text('堂食  /  打包',1019,1389,25,fg,right())
}
function noteCover(p,c,hero){
  const {red,gold,cream,ink,white}=p.palette
  p.bg(red)
  noteHeader(p,1,cream,gold)
  p.centered(c.title,340,155,cream,{...serif(),tracking:.01})
  p.centered(c.line,431,42,cream,{max:960,weight:600})
  p.circle(540,883,395,gold)
  radial(p,540,883,404,426,64,gold,4)
  picture(p,onCard(p,c,hero),161,504,758,758,379)
  petal(p,860,1158,119,cream,15,.05)
  p.text(hero.soldout?'售罄':'¥'+money(hero.price),860,1179,75,red,{...mid(183,890),family:'serif'})
  p.text('门店单点',860,1222,24,ink,mid(173))
  noteFooter(p,white)
}
function noteCloseup(p,c,hero){
  const {red,ink,cream,green,gold}=p.palette
  p.bg(cream)
  noteHeader(p,2,green,red)
  p.text(c.title,54,301,122,ink,serif(958))
  p.text(c.line,61,394,42,red,{max:955,weight:630,tracking:.025})
  picture(p,onCard(p,c,hero),60,458,960,784,51,{zoom:1.36,dy:.35})
  for(const [x,y,r] of [[935,454,59],[826,448,21],[997,354,14],[115,1227,47],[206,1248,26],[270,1276,12]])roe(p,x,y,r,red,gold)
  noteFooter(p,green)
}
function noteMix(p,c,hero) {
  const {gold,green,cream,red,ink}=p.palette
  p.bg(green)
  noteHeader(p,3,cream,gold)
  p.text(c.title,57,302,121,cream,serif(954))
  p.text(c.line,62,392,40,gold,{max:955,weight:650})
  picture(p,onCard(p,c,hero),54,466,740,789,360,{dx:.97})
  const word=/面|粉/.test(hero.name)?'挑翻拌':'慢慢尝'
  ;[...word].forEach((s,i)=>{
    const y=591+i*263
    p.circle(928,y,84,i===1?gold:red)
    p.text(s,928,y+34,95,i===1?ink:cream,{...mid(139,850),family:'serif'})
    if(i<2){
      p.rule(928,y+112,928,y+157,cream,4)
      p.path('M916 '+(y+144)+'l12 13 12 -13',null,cream,4)
    }
  })
  noteFooter(p,cream)
}
function noteSide(p,c,hero,side) {
  const {cream,green,red,ink,gold}=p.palette
  p.bg(cream)
  noteHeader(p,4,ink,red)
  p.centered(c.title,304,119,green,serif(960))
  p.centered(c.line,389,39,red,{max:961,weight:635})
  p.circle(355,767,317,red)
  picture(p,hero.image,53,465,604,604,302)
  p.circle(771,984,273,green)
  picture(p,c.image||side?.image||hero.image,511,724,520,520,260)
  p.circle(629,792,59,gold)
  p.rule(605,792,653,792,ink,10)
  p.rule(629,768,629,816,ink,10)
  p.text(hero.name,987,576,42,ink,right(320,780))
  if(side){
    p.text(side.name,73,1197,53,ink,serif(385))
    p.text('单点  ¥'+money(side.price),73,1254,30,red,{max:405,weight:700})
  }
  noteFooter(p,ink)
}
function noteDrink(p,c,hero,drink){
  const {cream,red,green,ink,gold}=p.palette
  p.bg(gold)
  noteHeader(p,5,ink,red)
  p.text(c.title,57,311,125,ink,serif(969))
  p.text(c.line,65,400,41,ink,{max:920,weight:660,tracking:.04})
  p.rect(75,523,839,708,red,49)
  noodles(p,-70,740,1330,255,6,11,cream,31)
  picture(p,c.image||drink?.image||hero.image,164,468,832,711,36)
  p.rect(61,1103,479,129,green,64)
  p.text(drink?.name||hero.name,300,1189,58,cream,{...mid(423,840),family:'serif'})
  if(drink)p.text('单点  ¥'+money(drink.price),1006,1262,39,ink,right(365,770))
  noteFooter(p,ink)
}
function noteList(p,c,hero,side,drink){
  const {cream,green,white,red,ink,gold}=p.palette
  p.bg(red)
  noteHeader(p,6,white,gold)
  p.centered(c.title,313,131,cream,{...serif(949),tracking:.025})
  p.centered(c.line,403,44,cream,{max:944,weight:580})
  p.rect(59,473,962,773,cream,25)
  for(let i=0;i<23;i++){
    p.circle(103+i*39.75,473,10,red)
    p.circle(103+i*39.75,1246,10,red)
  }
  const list=[hero,side,drink].filter(Boolean)
  list.forEach((item,i)=>{
    const y=522+i*229+(3-list.length)*110
    picture(p,i===0?onCard(p,c,item):item.image,105,y,188,188,94)
    p.text(item.name,327,y+85,54,ink,serif(388,800))
    p.text(item.category||'门店单点',329,y+146,29,green,{max:388,weight:500})
    p.text(item.wait?'等补料':item.soldout?'售罄':'¥'+money(item.price),962,y+112,61,red,right(212,790))
    if(i<list.length-1)p.rule(108,y+208,973,y+208,green,1.5)
  })
  noteFooter(p,cream)
}
export function compose(index,source,spec,photos,pageNo=0){
  const p=new Page(index,source,spec,photos,pageNo)
  const hero=source.items.find(x=>x.id===spec.hero)
  if(!hero)throw Error('主推菜已下架，请重新选菜')
  const {side,drink}=related(source.items,hero)
  p.palette=themes[spec.color]||themes.classic
  const fn=[posterSun,posterStir,menu,noteCover,noteCloseup,noteMix,noteSide,noteDrink,noteList][index]
  if(!fn)throw Error('请选择版式')
  fn(p,spec.cards[index],hero,index===7?drink:side,drink)
  return p
}
