import {tasks} from './astra.js'
// 只用当前门店的上架资料写稿。版面上的菜名、单价和角标由绘图层添加。
export const plateNames = [
  '招牌海报','风味海报','门店菜单','封面','看细节','吃法','配小菜','配饮品','点单清单'
]
export const limits = { title:12, line:26, copy:440 }
export function blocked(text) {
  const flat = String(text).normalize('NFKC').replace(/[\s\p{P}\p{Cf}·~*_]+/gu,'').toLowerCase()
  if (/最(正宗|好|佳|大|高|棒|牛|强|美|顶|优|强|划算|鲜|香|便宜|有名|地道|赞|热|懂|全|爱|火|受欢迎|受|适合|靓|值得|具|独特|好吃|长|低|多|贵|便捷|新鲜|严|实惠|纯|快|早|新|劲|甜|省|有|难忘|神|可口)|第[一1壹]|全球首|全国首|唯一|独家|顶[级尖]|首创|首选|首家|无敌|绝对|包治|极[致品]|天花板|世界级|国家级|全网|no[1一]|100%|销冠|冠军|最好吃|极限/.test(flat)) return '请删掉极限词和绝对化说法'
  if (/药效|功效|疗效|治愈|治疗|减[肥脂]|瘦身|排毒|防癌|抗癌|养胃|暖胃|补气|补血|降压|降糖|降血|降脂|降火|降三高|增强免疫|免疫力|润[肺喉肠]|保健|养生|健脾|滋补|防病|治病|祛湿|护肝|药用|抗病|美容|美白|祛痘|延缓衰老|延年|助眠|调理|提神|抗氧|助消化|开胃|解暑|化痰|清热|消炎|消食|防感冒|疗愈|补钙|三高|补肾/.test(flat)) return '请删掉功效类说法'
  if (/明星同款|明星代言|官方认证|名人推荐|代言人/.test(flat)) return '请勿使用名人背书'
  if (/(?:1[3-9]\d{9}|\w+@[\w.-]+[.]\w+|https?:\/\/)/i.test(String(text))) return '请删掉联系方式或网址'
  return ''
}
export function copyIssue(s) {
  if (/[¥￥]\s*[0-9]|[0-9０-９一二三四五六七八九十零两百]+\s*(?:元|块钱|块一|块\/)|(?:售价|价格|到手价)\s*[:：]?\s*\d/.test(s)) return '价格跟着菜单变，文案里请勿写死金额'
  return blocked(s)
}
export function related(items,hero) {
  const others=items.filter(p=>p.id!==hero.id&&!p.soldout)
  const find=(regex,except)=>others.find(p=>p.id!==except?.id && regex.test(p.category+p.name))
  const side=find(/黄瓜|凉菜/) || find(/小食|小菜|小碟|豆皮|小吃/) || null
  const drink=find(/酸梅/,side) || find(/饮|喝|茶|汤|豆浆|蛋酒|汽水|果汁/,side) || null
  return {side,drink}
}
function short(s,n=limits.title){ return Array.from(String(s)).slice(0,n).join('') }
function tags(source,hero) {
  const subject =s=>String(s).replace(/[^\p{L}\p{N}]/gu,'').slice(0,12)
  return [source.store.city?'#'+subject(source.store.city)+'美食':'#今日菜单','#'+subject(hero.name),'#午饭吃什么'].join(' ')
}
export function defaults(source,id) {
  const {items,store,images}=source
  const hero=items.find(p=>p.id===Number(id))||items.find(p=>!p.soldout)||items[0]
  if(!hero) return null
  const signature=/鱼籽炸酱面/.test(hero.name)
  const noodle=/面|粉/.test(hero.name)
  const lift=signature?images.find(a=>a.url==='/pics/lift.png')?.url || '':''
  const {side,drink}=related(items,hero)
  const main=hero.name
  const hook=signature?'鱼籽、炸酱、黄瓜丝，拌在同一筷子里。':'一份'+short(main,13)+'，堂食、打包都可以。'
  const one=(title,line,copy='',image='')=>({title:short(title),line:short(line,limits.line),image,copy:copy?copy+'\n\n'+tags(source,hero):''})
  const featured = signature ? '一碗面里，有三种口感。夹起面条时，带一点鱼籽，再卷两根黄瓜丝。酱香裹着面，咬下去又有一点脆。' : '今天给大家看看店里的'+main+'。想坐下来慢慢吃，或者带着走，点单时都可以选。'
  return {
    hero:hero.id, color:'classic', qr:true,
    cards:[
      one(main,hook),
      one(noodle?'趁热拌一拌':'今天来一份',signature?'一筷子卷起酱香，也带起鱼籽的鲜。':'今天的餐桌，留个位置给它。','',lift),
      one('门店菜单','选好这一餐，堂食或打包'),
      one(signature?short(store.city||'江城',7)+'这一碗':'今天吃什么',signature?'鱼籽炸酱面，趁热拌。':'在'+short(store.name,12)+'，点一份'+short(main,6)+'。',featured),
      one(signature?'看这一颗颗':'近看这一份',signature?'橙亮的鱼籽，和深褐色的炸酱。':'把镜头拉近，慢慢看它的细节。',signature?'把镜头拉近才看得清，橙亮的鱼籽挨着棕褐色的炸酱，旁边是切成细丝的黄瓜。吃这碗面，你会先尝鱼籽，还是直接拌开？':'换个角度看看'+main+'。想了解这道菜的搭配，打开菜单就可以看到店里还有哪些选择。'),
      one(noodle?'拌好再开吃':'来尝一口',signature?'挑起、翻面、轻轻拌匀。':'选好喜欢的口味，坐下来好好吃一餐。',signature?'鱼籽炸酱面上桌后，先从碗底挑起面条，翻两下，让酱裹上面。再拌进鱼籽和黄瓜丝，夹起来就是满满一筷子。':'这一餐，我想给'+main+'留一点时间。找个位置坐下来，慢慢尝，也可以打包带走。',lift),
      one(side?'再配一小碟':'堂食或打包',side?short(main,10)+'与'+short(side.name,10)+'，同桌正好。':'赶时间就带走，有空就坐下来吃。',side?'给'+main+'找个搭子，这次选了'+side.name+'。两样都能在店里单点，想和朋友分着吃，也可以把小碟放在中间。':'在店里点'+main+'，可以堂食，也可以直接选打包。按自己的节奏安排这一餐。',side?.image||''),
      one(drink?'再喝一口':'给午饭留点空',drink?'今天的搭档是'+short(drink.name,12)+'。':'一人一份，按自己的节奏来。',drink?main+'旁边，我会放一份'+drink.name+'。两样分开点，吃一口、喝一口，午饭就有了自己的节奏。':'今天的午饭选了'+main+'。也许不需要点很多，一份自己想吃的就好。',drink?.image||''),
      one('这顿怎么点','单点或搭配，按自己的胃口来。','今天的点单清单里有'+[hero,side,drink].filter(Boolean).map(i=>i.name).join('、')+'。这些都是单点菜品，想吃哪样就选哪样。店里可以堂食，也能打包。')
    ]
  }
}
export function localAlternative(index,source,spec) {
  const hero=source.items.find(p=>p.id===spec.hero)
  const base=defaults(source,spec.hero).cards[index]
  const alt=[
    '今天，留点时间吃一份喜欢的。',
    '慢慢尝这一份，也可以打包带走。',
    '今天点什么，自己挑。',
    '午饭时间到了，今天就选它。',
    '换个角度，看看这份细节。',
    '把这一餐留给自己。',
    '一个人吃，或是一起分。',
    '吃几口，停下来聊两句。',
    '来店里，点你喜欢的那一份。'
  ][index]
  const prev=spec.cards[index]
  const line=prev.line===alt?base.line:alt
  const copy=prev.copy && line===alt?line+'\n\n'+base.copy:base.copy
  return {line,copy:short(copy,limits.copy),title:prev.title||short(hero.name)}
}
export async function writeWithModel(ctx,source,spec,index) {
  const hero=source.items.find(p=>p.id===spec.hero)
  const {side,drink}=related(source.items,hero)
  const mode=index>=3?'小红书图文':'印刷版面'
  // 不发送原稿、用户上传的图片、评价、订单、账目、联系方式或带权限的链接。
  const info={品牌:source.store.name,用途:mode,版式:plateNames[index],主推菜:hero.name,
    版面要求:'仅返回合法 JSON，line 为单行纯文字，不超过 26 字。不要表情、话题标签、售价、功效或排名。'+
      (index>=3?'copy 为 60 到 180 字的配文，写成一段，食材只用菜品说明中的。':'copy 为空字符串。')}
  if([2,6,7,8].includes(index)) info.搭配=[side?.name,drink?.name].filter(Boolean)
  if(hero.desc)info.菜品说明=hero.desc
  let result
  try{
    result=await ctx.ask(tasks.copy,JSON.stringify(info),{task:'copy'})
  }catch{
    return {...localAlternative(index,source,spec),mode:'local'}
  }
  try{
    const raw = JSON.parse(String(result).match(/\{[\s\S]*\}/)?.[0]||'{}')
    const line=typeof raw.line==='string'?raw.line.trim():''
    const copy=index<3?'':typeof raw.copy==='string'?raw.copy.trim():''
    if(!line||[...line].length>limits.line||/\s{2,}|[\r\n]/.test(line)||copyIssue(line+copy)
      ||index>=3&&(!copy||[...copy+'\n\n'+tags(source,hero)].length>limits.copy)||/[\p{Extended_Pictographic}\p{Cc}]/u.test((line+copy).replace(/\r?\n/g,''))) throw new Error('copy')
    return {line,copy:copy?copy+'\n\n'+tags(source,hero):'',title:spec.cards[index].title,mode:'model'}
  }catch{
    return {...localAlternative(index,source,spec),mode:'local',rejected:true}
  }
}
