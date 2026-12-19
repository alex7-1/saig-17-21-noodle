import test from 'node:test'
import assert from 'node:assert/strict'

// 后厨新单声音：手机上“手指按下”不算用户操作，必须在抬起、点击或按键时开声音，而且每次都要再试。
test('后厨新单声音｜按下不算，抬起和点击都会再试，系统暂停后点一下能恢复',async t=>{
 let allowed=false
 const made=[]
 class Player{
  constructor(){this.state='suspended';this.currentTime=0;this.destination={};this.resumes=0;made.push(this)}
  set(state){this.state=state;this.onstatechange?.()}
  resume(){this.resumes++;if(allowed&&this.state!=='running')this.set('running');return Promise.resolve()}
  createBuffer(){return {}}
  createBufferSource(){return {connect(){},start(){}}}
  createOscillator(){this.rings=(this.rings||0)+1;return {frequency:{},connect(){},start(){},stop(){}}}
  createGain(){return {gain:{value:1,setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}
 }
 const button={title:'',innerHTML:'',classList:{on:false,toggle(name,on){if(name==='needs-tap')this.on=on}}}
 const listeners={}
 const doc={hidden:false,addEventListener(type,fn,opts){(listeners[type]??=[]).push({fn,opts})},querySelector:s=>s==='#call-settings'?button:null}
 for(const [key,value] of Object.entries({window:{AudioContext:Player},document:doc})){
  const prev=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{value,configurable:true})
  t.after(()=>{if(prev)Object.defineProperty(globalThis,key,prev);else delete globalThis[key]})
 }
 const {listenForTap,attachSound,ring}=await import('../public/announcer.js')
 const fire=type=>{for(const l of listeners[type]||[])l.fn({type})}
 const label=()=>button.innerHTML.replace(/<svg[\s\S]*?<\/svg>/,'')

 listenForTap(doc)
 assert.equal(listeners.pointerdown,undefined,'手机按下那一刻浏览器不放行，不能只靠它')
 for(const type of ['pointerup','touchend','click','keydown']){
  assert.equal(listeners[type]?.length,1,type+' 要能开声音')
  assert.notEqual(listeners[type][0].opts?.once,true,type+' 不能只试一次')
 }
 attachSound({querySelector:s=>s==='#call-settings'?button:null})
 assert.equal(label(),'开启声音');assert.equal(button.classList.on,true)

 fire('pointerup')
 assert.equal(made.length,1);assert.equal(made[0].state,'suspended')
 assert.equal(ring(),false,'声音没开时不能当成已响')
 fire('click')
 assert.equal(made[0].resumes,2,'第二次点要再试')
 allowed=true
 fire('touchend')
 await Promise.resolve()
 assert.equal(made.length,1,'只用一个声音通道')
 assert.equal(made[0].state,'running')
 assert.equal(label(),'新单播报');assert.equal(button.classList.on,false)
 assert.equal(ring(),true);assert.equal(made[0].rings,3)

 // 锁屏、来电等系统暂停后，按钮提示再点一下，点了就恢复
 allowed=false
 made[0].set('suspended')
 assert.equal(label(),'开启声音');assert.equal(ring(),false)
 allowed=true
 fire('pointerup')
 await Promise.resolve()
 assert.equal(made[0].state,'running');assert.equal(label(),'新单播报')

 // 切回页面时也会试着恢复
 made[0].set('suspended')
 fire('visibilitychange')
 await Promise.resolve()
 assert.equal(made[0].state,'running')
})
