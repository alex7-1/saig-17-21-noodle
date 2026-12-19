// 生成暗色主题覆盖表 public/dark.css：读 public 里各页面的原样式，把带颜色的声明按亮度换算成暗色版。
// 只在 <html data-theme="dark"> 时生效；原样式文件一个字都不改，方便叠到线上版本。
// 用法：node tools/build-dark.mjs        （改了任何 public/*.css 后重跑一次）
//       node tools/build-dark.mjs --check（只核对 dark.css 是否和原样式对得上，不写文件）
// 换算规则（OKLab 亮度 L，0 黑 1 白）：
//  · 底色：浅色（L≥0.6）翻成深色，越白越深，纯白当卡片面比页面底稍亮；中间色（按钮、徽章）略压暗；深色保留。
//  · 文字：深色字（L<0.62）翻成浅色字；本来就浅的字（按钮上的白字）保留。
//  · 线条：浅线翻成暗处看得见的灰线，深线翻成浅线。
// 为了不打乱原来的层叠顺序，同一类属性的每一条声明都会镜像一份（没有颜色的照抄），选择器前加 html[data-theme="dark"]。
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const pub=path.join(root,'public')
const OUT='dark.css'
// 只处理正式页面用到的样式；five.css 属于已下线的老入口（服务器直接转到后厨），不处理。
const SKIP=new Set([OUT,'theme.css','five.css'])
const files=readdirSync(pub).filter(f=>f.endsWith('.css')&&!SKIP.has(f)).sort()
const DARK='[data-theme="dark"]'

// ---------- 颜色换算 ----------
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const toLin=c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4
const toGam=c=>c<=0.0031308?12.92*c:1.055*c**(1/2.4)-0.055
function rgbToOklch([r,g,b]){
 r=toLin(r);g=toLin(g);b=toLin(b)
 const l=Math.cbrt(0.4122214708*r+0.5363325363*g+0.0514459929*b)
 const m=Math.cbrt(0.2119034982*r+0.6806995451*g+0.1073969566*b)
 const s=Math.cbrt(0.0883024619*r+0.2817188376*g+0.6299787005*b)
 const L=0.2104542553*l+0.7936177850*m-0.0040720468*s
 const A=1.9779984951*l-2.4285922050*m+0.4505937099*s
 const B=0.0259040371*l+0.7827717662*m-0.8086757660*s
 return [L,Math.hypot(A,B),Math.atan2(B,A)]
}
function oklchToRgbRaw(L,C,h){
 const A=C*Math.cos(h),B=C*Math.sin(h)
 const l=(L+0.3963377774*A+0.2158037573*B)**3
 const m=(L-0.1055613458*A-0.0638541728*B)**3
 const s=(L-0.0894841775*A-1.2914855480*B)**3
 return [4.0767416621*l-3.3077115913*m+0.2309699292*s,-1.2684380046*l+2.6097574011*m-0.3413193965*s,-0.0041960863*l-0.7034186147*m+1.7076147010*s]
}
function oklchToRgb(L,C,h){
 // 超出屏幕色域时降低鲜艳度，亮度和色相不变。
 for(let i=0;i<40;i++){const lin=oklchToRgbRaw(L,C,h);if(lin.every(v=>v>=-1e-4&&v<=1+1e-4))return lin.map(v=>toGam(clamp(v)));C*=0.9}
 return oklchToRgbRaw(L,0,h).map(v=>toGam(clamp(v)))
}
const NAMED={white:'#ffffff',black:'#000000'}
function parseColor(t){
 const low=t.toLowerCase()
 if(NAMED[low])t=NAMED[low]
 let m=t.match(/^#([0-9a-f]{3,8})$/i)
 if(m){let h=m[1];if(h.length===3||h.length===4)h=[...h].map(c=>c+c).join('');if(h.length!==6&&h.length!==8)return null
  const n=i=>parseInt(h.slice(i,i+2),16)/255;return {rgb:[n(0),n(2),n(4)],a:h.length===8?n(6):1}}
 m=t.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i)
 if(m){const a=m[4]===undefined?1:m[4].endsWith('%')?parseFloat(m[4])/100:parseFloat(m[4]);return {rgb:[m[1]/255,m[2]/255,m[3]/255],a}}
 return null
}
const hex2=v=>Math.round(clamp(v)*255).toString(16).padStart(2,'0')
const fmt=(rgb,a)=>'#'+rgb.map(hex2).join('')+(a<0.999?hex2(a):'')

