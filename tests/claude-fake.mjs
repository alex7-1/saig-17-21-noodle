// 不联网的 Claude SDK 替身，供服务器上也能跑的测试使用（服务器不装 personal-client 的组件）。
// 错误类的层级照官方 SDK：APIConnectionTimeoutError 继承 APIConnectionError，其余继承 APIError。
// answer(params, opts, Anthropic) 返回一条回包，或抛出上面的错误；probe 时 params 为 {probe:模型名}。
export function fakeSdk(answer){
 class APIError extends Error{constructor(status,error,message='api'){super(message);this.status=status;this.error=error}}
 class APIUserAbortError extends APIError{constructor(){super(undefined,undefined,'aborted')}}
 class APIConnectionError extends APIError{constructor(message='connection'){super(undefined,undefined,message)}}
 class APIConnectionTimeoutError extends APIConnectionError{}
 class AuthenticationError extends APIError{}
 class PermissionDeniedError extends APIError{}
 class NotFoundError extends APIError{}
 class RateLimitError extends APIError{}
 const calls=[],made=[]
 function Anthropic(options){
  made.push(options)
  this.messages={stream:(params,opts)=>{calls.push({params,opts});return {finalMessage:async()=>answer(params,opts,Anthropic)}}}
  this.models={retrieve:async(id,query,opts)=>{calls.push({probe:id,opts});return answer({probe:id},opts,Anthropic)}}
 }
 return Object.assign(Anthropic,{APIError,APIUserAbortError,APIConnectionError,APIConnectionTimeoutError,AuthenticationError,PermissionDeniedError,NotFoundError,RateLimitError,calls,made})
}
export const reply=(text,extra={})=>({model:'claude-opus-5-5',stop_reason:'end_turn',
 content:[{type:'thinking',thinking:'先看资料。',signature:'x'},{type:'text',text}],usage:{input_tokens:120,output_tokens:60},...extra})
// 按 system 末尾的任务说明认出是哪类任务。
export const taskOf=(tasks,params)=>Object.keys(tasks).find(k=>params.system?.endsWith('\n\n'+tasks[k]))
