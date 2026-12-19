// Dedicated input worklet. Its output stays silent. The microphone is never routed to speakers.
class StoveInput extends AudioWorkletProcessor{
 constructor(){
  super()
  this.i=0
  this.chunk=new Float32Array(2048)
 }
 process(inputs){
  const frames=inputs[0]?.[0]
  if(frames)for(const x of frames){
   this.chunk[this.i++]=x
   if(this.i===this.chunk.length){
    this.port.postMessage(this.chunk,[this.chunk.buffer])
    this.chunk=new Float32Array(2048)
    this.i=0
   }
  }
  return true
 }
}
registerProcessor('stove-input',StoveInput)