function mapColor(token,role){
 const c=parseColor(token);if(!c)return token
 let [L,C,h]=rgbToOklch(c.rgb)
 if(role==='text'){
  if(L<0.62){L=0.95-L*0.38;C=Math.min(C,0.11)}
 }else if(role==='line'){
  if(L>=0.6){L=0.3+(1-L)*0.5;C=Math.min(C*1.1,0.07)}
  else if(L<0.35){L=0.95-L*0.38;C=Math.min(C,0.11)}
 }else{ // 底色、阴影
  if(L>=0.995&&C<0.01){L=0.225;C=0.008;h=2.6} // 纯白：卡片面，比页面底稍亮，带一点店里的墨绿
  else if(L>=0.6){L=0.16+(1-L)*0.6;C=Math.min(C*1.1,0.07)}
  else if(L>=0.35){L=L*0.9;C=C*0.95}
 }
 return fmt(oklchToRgb(L,C,h),c.a)
}
const COLOR_RE=/#[0-9a-fA-F]{3,8}\b|\brgba?\([^)]*\)|\b(?:white|black)\b/g
const mapValue=(v,role)=>v.replace(/url\([^)]*\)|"[^"]*"|'[^']*'/g,s=>'\u0000'+Buffer.from(s).toString('base64')+'\u0000')
 .replace(COLOR_RE,t=>mapColor(t,role))
 .replace(/\u0000([^\u0000]*)\u0000/g,(_,b)=>Buffer.from(b,'base64').toString())

// ---------- 哪些属性算颜色 ----------
function roleOf(prop){
 if(prop==='color'||prop==='caret-color'||prop==='-webkit-text-fill-color'||prop==='text-decoration-color'||prop==='fill'||prop==='stroke')return 'text'
 if(/^border(-|$)/.test(prop)&&!/radius|width|style|spacing|collapse|image/.test(prop))return 'line'
 if(/^outline(-color)?$/.test(prop)||prop==='column-rule'||prop==='scrollbar-color')return 'line'
 if(prop==='background'||prop==='background-color'||prop==='background-image'||prop==='box-shadow'||prop==='text-shadow')return 'bg'
 return null
}

