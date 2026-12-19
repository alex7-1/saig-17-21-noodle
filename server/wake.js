import {existsSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
// Pinned, unmodified files. Only this worker may compile the statically shipped WASM.
export const assets=[
 ['core.js',132,'1d15f28cc04e7862dee28fda549c28e7e52456970afd9d10035c4696c78b246f'],
 ['wasm-CP0rq9dg.js',101923,'122c98b161abd39a6ff11dc6c5bfcb0ecbcd334ddb66e4e96065fb944bf05596'],
 ['prebuilt/kws.wasm',12481468,'b75814d1f900cc99efc7de51ae561ffb2517456307488ec4387689c953b9b983'],
 ['encoder.onnx',4777666,'dd784973fc9d2fabb3b800d6dcd20fc3b0ca84f8e2415afe54b032878e447f4d'],
 ['decoder.onnx',181069,'ed83454004d5bd16d831eaf00adcd181ed7734886aab6ef440f3ffa5aa3cfe3b'],
 ['joiner.onnx',65242,'f79760052b87239e325f0567c752ad3130b30d92effb847d4307743c20c59a24'],
 ['tokens.txt',1627,'72316508d9119696145abc6f1f8cdc46287535c34e5ce7e595f845cb1499cf2e'],
 ['LICENSE.txt',11357,'c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4']
]
export const wakeFolder=()=>[process.env.NOODLE_WAKE_DIR,join(root,'wake'),resolve(root,'../../work/voice18/runtime')].find(p=>p&&assets.every(([file,n])=>statSync(join(p,file),{throwIfNoEntry:false})?.size===n))
export function installWake(ctx){
 const dir=wakeFolder()
 ctx.app.get('/buddy-worker.js',(req,res)=>{
  res.set('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'")
  res.sendFile(join(root,'public/buddy-worker.js'))
 })
 if(!dir)return false
 for(const [name] of [...assets,['NOTICE.txt']]){
  const path=join(dir,name)
  if(!existsSync(path))continue
  ctx.app.get('/wake/v1/'+name,(req,res)=>{
   const gzip=existsSync(path+'.gz')&&req.acceptsEncodings('gzip','identity')==='gzip'
   res.set('Cache-Control','public, max-age=604800, immutable').vary('Accept-Encoding')
   res.type(name.endsWith('.js')?'application/javascript':name.endsWith('.wasm')?'application/wasm':name.endsWith('.txt')?'text/plain':'application/octet-stream')
   if(gzip)res.set('Content-Encoding','gzip')
   res.sendFile(gzip?path+'.gz':path)
  })
 }
 return true
}
