// 门店合成器给出 44.1kHz 浮点样本，这里统一转成手机播放用的 22.05kHz 16 位声音。
// lift 为 1 时与原来逐字节相同；大于 1 时按同一比例加快取样，音高和音色一起抬高（豚豚童声）。
// 调用方合成时先按 lift 放慢，所以说话时长基本不变。
export const tones={plain:{speed:.86,lift:1},child:{speed:.92/1.25,lift:1.25}}
export function shapePcm(samples,lift=1){
 let peak=0
 for(let i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]))
 if(peak<.001)throw Error('silence')
 const volume=Math.min(5,.92/peak)*32767,at=k=>samples[k]||0
 const step=2*lift,count=Math.ceil(samples.length/step),pcm=Buffer.alloc((count+5000)*2)
 if(lift===1){
  for(let i=0;i<count;i++){
   const n=i*2
   pcm.writeInt16LE(Math.round((at(n-2)+4*at(n-1)+6*at(n)+4*at(n+1)+at(n+2))/16*volume),i*2)
  }
  return pcm
 }
 // Wider low-pass before the faster read, so lifted high tones do not fold back as hiss.
 const smooth=k=>(at(k-3)+6*at(k-2)+15*at(k-1)+20*at(k)+15*at(k+1)+6*at(k+2)+at(k+3))/64
 for(let i=0;i<count;i++){
  const p=i*step,k=Math.floor(p),f=p-k
  pcm.writeInt16LE(Math.round((smooth(k)*(1-f)+smooth(k+1)*f)*volume),i*2)
 }
 return pcm
}
