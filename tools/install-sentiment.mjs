import fs from 'node:fs'
import {mkdir,rename,rm} from 'node:fs/promises'
import path from 'node:path'
import {pipeline} from 'node:stream/promises'
import {createHash,randomUUID} from 'node:crypto'
import {files,modelDir,modelRoot} from '../server/review-sentiment.js'
import {talkRoot,talkFiles} from '../server/talk-files.js'
import {fileURLToPath} from 'node:url'

const narrator=process.argv[2]==='--reading'
const target=path.resolve(narrator?process.argv[3]||process.env.NOODLE_TTS_DIR||fileURLToPath(new URL('../menu/voice/',import.meta.url)):process.argv[2]||modelDir())
const matches=async(file,size,sha)=>{
 if(!fs.existsSync(file)||fs.statSync(file).size!==size)return false
 const h=createHash('sha256')
 for await(const part of fs.createReadStream(file))h.update(part)
 return h.digest('hex')===sha
}
await mkdir(target,{recursive:true})
for(const [rel,size,sha] of narrator?talkFiles:files){
 const name=path.basename(rel),out=path.join(target,name)
 if(await matches(out,size,sha)){console.log('校验通过',name);continue}
 if(fs.existsSync(out))throw Error('原有文件版本不同，请先另存原件或指定空目录。')
 const tmp=out+'.'+randomUUID()+'.part'
 try{
  const res=await fetch((narrator?talkRoot:modelRoot)+rel,{redirect:'follow',signal:AbortSignal.timeout(300000)})
  if(!res.ok||!res.body)throw Error('模型下载失败，请检查网络。')
  await pipeline(res.body,fs.createWriteStream(tmp,{flags:'wx'}))
  if(!await matches(tmp,size,sha))throw Error('模型校验失败，未安装。')
  await rename(tmp,out)
  console.log('安装完成',name)
 }finally{await rm(tmp,{force:true})}
}
