import {url,makeKey} from './shared.js'

// Reuse the shop's existing permissions and bookkeeping parser. No write request
// is made here: the owner checks the original ledger form before saving.
export function shopAssistant({request=fetch,staff=/\/staff(?:\.html)?\/?$/.test(location.pathname),openLedger=text=>{
 if(typeof window.noodleLedgerDraft!=='function')throw Error('请重新打开记账页。')
 return window.noodleLedgerDraft(text)
}}={}){
 let turn=makeKey()
 async function call(path,body,signal){
  const response=await request(url(path),{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',signal,
   headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)})
  const data=await response.json()
  if(!response.ok)throw Error(data.error||'暂时没能处理，请稍后重试。')
  return data
 }
 return {
  clear(){turn=makeKey()},
  async ask(question,signal){
   const session=staff?await call('api/session',undefined,signal):null
   const user=session?.user
   if(staff&&!user)return {reply:'请先登录门店，再处理店内事务。',steps:[]}
   const booking=/(?:记一下|记下来|记一笔|记账|入账|买了|买进|购入|进货|卖出|卖了|售出|销售)/.test(question)
   if(booking){
    if(!staff||user.role!=='owner')return {reply:'记账请由店主登录后处理。',steps:[]}
    const data=await call('api/ledger/parse',{text:question},signal)
    if(!data.entries?.length)return {reply:'请说买了或卖了什么、多少，以及金额。',steps:[]}
    const summary=data.entries.map(row=>`${row.kind==='buy'?'进货':'销售'}：${row.item} ${row.qty}${row.unit}`).join('；')
    return {reply:summary+'。请核对金额后入账。',steps:[],action:{title:'核对流水',run:async()=>{
     const current=await call('api/session')
     if(current.user?.id!==user.id||current.user?.role!=='owner')throw Error('登录已变化，请重新提问。')
     await openLedger(question)
    }}}
   }
   if(staff&&!['owner','kitchen','prep'].includes(user.role))return {reply:'可以告诉我想打开哪个栏目，或要填写什么内容。',steps:[]}
   const room=staff?'kitchen':'guest'
   const card=await call('api/buddy/'+room+'/ask',{question,turn},signal)
   let reply=card.text
   if(card.chat){
    const extra=await call('api/buddy/'+room+'/reply',{id:card.id},signal)
    if(extra.assisted&&extra.text)reply=extra.text
   }
   return {reply:reply||'请换个说法再试。',steps:[]}
  }
 }
}