// ---------- 简单的 CSS 解析 ----------
function stripComments(s){return s.replace(/\/\*[\s\S]*?\*\//g,'')}
function readBlock(s,i){ // s[i] 是 '{'，返回配对的 '}' 位置
 let depth=0,q=null
 for(let j=i;j<s.length;j++){const ch=s[j]
  if(q){if(ch==='\\'){j++;continue}if(ch===q)q=null;continue}
  if(ch==='"'||ch==="'"){q=ch;continue}
  if(ch==='{')depth++;else if(ch==='}'){depth--;if(depth===0)return j}
 }
 throw new Error('大括号不配对')
}
function splitTop(s,sep){ // 按顶层分隔符切开（跳过括号和引号）
 const out=[];let depth=0,q=null,cur=''
 for(let j=0;j<s.length;j++){const ch=s[j]
  if(q){cur+=ch;if(ch==='\\'){cur+=s[++j]??'';continue}if(ch===q)q=null;continue}
  if(ch==='"'||ch==="'"){q=ch;cur+=ch;continue}
  if(ch==='('||ch==='[')depth++;else if(ch===')'||ch===']')depth--
  if(ch===sep&&depth===0){out.push(cur);cur='';continue}
  cur+=ch
 }
 if(cur.trim())out.push(cur);return out
}
function parse(s){
 const nodes=[];let i=0
 while(i<s.length){
  while(i<s.length&&/\s/.test(s[i]))i++
  if(i>=s.length)break
  let j=i,q=null
  for(;j<s.length;j++){const ch=s[j];if(q){if(ch==='\\'){j++;continue}if(ch===q)q=null;continue}if(ch==='"'||ch==="'"){q=ch;continue}if(ch==='{'||ch===';')break}
  const prelude=s.slice(i,j).trim()
  if(s[j]===';'||j>=s.length){i=j+1;continue} // @import、@charset 之类
  const end=readBlock(s,j),body=s.slice(j+1,end)
  if(prelude.startsWith('@')){
   const name=prelude.slice(1).split(/[\s(]/)[0].toLowerCase()
   if(['media','supports','container','layer'].includes(name))nodes.push({at:prelude,children:parse(body)})
   // @keyframes、@font-face、@page 不处理
  }else nodes.push({sel:prelude,decls:splitTop(body,';').map(d=>d.trim()).filter(Boolean)})
  i=end+1
 }
 return nodes
}

// ---------- 自定义属性（--xx）按用途判断换算方式 ----------
const sources=files.map(f=>({f,css:stripComments(readFileSync(path.join(pub,f),'utf8'))}))
const usage={}
for(const {css} of sources)for(const m of css.matchAll(/([-a-zA-Z]+)\s*:\s*([^;{}]*)/g)){
 const role=roleOf(m[1].toLowerCase());if(!role)continue
 for(const v of m[2].matchAll(/var\(\s*(--[-\w]+)/g)){(usage[v[1]]??={text:0,line:0,bg:0})[role]++}
}
function customRole(name,value){
 const u=usage[name]
 if(u){const best=Object.entries(u).sort((a,b)=>b[1]-a[1])[0];if(best[1]>0)return best[0]}
 // 没直接用在颜色属性上（例如只在别的变量或渐变里）：按名字猜，猜不出按底色处理。
 if(/ink|text|mute|subtle|time|quiet/.test(name))return 'text'
 if(/line|border|rim|rule/.test(name))return 'line'
 return 'bg'
}

// 同一个颜色变量既当底色又当文字色时（比如 --green 既是按钮底又是强调字），一种换算顾不了两头。
// 所以每个颜色变量另出三个分身：--x--bg、--x--text、--x--line，镜像声明里按用途改用对应分身。
const ROLES=['bg','text','line']
const colorVars=new Set()
for(let round=0;round<5;round++)for(const {css} of sources)for(const m of css.matchAll(/(--[-\w]+)\s*:\s*([^;{}]*)/g)){
 const name=m[1].toLowerCase(),val=m[2]
 if(new RegExp(COLOR_RE.source,'i').test(val)||[...val.matchAll(/var\(\s*(--[-\w]+)/g)].some(v=>colorVars.has(v[1].toLowerCase())))colorVars.add(name)
}
const aliasVars=(v,role)=>v.replace(/var\(\s*(--[-\w]+)/g,(s,name)=>colorVars.has(name.toLowerCase())?'var('+name+'--'+role:s)

function prefixSelector(sel){
 return splitTop(sel,',').map(x=>{
  x=x.trim()
  if(/^:root\b/.test(x))return ':root'+DARK+x.slice(5)
  if(/^html\b/.test(x))return 'html'+DARK+x.slice(4)
  return 'html'+DARK+' '+x
 }).join(',')
}

// 这些颜色代表真实印刷色（海报配色色块），暗色下也照原样显示。
// 第二类：在暗色下仍是亮色底的元素（例如招牌上的金色搪瓷牌），里面的字和线也照原样保持深色。
const KEEP=[/\.st-palette\b/,/\.enamel-sign\b/]
// 金色、杏色这类“亮而鲜”的强调底配深色字（同一条规则里写明）时，暗色下保留成亮色按钮、字也保留深色，
// 不然主按钮会变成暗棕一团，不醒目。
const globalVars={}
for(const {css} of sources)for(const m of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)){
 const sel=m[1].trim(),scoped=/^(:root|html|body)\b/.test(sel)
 for(const d of m[2].matchAll(/(--[-\w]+)\s*:\s*([^;]*)/g))if(scoped||!(d[1] in globalVars))globalVars[d[1]]=d[2].trim()
}
function resolve(v,depth=0){
 if(depth>6)return v
 return v.replace(/var\(\s*(--[-\w]+)\s*(?:,([^()]*))?\)/g,(s,name,fb)=>name in globalVars?resolve(globalVars[name],depth+1):(fb??s))
}
function firstColor(v){const m=resolve(v).match(COLOR_RE);return m?parseColor(m[0]):null}
function isAccentPair(decls){
 const last=p=>{let v=null;for(const d of decls){const k=d.indexOf(':');if(k>0&&d.slice(0,k).trim().toLowerCase()===p)v=d.slice(k+1).trim()}return v}
 const bg=last('background-color')??last('background'),fg=last('color')
 if(!bg||!fg)return false
 const b=firstColor(bg),f=firstColor(fg);if(!b||!f||b.a<0.9)return false
 const [Lb,Cb]=rgbToOklch(b.rgb),[Lf]=rgbToOklch(f.rgb)
 return Lb>=0.6&&Lb<=0.95&&Cb>=0.08&&Lf<0.5
}
const accent=v=>resolve(v).replace(COLOR_RE,t=>{const c=parseColor(t);if(!c)return t;const [L,C,h]=rgbToOklch(c.rgb);return fmt(oklchToRgb(L*0.93,C,h),c.a)})

let mirrored=0,changed=0,pairs=0
function emit(nodes,indent=''){
 let out=''
 for(const n of nodes){
  if(n.at){const inner=emit(n.children,indent+' ');if(inner)out+=indent+n.at+'{\n'+inner+indent+'}\n';continue}
  const decls=[]
  const keep=KEEP.some(r=>r.test(n.sel)),pair=!keep&&isAccentPair(n.decls)
  if(pair)pairs++
  for(const d of n.decls){
   const k=d.indexOf(':');if(k<0)continue
   const prop=d.slice(0,k).trim(),low=prop.toLowerCase(),val=d.slice(k+1).trim()
   if(keep&&roleOf(low)){decls.push(prop+':'+val);mirrored++;continue}
   if(pair&&(low==='background'||low==='background-color')){decls.push(prop+':'+accent(val));mirrored++;changed++;continue}
   if(pair&&low==='color'){decls.push(prop+':'+resolve(val));mirrored++;continue}
   if(low.startsWith('--')){
    if(!colorVars.has(low))continue
    const main=customRole(low,val)
    decls.push(prop+':'+mapValue(aliasVars(val,main),main))
    for(const r of ROLES)decls.push(prop+'--'+r+':'+mapValue(aliasVars(val,r),r))
    mirrored++;changed++;continue
   }
   const role=roleOf(low)
   if(!role)continue
   const next=mapValue(aliasVars(val,role),role);mirrored++;if(next!==val)changed++
   decls.push(prop+':'+next)
  }
  if(decls.length)out+=indent+prefixSelector(n.sel)+'{'+decls.join(';')+'}\n'
 }
 return out
}

let body=''
for(const {f,css} of sources){
 const part=emit(parse(css))
 if(part)body+='/* ---- '+f+' ---- */\n'+part
}
const header='/* 由 tools/build-dark.mjs 生成，别手改；要调整暗色请改 public/theme.css 或生成脚本后重跑。 */\n'
const result=header+body
const target=path.join(pub,OUT)
if(process.argv.includes('--check')){
 let old='';try{old=readFileSync(target,'utf8')}catch{}
 if(old!==result){console.error('dark.css 和原样式对不上，请运行 node tools/build-dark.mjs');process.exit(1)}
 console.log('dark.css 已是最新')
}else{
 writeFileSync(target,result)
 console.log('写出 public/'+OUT+'：'+files.length+' 份样式，镜像 '+mirrored+' 条声明，其中换色 '+changed+' 条，保留亮色强调按钮 '+pairs+' 处，'+Buffer.byteLength(result)+' 字节')
}
