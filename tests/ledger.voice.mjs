import { readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { harness, listen } from './ledger.harness.mjs';
import { deepEqual } from 'node:assert/strict';
if(!process.argv[2])throw new Error('node tests/ledger.voice.mjs <synthetic-wav-dir> [cases-json] [result-file]');
const data=readFileSync(process.argv[3]||new URL('./ledger.voice-cases.json',import.meta.url));
const cases=JSON.parse(data);
const h=harness(),{call,close}=await listen(h);
const results=[];
try {
  for (let i=0;i<cases.length;i++) {
    const [sentence,...expected]=cases[i];
    const wav=readFileSync(join(process.argv[2],String(i+1).padStart(2,'0')+'.wav'));
    if(wav.toString('ascii',0,4)!=='RIFF'||wav.readUInt32LE(24)!==16000||wav.readUInt16LE(22)!==1||wav.readUInt16LE(34)!==16) throw new Error('Expected mono WAV 16 kHz PCM16');
    const pos=wav.indexOf('data');
    const pcm=wav.subarray(pos+8,pos+8+wav.readUInt32LE(pos+4));
    const t=Date.now();
    const {text,entries}=await call('/parse',{audio:pcm.toString('base64')});
    const elapsed=Date.now()-t, a=entries[0];
    const actual=[a.kind,a.item,a.qty,a.unit,a.cents];
    const correct=JSON.stringify(expected)===JSON.stringify(actual)&&entries.length===1;
    let saved=false;
    if(a.qty>0&&a.cents>0&&a.item&&a.unit){
      const {stock}=await call();
      const material=stock.find(v=>v.name===a.item);
      const skipStock=material?.unit==='个'&&a.unit!=='个';
      const {ids}=await call('/entries',{entries:[{...a,skipStock}],key:'voice-fixture-'+i,allowDuplicate:true});
      const row=(await call()).rows.find(r=>r.id===ids[0]);
      deepEqual([row.kind,row.item,row.qty,row.unit,row.cents],actual);
      saved=Boolean(row.source==='voice');
    }
    const row={number:i+1,sentence,expected,heard:text,actual,elapsed,correct,saved};
    console.log(JSON.stringify(row));results.push(row);
  }
  const count=results.filter(r=>r.correct&&r.saved).length;
  const report={sha256:createHash('sha256').update(data).digest('hex'),provider:'SenseVoiceSmall 2025-09-09 via sherpa-onnx',scope:'合成语音，五项完全一致并核对入账，不含现场真人口音。',count,n:results.length,results};
  console.log('Correct '+count+'/'+results.length);
  if(process.argv[4])writeFileSync(process.argv[4],JSON.stringify(report,null,2)+'\n','utf8');
  if(count*10<results.length*9)process.exitCode=1;
} finally {close();}
