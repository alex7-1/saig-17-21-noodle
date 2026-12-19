// node ledger/install-voice.mjs [destination directory]
import { fileURLToPath } from 'node:url';
import { dirname, resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, openSync, closeSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { voiceFiles } from '../server/ledger-voice.js';

const argv=process.argv.slice(2);
const archiveIndex=argv.indexOf('--archive');
let localArchive=null;
if(archiveIndex>=0){
  if(!argv[archiveIndex+1])throw new Error('请提供原版压缩包路径');
  localArchive=resolve(argv[archiveIndex+1]);
  argv.splice(archiveIndex,2);
}
const target = resolve(argv[0] || process.env.NOODLE_VOICE_DIR || join(dirname(fileURLToPath(import.meta.url)), 'voice'));
await mkdir(target,{recursive:true});
const repo='https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2025-09-09/resolve/355f4d4884d8afd08aef04b9007a8556d7b463b2/';
async function valid(path,size,sha) {
  try {
    if((await stat(path)).size!==size) return false;
    const hash=createHash('sha256');
    for await(const chunk of createReadStream(path)) hash.update(chunk);
    return hash.digest('hex')===sha;
  } catch { return false; }
}
console.log('本机语音 • 阿里巴巴 SenseVoiceSmall / sherpa-onnx，协议见 ledger/语音说明.md');
const bundle='sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2025-09-09';
const scratch=join(target,'.voice-'+process.pid+'.tar.bz2');
async function download(url,part){
  const res=await fetch(url,{signal:AbortSignal.timeout(600000)});
  if(!res.ok||!res.body)throw new Error('下载失败');
  await pipeline(res.body,createWriteStream(part,{flags:'wx'}));
}
let verified=false;
async function extract(name,part){
  if(!localArchive){
    console.log('切换到官方发布包，约 166 MB');
    await download('https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/'+bundle+'.tar.bz2',scratch);
    localArchive=scratch;
  }
  if(!verified){
    if(!await valid(localArchive,165783878,'7305f7905bfcf77fa0b39388a313f3da35c68d971661a65475b56fb2162c8e63'))throw new Error('原版压缩包校验未通过');
    verified=true;
  }
  const output=openSync(part,'wx');
  try{execFileSync('tar',['-xOf',localArchive,bundle+'/'+name],{windowsHide:true,stdio:['ignore',output,'ignore']});}
  finally{closeSync(output);}
}
try {
  for(const [name,size,sha] of voiceFiles){
    const dest=join(target,name);
    if(await valid(dest,size,sha)){console.log(name,'已核对');continue;}
    const part=dest+'.'+process.pid+'.part';
    try{
      if(!localArchive) {
        console.log('正在下载',name,'约',Math.ceil(size/1000000),'MB');
        try{
          await download(repo+name,part);
          if(!await valid(part,size,sha))throw new Error('文件校验失败');
        }catch{
          await rm(part,{force:true});
          await extract(name,part);
        }
      }else await extract(name,part);
      if(!await valid(part,size,sha))throw new Error('文件内容与指定版本不符，已取消安装');
      if(existsSync(dest))await rename(dest,dest+'.backup-'+Date.now());
      await rename(part,dest);
      console.log(name,'已核对并安装');
    }finally{await rm(part,{force:true});}
  }
}finally{if(localArchive===scratch)await rm(scratch,{force:true});}
console.log('本机语音已备好。重新打开店主账本即可。')
