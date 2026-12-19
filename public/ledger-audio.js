// No third-party browser recognition. Convert one clip to 16 kHz linear PCM in memory.
export async function decodeClip(file) {
  if (!file?.size || file.size>16*1024*1024) throw new Error('请选择 16 MB 以内的录音');
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if (!Offline) throw new Error('请用系统浏览器打开或改用文字记账');
  let decoded;
  try {
    const ctx=new Offline(1,1,16000);
    decoded=await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('无法播放这段录音，请换一种格式');
  }
  if(decoded.duration<0.25||decoded.duration>45)throw new Error('请选择 1 到 45 秒的短录音');
  let clip=decoded;
  if(decoded.numberOfChannels!==1||decoded.sampleRate!==16000) {
    const out=new Offline(1,Math.floor(decoded.duration*16000),16000);
    const source=out.createBufferSource();
    source.buffer=decoded;
    source.connect(out.destination);
    source.start();
    clip=await out.startRendering();
  }
  const samples=clip.getChannelData(0);
  const bytes=new Uint8Array(samples.length*2);
  const view=new DataView(bytes.buffer);
  for(let i=0;i<samples.length;i++)view.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),true);
  let chars='';
  for(let i=0;i<bytes.length;i+=8192)chars+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(chars);
}

export function canRecord() {
  return Boolean(window.isSecureContext&&navigator.mediaDevices?.getUserMedia&&window.MediaRecorder);
}

export async function openRecorder(onFile,onTick,onError) {
  let stream;
  try { stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}}); }
  catch { throw new Error('未能使用话筒，可选择导入录音'); }
  const clear=()=>stream.getTracks().forEach(t=>t.stop());
  try {
    const recorder=new MediaRecorder(stream);
    const parts=[];
    let canceled=false,ended=false,timer;
    const stop=(skip=false)=>{
      if(skip)canceled=true;
      clearInterval(timer);
      if(!ended&&recorder.state==='recording')recorder.stop();
      ended=true;
      clear();
    };
    recorder.ondataavailable=e=>{ if(e.data?.size)parts.push(e.data); };
    recorder.onstop=()=>{
      clearInterval(timer);
      clear();
      if(!canceled)onFile(new Blob(parts,{type:recorder.mimeType}));
    };
    recorder.onerror=()=>{ stop(true);onError(new Error('录音中断，请重试')); };
    recorder.start();
    const start=performance.now();
    timer=setInterval(()=>{
      const seconds=Math.floor((performance.now()-start)/1000);
      onTick(seconds);
      if(seconds>=43)stop();
    },500);
    return {stop};
  } catch {
    clear();
    throw new Error('录音未能开始，可选择导入录音');
  }
}
