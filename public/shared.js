const base=new URL('./',import.meta.url)
export const url=p=>new URL(String(p).replace(/^\/+/,''),base).href
export const thumb=(src,large=false)=>url('/api/thumb?pic='+encodeURIComponent(src)+(large?'&w=large':''))
export function esc(s){return String(s??'').replace(/[&<>"']/g,q=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[q]))}
export const money=n=>'¥'+(Number(n)/100).toFixed(2)
export const cost=n=>money(n).replace(/\.00$/,'')
export const time=(t,full=false)=>t?new Date(t+28800000).toISOString().slice(full?5:11,19).replace('T',' '):'—'
export const icon=(name,size=20)=>'<svg width="'+Number(size)+'" height="'+Number(size)+'" aria-hidden="true" class="ic" viewBox="0 0 24 24"><use href="'+url('icons.svg')+'#'+esc(name)+'"/></svg>'
export const makeKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(18)),b=>b.toString(16).padStart(2,'0')).join('')
export async function api(path,body,method){
 const opts={method:method||(body===undefined?'GET':'POST'),credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}}
 if(body!==undefined){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(body)}
 let r
 try{r=await fetch(url(path),opts)}catch{throw new Error('网络未连上，请重试')}
 const result=await r.json().catch(()=>({}))
 if(!r.ok){if(r.status===401&&path!=='/api/login')window.dispatchEvent(new CustomEvent('session-ended'));throw Object.assign(new Error(result.error||'操作未完成，请稍后再试'),{status:r.status})}
 return result
}
export function toast(msg,duration=2600){
 let el=document.getElementById('toast')
 if(!el){el=document.createElement('aside');el.id='toast';el.setAttribute('role','status');document.body.append(el)}
 el.textContent=String(msg);el.className='visible'
 const dialog=[...document.querySelectorAll('dialog[open]')].at(-1)
 if(dialog)dialog.append(el);else document.body.append(el)
 clearTimeout(el.t);el.t=setTimeout(()=>el.classList.remove('visible'),typeof duration==='number'?duration:2600)
}
export function modal(title,html){
 const el=document.createElement('dialog')
 el.className='modal';el.setAttribute('aria-label',title)
 el.innerHTML='<header class="between"><h2>'+esc(title)+'</h2><button class="icon-btn modal-close" type="button" aria-label="关闭">'+icon('x')+'</button></header><div class="modal-body">'+html+'</div>'
 document.body.append(el)
 const close=()=>{if(el.open)el.close();el.remove()}
 el.querySelector('.modal-close').onclick=close
 el.addEventListener('click',e=>{if(e.target===el&&e.clientX&&e.clientY){const r=el.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}})
 el.addEventListener('close',()=>el.remove(),{once:true})
 el.showModal()
 return {el,close}
}
export const confirmBox=(msg,yes='确定')=>new Promise(done=>{
 const d=modal('请确认','<p class="question">'+esc(msg)+'</p><div class="row end"><button class="btn ghost" data-no>取消</button><button class="btn" data-yes>'+esc(yes)+'</button></div>')
 d.el.querySelector('[data-yes]').onclick=()=>{done(true);d.close()}
 d.el.querySelector('[data-no]').onclick=d.close
 d.el.addEventListener('close',()=>done(false))
})
export function busy(btn,fn){
 if(btn?.disabled)return
 if(btn)btn.disabled=true
 return Promise.resolve().then(fn).catch(e=>toast(e.message)).finally(()=>{if(btn)btn.disabled=false})
}
export const label=(name,s)=>'<label class="field"><span>'+esc(name)+'</span>'+s+'</label>'
export const field=(key,value='',extra='')=>'<input name="'+esc(key)+'" value="'+esc(value)+'" '+extra+'>'
export const chars=n=>new Intl.NumberFormat('zh-CN').format(n)
export const aiTag='<span class="ai-tag">AI 生成</span>'
export function picture(img,alt,ai,cls='',large=false){
 return '<div class="pic '+cls+'"><img src="'+esc(thumb(img,large))+'" alt="'+esc(alt)+'" decoding="async">'+(ai?aiTag:'')+'</div>'
}
export function events(staff=false){
 const ev=new EventSource(url(staff?'api/events/staff':'api/events'))
 ev.onopen=()=>{window.dispatchEvent(new CustomEvent('connected'))}
 ev.onmessage=e=>{if(/^[a-z]{1,16}$/.test(e.data))window.dispatchEvent(new CustomEvent('change:'+e.data))}
 ev.onerror=()=>{window.dispatchEvent(new CustomEvent('reconnecting'))}
 return ev
}
