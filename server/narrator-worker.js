import {createReadStream} from 'node:fs'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import {talkFiles} from './talk-files.js'
import {tones,shapePcm} from './voice-shape.js'
if(!process.send)process.exit(1)
let voice
const pieces=new Map()
async function load(){
 for(const [name,,hash] of talkFiles){
  const sum=createHash('sha256')
  for await(const data of createReadStream(name))sum.update(data)
  if(sum.digest('hex')!==hash)throw Error('model integrity')
 }
 const {OfflineTts}=createRequire(import.meta.url)('sherpa-onnx-node')
 return new OfflineTts({model:{vits:{model:'./model.onnx',tokens:'./tokens.txt',lexicon:'./lexicon.txt',noiseScale:0.24,noiseScaleW:0.24},provider:'cpu',numThreads:2,debug:0},maxNumSentences:1})
}
function wavSegment(sentence,tone){
 const key=tone+':'+sentence
 if(pieces.has(key))return pieces.get(key)
 // 的确是地名或菜名中的多音字，只在发音时指定“干”的一声。
 const spoken=sentence.replaceAll('热干面','热甘面')
 const {speed,lift}=tones[tone]
 const {samples,sampleRate}=voice.generate({text:spoken,sid:0,speed})
 if(!samples?.length||sampleRate!==44100)throw Error('no audio')
 // Half-rate output, with a low-pass filter to keep phone playback compact.
 const pcm=shapePcm(samples,lift)
 if(pcm.length<550000){
  pieces.set(key,pcm)
  if(pieces.size>50)pieces.delete(pieces.keys().next().value)
 }
 return pcm
}
process.on('message',async value=>{
 try{
  // A plain string keeps the original shop voice; only 豚豚 sends {text,voice:'child'}.
  const {text,voice:tone='plain'}=typeof value==='string'?{text:value}:value||{}
  if(typeof text!=='string'||text.length>210||!text.length||!Object.hasOwn(tones,tone))throw Error('text')
  voice??=await load()
  const sentences=text.split(/[。！？]+/).filter(s=>/[\p{Script=Han}A-Za-z]/u.test(s))
  const clips=sentences.slice(0,12).map(s=>wavSegment(s+'。',tone))
  process.send({rate:22050,pcm:Buffer.concat(clips)})
 }catch{process.send({failed:true})}
})
process.on('disconnect',()=>process.exit(0))
