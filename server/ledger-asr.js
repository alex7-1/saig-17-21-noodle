import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { voiceFiles } from './ledger-voice.js';

// This file is only run as a private child of the authenticated server.
if (!process.send) process.exit(1);
let model;
async function load() {
  for (const [file,, sha] of voiceFiles) {
    const hash=createHash('sha256');
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    if (hash.digest('hex')!==sha) throw new Error('model integrity');
  }
  const sherpa = createRequire(import.meta.url)('sherpa-onnx-node');
  return new sherpa.OfflineRecognizer({
    modelConfig:{
      senseVoice:{model:'./model.int8.onnx',language:'zh',useInverseTextNormalization:1},
      tokens:'./tokens.txt',numThreads:3,provider:'cpu',debug:false
    }
  });
}
process.on('message', async pcm => {
  try {
    model ??= await load();
    const stream=model.createStream();
    const samples=new Float32Array(pcm.length/2);
    for(let i=0;i<samples.length;i++) samples[i]=pcm.readInt16LE(i*2)/32768;
    stream.acceptWaveform({samples,sampleRate:16000});
    model.decode(stream);
    const text=model.getResult(stream).text;
    samples.fill(0);
    process.send({text});
  } catch {
    process.send({failed:true});
  } finally {
    pcm.fill(0);
  }
});
process.on('disconnect',()=>process.exit(0));
