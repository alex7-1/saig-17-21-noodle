// 此函数由店主点击后在当前标签页的隔离环境中运行。没有后台脚本、网络请求、持久存储或账号读取。
function visibleReviews(){
 if(!/(^|\.)meituan\.com$/i.test(location.hostname)||location.protocol!=='https:')return {error:'请先打开美团外卖陶仙居的评价页。'}
 const page=document.body.innerText||''
 if(/验证中心|身份核实|滑块验证|拖动下方滑块|完成拼图|请先登录|登录后查看/.test(page.slice(0,600)))return {error:'请本人先在美团页面完成核实。'}
 const heading=[document.title,...[...document.querySelectorAll('h1,h2,[class*="shop-name"],[class*="shopName"],[class*="poi-name"],[class*="poiName"]')].map(e=>e.innerText)].join('\n')
 if(!/陶仙居/.test(heading)&&!/(?:^|\n)\s*陶仙居(?:[（(·\s]|鱼籽炸酱面|$)/.test(page.slice(0,450)))return {error:'没有认出陶仙居店名，请先核对门店。'}
 if(!/评价|评论|点评/.test(page))return {error:'请进入店铺的评价页。'}
 const screen=node=>{
  const box=node.getBoundingClientRect(),s=getComputedStyle(node)
  return box.width>0&&box.height>0&&box.bottom>0&&box.right>0&&box.top<innerHeight&&box.left<innerWidth&&s.visibility!=='hidden'&&s.display!=='none'&&s.opacity!=='0'
 }
 const drop=/昵称|电话|手机|订单号|订单编号|微信|收货|地址|配送位置|门牌|小区|住址|邮箱|先生|女士|小姐|[a-z0-9._%+-]+@|https?:|@|[0-9０-９]{4}|[一二三四五六七八九零〇幺]{5}|[^\s]\*{2,}/i
 const clear=s=>String(s||'').normalize('NFKC').split(/商[家户]回复|店[家主]回复|商家回应|商家答复|追加评价|展开全文|继续阅读/)[0].replace(/^评价内容[:：]?\s*/,'').replace(/\s+/g,' ').trim()
 const list=[],seen=new Set()
 let masked=0
 function take(t,rating){
  const s=clear(t)
  if(s.length<2||s.length>800||!/\p{Script=Han}/u.test(s)||seen.has(s))return
  if(drop.test(s)){masked++;return}
  seen.add(s);list.push({text:s,rating:rating||null})
 }
 const selected=window.getSelection()
 if(selected&&!selected.isCollapsed){
  const rect=selected.getRangeAt(0).getBoundingClientRect()
  if(rect.bottom>0&&rect.top<innerHeight&&rect.right>0&&rect.left<innerWidth)take(selected.toString())
 }else{
  const selector=['comment-content','commentContent','comment-text','commentText','review-content','reviewContent','review-text','reviewText','evaluate-content','evaluateContent','evaluate-text','rating-content','ratingContent','rate-content','rate-text','user-comment','comment-desc','review-body','comment-body'].map(c=>'[class*="'+c+'"]').join(',')
  const bodySelector='[class*="comment-item"],[class*="commentItem"],[class*="review-item"],[class*="reviewItem"],[class*="rating-item"],[class*="evaluate-item"],li,article'
  const items=new Set(document.querySelectorAll(selector))
  for(const card of document.querySelectorAll(bodySelector)){
   if(!card.matches('article,li')&&!card.querySelector(selector)){
    const c=card.querySelector('[class~="content"],[class~="text"],[class~="desc"]')
    if(c)items.add(c)
   }
  }
  for(const node of items){
   if(!screen(node)||node.querySelector(selector)||node.closest('[class*="merchant"],[class*="reply"],[class*="seller"],[class*="response"]'))continue
   const card=node.closest(bodySelector)
   const stars=card?.querySelector('[aria-label*="星"],[title*="星"],[class*="star"],[class*="score"]')
   const m=stars&&screen(stars)?(stars.getAttribute('aria-label')||stars.title||stars.innerText||'').trim().match(/^([1-5])(?:\.0)?\s*[星分]$/):null
   if(node.querySelector('img,[class*="avatar"],[class*="username"],[class*="user-name"],[class*="nickname"],[class*="reply"]'))continue
   take(node.innerText,m?Number(m[1]):null)
  }
 }
 if(!list.length)return {error:masked?'有疑似个人信息，请仅选无个人资料的正文。':'本屏没有识别到正文，请选中一条顾客评价再试。'}
 return {list,masked}
}
if(typeof chrome!=='undefined'&&chrome.scripting){
 const $=s=>document.querySelector(s)
 $('#read').onclick=async()=>{
  $('#read').disabled=true;$('#reviews').value='';$('#copy').hidden=$('#reviews').hidden=true
  try{
   const [tab]=await chrome.tabs.query({active:true,currentWindow:true})
   if(!tab?.url||!/^https:\/\/([a-z0-9-]+\.)*meituan\.com\//i.test(tab.url))throw Error()
   const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:visibleReviews})
   const data=result.result
   if(data.error){$('#info').textContent=data.error;return}
   $('#reviews').value=data.list.map(x=>(x.rating?x.rating+'星 ':'')+x.text).join('\n')
   $('#copy').hidden=$('#reviews').hidden=false
   $('#info').textContent='读到 '+data.list.length+' 条，略过 '+data.masked+' 条。只保留无个人信息的正文。'
  }catch{$('#info').textContent='请在美团网页的陶仙居评价页操作。'}
  finally{$('#read').disabled=false}
 }
 $('#copy').onclick=async()=>{
  const text=$('#reviews').value.trim()
  if(!text)return
  try{await navigator.clipboard.writeText('美团外卖 · 陶仙居 · 页面选取\n'+text);$('#info').textContent='已复制，请回店主后台核对。'}
  catch{$('#reviews').select();$('#info').textContent='请手动复制选中文字。'}
 }
}
