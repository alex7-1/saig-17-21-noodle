import {url,icon} from './shared.js'

// Keep the existing personal wardrobe and face. Only the extra floating shortcut
// moves into the ordering / kitchen bar. Other screens still use the site dock.
export const face='<span class="bb-face" aria-hidden="true"><svg viewBox="0 0 48 48" width="100%" height="100%"><circle cx="24" cy="24" r="23" fill="#dcf4ee"/><path d="M22 8c0-4-5-6-8-4 3 4 5 5 8 4m1 1c1-5 5-7 9-5-2 4-5 5-9 5" fill="#42a469"/><path d="M11 31C2 34 3 26 9 23 10 5 34 2 39 22c8 2 7 11 0 9-3 15-24 15-28 0" fill="#29bdbc"/><path d="M11 25q12-8 26 0c3 17-28 17-26 0" fill="#fffdf3"/><g fill="#183d4b"><circle cx="16" cy="21" r="2"/><circle cx="32" cy="21" r="2"/><path d="M18 26q6 3 12 0-5 11-12 0"/></g><path d="M14 33q11 6 20 0l-2 8q-8 4-16 0" fill="#3576bf"/><circle cx="27" cy="38" r="3" fill="#26465d" stroke="#fff"/></svg></span>'

export function bindCompanion(trigger,button,off){
 let host,avatar,launch,box,previous,paintWatch,wardrobeWatch
 const port=trigger.querySelector('.bb-face')
 const close=()=>{
  paintWatch?.disconnect();wardrobeWatch?.disconnect()
  if(launch)launch.style.display=previous
  button.onclick=null;button.hidden=true
 }
 function attach(){
  const next=document.querySelector('[data-tuntun-dock="noodle"]')
  if(!next||next===host)return
  const root=next.shadowRoot
  const first=root?.querySelector('#launch')
  const pic=first?.querySelector('.avatar')
  if(!first)return
  host=next;launch=first;avatar=pic;box=root
  // Older WeChat webviews can draw the inline face even without constructable sheets.
  if(pic&&port.attachShadow&&root.adoptedStyleSheets&&window.CSSStyleSheet?.prototype?.replaceSync){
   try{
    const size=new CSSStyleSheet()
    size.replaceSync(':host{display:block;width:var(--bb-d,34px);height:var(--bb-d,34px);flex:none;pointer-events:none;position:relative} .avatar{display:block;width:100%;height:100%;line-height:1}')
    const image=port.shadowRoot||port.attachShadow({mode:'open'})
    const paint=()=>{
     if(!avatar.childElementCount){image.innerHTML='<slot></slot>';return}
     image.adoptedStyleSheets=[...box.adoptedStyleSheets,size]
     port.style.setProperty('--portrait',host.style.getPropertyValue('--portrait'))
     image.replaceChildren(avatar.cloneNode(true))
    }
    paint()
    paintWatch=new MutationObserver(paint)
    paintWatch.observe(avatar,{childList:true,subtree:true})
    paintWatch.observe(host,{attributes:true,attributeFilter:['style']})
   }catch{if(port.shadowRoot)port.shadowRoot.innerHTML='<slot></slot>'}
  }
  previous=launch.style.display
  launch.style.display='none'
  wardrobeWatch=new MutationObserver(()=>{
   if(box.querySelector('dialog[open]'))off()
  })
  wardrobeWatch.observe(box,{attributes:true,attributeFilter:['open'],subtree:true})
  button.hidden=false
  button.onclick=()=>{off();launch.click()}
 }
 const watch=new MutationObserver(()=>{if(host&&!host.isConnected){close();host=null;if(port.shadowRoot)port.shadowRoot.innerHTML='<slot></slot>'}attach()})
 watch.observe(document.body,{childList:true})
 attach()
 return ()=>{watch.disconnect();close()}
}

// This is a link to the original private desk, never a business-login shortcut
// to the feedback records. The independent service checks the owner's session.
export function reportEntry(bar,role,page){
 document.body.classList.remove('bb-has-report')
 if(role!=='owner'||!bar||!document.querySelector('script[data-product-check="meal"]'))return
 const item=document.createElement('a')
 item.className='bb-report'
 item.rel='noreferrer noopener';item.referrerPolicy='no-referrer'
 const n=({prep:18,ledger:18,reviews:19,studio:20,members:21})[page]||17
 const login=url('_owner/login'),desk=url('_owner/?n='+n)
 item.innerHTML=icon('messages-square',16)+'<span>问题反馈</span>'
 const update=()=>{
  const ready=!!document.querySelector('private-report')
  item.href=ready?desk:login
  item.title=ready?'打开本人反馈':'登录本人反馈'
 }
 update()
 item.addEventListener('click',()=>{update();window.dispatchEvent(new Event('bb-private-open'))})
 bar.querySelector('.status-line')?.after(item)
 if(!item.isConnected)return
 document.body.classList.add('bb-has-report')
 const watch=new MutationObserver(()=>{
  if(!item.isConnected){watch.disconnect();return}
  if(!document.hidden)update()
 })
 watch.observe(document.body,{childList:true})
 watch.observe(bar.parentNode,{childList:true})
}
