import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)('playwright')
const code=readFileSync(fileURLToPath(new URL('../server/capture/popup.js',import.meta.url)),'utf8').split("if(typeof chrome")[0]
// 只用隔离浏览器和虚构内容。注入的测试地址对象用于测试来源分支，所有网络请求都被禁止。
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:700,height:600}})
 const external=[]
 await page.route('**/*',r=>{external.push(true);return r.abort()})
 const read=async(host='example.meituan.com')=>page.evaluate(({host,code})=>new Function('location',code+'\n return visibleReviews()')({protocol:'https:',hostname:host}),{host,code})
 const card=(text,extra='')=>'<article class="comment-item" '+extra+'><div class="user-name">测试昵称</div><span class="star" title="2星">2星</span><div class="comment-content">'+text+'</div><p class="reply">商家回复：这句不应被读到</p></article>'
 await page.setContent('<title>陶仙居</title><h1>陶仙居</h1><h3>用户评价</h3>'+card('鱼籽炸酱面包装漏汁')+card('鱼籽炸酱面包装漏汁')+card('这是一条含手机号的句子')+card('这是一条隐藏的评价','hidden')+card('这里是屏幕外内容','style="margin-top:1100px"'))
 const data=await read()
 assert.deepEqual(data.list,[{rating:2,text:'鱼籽炸酱面包装漏汁'}])
 assert.equal(data.masked,1)
 assert.match((await read('meituan.com.invalid')).error,/美团外卖/)
 await page.evaluate(()=>window.getSelection().selectAllChildren(document.querySelector('.comment-content')))
 assert.deepEqual((await read()).list,[{rating:null,text:'鱼籽炸酱面包装漏汁'}])
 await page.setContent('<title>其他企业</title><h1>另外一家面馆</h1><h3>用户评价</h3>'+card('顾客评价内容'))
 assert.match((await read()).error,/核对门店/)
 await page.setContent('<title>陶仙居</title><h1>身份核实</h1><p>验证中心</p>')
 assert.match((await read()).error,/本人/)
 assert.deepEqual(external,[])
 console.log('取评工具 · 正文和星级、回复隔离、去重、资料拦截、隐藏与屏幕外、手动选择、来源、错店及身份核实均通过。外部请求 0。')
}finally{await browser.close()}
