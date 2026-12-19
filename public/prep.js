import {api,esc,toast} from './shared.js'
import {attachBuddy} from './buddy.js'

export async function mount(el,{signal,user}){
 el.innerHTML='<div class="stack"><div class="row"></div><section class="panel stack"><div class="between"><h2>原料库存</h2><button class="btn alt sm">刷新</button></div><div class="table-list"></div></section></div>'
 const top=el.querySelector('.row'),list=el.querySelector('.table-list')
 let seq=0
 async function refresh(){
  const n=++seq
  try{
   const {stock}=await api('/api/buddy/stock')
   if(signal.aborted||n!==seq)return
   list.innerHTML=stock.map(x=>'<div class="entry-row between"><b>'+esc(x.name)+'</b><span class="pill '+(x.balance<=x.warning?'amber':'')+'">'+x.balance+' '+esc(x.unit)+'</span></div>').join('')
  }catch(e){if(!signal.aborted)toast(e.message)}
 }
 el.querySelector('button').onclick=refresh
 attachBuddy({host:top,after:top,chef:true,prep:true,owner:user.role==='owner',signal,onStock:refresh})
 window.addEventListener('change:supply',refresh,{signal})
 window.addEventListener('connected',refresh,{signal})
 await refresh()
}
