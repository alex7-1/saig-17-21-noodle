(()=>{
  if(window.top!==window||location.protocol!=='https:'&&!['127.0.0.1','localhost'].includes(location.hostname))return
  const base=new URL('./',location.href)
  const name='my-device-'+base.pathname
  const original=window.fetch.bind(window)
  const get=()=>{try{return sessionStorage.getItem(name)||''}catch{return ''}}
  const api=async(op,body={})=>{
    const r=await original(new URL('personal/'+op,base),{method:'POST',headers:{'Content-Type':'application/json','X-My-Device':get()},body:JSON.stringify(body),redirect:'error',cache:'no-store'})
    if(!r.ok)throw Error('配对未完成，请检查连接码或重新连接。')
    return r.json()
  }
  window.fetch=(url,options={})=>{
    const s=get(),u=new URL(url instanceof Request?url.url:url,location.href)
    if(s&&u.origin===base.origin&&u.pathname.startsWith(base.pathname+'api/')){
      const headers=new Headers(options.headers||(url instanceof Request?url.headers:undefined));headers.set('X-My-Device',s)
      return original(url,{...options,headers,redirect:'error'})
    }
    return original(url,options)
  }
  let code=location.hash.match(/^#connect=([a-f0-9]{18})$/)?.[1]
  if(code)history.replaceState(null,'',location.pathname+location.search)
  async function init(){
    const btn=document.createElement('button')
    btn.type='button';btn.className='my-account'
    const p=document.createElement('dialog')
    p.className='my-connect'
    p.innerHTML='<form method="dialog"><strong>连接自己的 Claude</strong><p>仅本次网页使用你电脑上的 Claude 密钥。连接后，发起问答或写作时，相应内容会交给你的电脑和 Anthropic 处理。请勿输入证件等隐私资料。</p><div><a href="./my-computer.zip" download>下载连接器</a><p>在设好密钥的电脑上解压，双击「连接」。手机使用时填入电脑显示的连接码。请勿使用他人的码。</p><input aria-label="连接码" maxlength="27" autocomplete="off" placeholder="连接码" required></div><p role="status"></p><footer><button type="button">关闭</button><button type="submit">连接</button></footer></form>'
    const f=p.querySelector('form'),input=p.querySelector('input'),note=p.querySelector('[role=status]'),submit=f.querySelector('[type=submit]')
    let active=false
    function render(on){
      active=!!on;btn.textContent=on?'已连接':'连接账号'
      p.querySelector('div').hidden=active;input.required=!active;submit.textContent=on?'断开连接':'连接'
      note.textContent=on?'本页已连接。关闭电脑连接器或点击断开即可结束。':''
      window.dispatchEvent(new CustomEvent('my-model',{detail:active}))
    }
    f.querySelector('[type=button]').onclick=()=>p.close()
    f.onsubmit=async e=>{
      e.preventDefault();submit.disabled=true
      try{
        if(active){await api('stop');sessionStorage.removeItem(name);render(false)}
        else{const a=await api('bind',{code:input.value});sessionStorage.setItem(name,a.secret);render(true);input.value=''}
        p.close()
      }catch(e){note.textContent='请核对连接码，过期后请重新连接。'}finally{submit.disabled=false}
    }
    // 员工登录、切岗都会清走原页的弹窗。打开时再挂回当前页面。
    const open=()=>{
      if(!p.isConnected){
        if(p.open)p.close()
        document.body.append(p)
      }
      if(!p.open)p.showModal()
    }
    btn.onclick=open
    p.addEventListener('close',()=>{input.value=''})
    const target=document.querySelector('[data-pair-slot]')||document.querySelector('header .top, header')
    if(!target)return
    if(target.id==='topline'){
      const place=()=>{const el=target.querySelector('.tools-line');if(el&&!el.contains(btn))el.prepend(btn)}
      new MutationObserver(place).observe(target,{childList:true});place()
    }else target.append(btn)
    render(false)
    if(code){input.value=code;code='';open()}
    const refresh=async()=>{if(get()&&!document.hidden)try{const a=await api('state');if(!a.ready)sessionStorage.removeItem(name);if(active!==a.ready)render(a.ready)}catch{}}
    await refresh();setInterval(refresh,26000)
  }
  if(document.readyState==='loading')window.addEventListener('DOMContentLoaded',init,{once:true});else init()
})()
