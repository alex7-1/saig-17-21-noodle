// 明暗切换（顾客点单页和门店后台共用）。在 <head> 里同步加载，页面画出来之前就定好明暗，不闪白。
// 约定与其他产品一致：<html data-theme="light|dark">、color-scheme；记忆用 localStorage 的 saig-theme（light/dark），没有就跟随系统。
// 切回和系统相同的模式时清掉记忆，之后继续跟随系统。
(()=>{
 const KEY='saig-theme',root=document.documentElement
 const media=window.matchMedia?matchMedia('(prefers-color-scheme: dark)'):{matches:false}
 const DARK_BAR='#121612'
 const read=()=>{try{const v=localStorage.getItem(KEY);return v==='light'||v==='dark'?v:null}catch{return null}}
 const write=v=>{try{v?localStorage.setItem(KEY,v):localStorage.removeItem(KEY)}catch{}}
 const current=()=>read()||(media.matches?'dark':'light')
 const sun='<svg class="ic" width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>'
 const moon='<svg class="ic" width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.98 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.77 9.79z"/></svg>'
 function paint(button,theme){
  const next=theme==='dark'?'light':'dark'
  const html=(next==='dark'?moon:sun)+'<span>'+(next==='dark'?'暗色':'亮色')+'</span>'
  if(button.dataset.shown!==next){button.innerHTML=html;button.dataset.shown=next}
  button.setAttribute('aria-label',next==='dark'?'换成暗色':'换成亮色')
  button.title=next==='dark'?'换成暗色（夜里看不刺眼）':'换成亮色'
 }
 function apply(){
  const theme=current()
  root.dataset.theme=theme
  root.style.colorScheme=theme
  const meta=document.querySelector('meta[name="theme-color"]')
  if(meta){if(!meta.dataset.light)meta.dataset.light=meta.content;meta.content=theme==='dark'?DARK_BAR:meta.dataset.light}
  document.querySelectorAll('[data-theme-toggle]').forEach(b=>paint(b,theme))
 }
 function toggle(){
  const next=current()==='dark'?'light':'dark'
  write(next===(media.matches?'dark':'light')?null:next)
  apply()
 }
 function make(cls){
  const b=document.createElement('button')
  b.type='button';b.className=cls;b.dataset.themeToggle=''
  paint(b,current());return b
 }
 // 把切换按钮放进页头。后台页头由 staff.js 每次换页重画，所以盯着页面变化补回去。
 function place(){
  const guest=document.querySelector('.shop-head .shop-actions')
  if(guest&&!guest.querySelector('[data-theme-toggle]'))guest.prepend(make('theme-toggle'))
  const tools=document.querySelector('#topline .tools-line')
  if(tools&&!tools.querySelector('[data-theme-toggle]')){
   const b=make('btn ghost sm theme-toggle'),profile=tools.querySelector('[data-profile]')
   profile?tools.insertBefore(b,profile):tools.append(b)
  }
  const card=document.querySelector('#login .login-card > .between')
  if(card&&!card.querySelector('[data-theme-toggle]'))card.append(make('btn ghost sm theme-toggle'))
 }
 apply()
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-theme-toggle]');if(b){e.preventDefault();toggle()}})
 const follow=()=>{if(!read())apply()}
 media.addEventListener?media.addEventListener('change',follow):media.addListener&&media.addListener(follow)
 window.addEventListener('storage',e=>{if(e.key===KEY)apply()})
 let queued=false
 const watch=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;place()})}
 const start=()=>{apply();place();new MutationObserver(watch).observe(document.body,{childList:true,subtree:true})}
 document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start,{once:true}):start()
 window.saigTheme={get:current,toggle}
})()
