// 本页只处理用户主动提供的可见文字，无后台抓取或平台凭证。
const privatePart=/[@＠<>\/\\#=_{|}]|微信|支付宝|银行卡|小区|街道号|门牌|手机|订单号|昵称|先生|女士|小姐|我的名字|我叫|邮箱|联系我|电话|收货|地址|住址|栋|单元|[0-9０-９]{4}|[0-9０-９](?:[ .\-，]*[0-9０-９]){5}|[一二三四五六七八九零〇幺]{5}|https?:|[a-z]{5}|\*{2,}/i
const seller=/商[家户]回[复覆应]|卖家回复|店[主家]回复|商家解释|商家回应|商家答复|客服回复/
const boiler=/^(?:全部|最新|推荐|综合|美团外卖|销量|配送|好评|中评|差评|评价|用户评价|商家|商品|口味|包装|匿名用户|匿名评价|其他|展开|展开全部|收起|有图|有视频|已消费|按时间|暂无评价|菜品|下单|进店|购买过|再来一单|赞|分享|收藏|点餐|回到顶部|查看全部|店铺评价|商家评价)(?:评价|推荐|回复|[（）().%分星条\d\s+])*$/u
const boundary=/^(?:\d{2,4}[-./年])?\d{1,2}[-./月]\d{1,2}|^(?:今天|昨天|前天|刚刚|\d+[天分周月时个]+前)(?:\s|$)|^.*\*{2,}|^匿名(?:顾客|用户)|^[1-5]星\s*$/
export const webMark='美团外卖 · 陶仙居 · 页面选取'
export function safeRows(input){
 const rows=[],seen=new Set()
 let removed=0,duplicates=0
 for(let value of String(input).split(/\r?\n/)){
  value=value.normalize('NFKC').trim().split(seller)[0].replace(/^评价内容[:：\t ]*/,'').replace(/(?:展开全文|收起|展开更多)$/,'').trim()
  if(!value||value===webMark||boiler.test(value)||boundary.test(value))continue
  if(privatePart.test(value)){removed++;continue}
  const m=value.match(/^([1-5])(?:星\s*[:：,，\t ]*|[\t,，])\s*(.+)$/)
  const text=(m?m[2]:value).trim(),rating=m?+m[1]:null
  if(!text||text.length>800||!/[\p{L}]/u.test(text)){removed++;continue}
  const key=text.replace(/\s+/g,'')+'-'+rating
  if(seen.has(key)){duplicates++;continue}
  seen.add(key);rows.push({text,rating})
 }
 return {rows,removed,duplicates}
}
export const asText=rows=>rows.map(r=>(r.rating?r.rating+'星 ':'')+r.text).join('\n')
export function fromScreen(readings){
 const list=[]
 let current='',prev,reply=false,unclear=0
 const flush=()=>{if(current)list.push(current);current='';prev=null}
 for(const rec of readings){
  const s=rec.text.normalize('NFKC').trim()
  if(!s||!/\p{Script=Han}/u.test(s))continue
  const gap=prev?rec.y-prev.y-prev.h:0
  if(boundary.test(s)||boiler.test(s)||/^(陶仙居|评分|写评价|本店|商家评分|全部评价|消费后评价|筛选|平台提示|点击展开|查看更多|匿名|配送服务|配送时间|商家服务)/.test(s)){flush();reply=false;continue}
  if(seller.test(s)){
   const body=s.split(seller)[0]
   if(body.length>=3&&!privatePart.test(body))current+=body
   flush();reply=true;prev=rec;continue
  }
  if(reply){if(!prev||gap<Math.max(rec.h,prev.h)*1.6){prev=rec;continue}reply=false}
  if(rec.confidence<.86)unclear++
  if(privatePart.test(s)||/^[\p{Script=Han}a-z\d]{1,4}[.:：]$/iu.test(s)){flush();continue}
  if(prev&&(gap>Math.max(rec.h,prev.h)*.92||Math.abs(rec.x-prev.x)>Math.max(rec.h,prev.h)*2||/^[1-5]星/.test(s)))flush()
  if(!prev&&s.length<3&&!/香|慢|好|烂|差|鲜|咸|辣|难吃|漏|少/.test(s))continue
  current+=s;prev=rec
 }
 flush()
 return {...safeRows(list.join('\n')),unclear}
}
