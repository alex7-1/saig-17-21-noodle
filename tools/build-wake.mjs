import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join,dirname,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {assets} from '../server/wake.js'
const [pkg,model,out]=process.argv.slice(2)
if(!pkg||!model||!out)throw Error('node tools/build-wake.mjs <@sherpaw/kws folder> <WenetSpeech model folder> <wake folder>')
for(const [file,size,sha] of assets){
 const orig=file.endsWith('.onnx')?join(model,file.replace('.onnx','-epoch-12-avg-2-chunk-16-left-64.int8.onnx')):
 file==='tokens.txt'?join(model,file):file==='LICENSE.txt'?join(pkg,'LICENSE'):join(pkg,'dist',file)
 const bytes=readFileSync(orig)
 if(bytes.length!==size||createHash('sha256').update(bytes).digest('hex')!==sha)throw Error('wake asset mismatch: '+file)
 const target=resolve(out,file)
 mkdirSync(dirname(target),{recursive:true})
 writeFileSync(target,bytes)
 if(size>60000)writeFileSync(target+'.gz',gzipSync(bytes,{level:9}))
}
writeFileSync(join(out,'NOTICE.txt'),[
 'Wake word recognition runs on this device. No audio is sent to these suppliers.',
 '@sherpaw/kws 0.3.0, sumimakito and contributors, Apache-2.0, https://github.com/sumimakito/sherpaw',
 'sherpa-onnx and WenetSpeech Zipformer KWS 3.3M (2024-01-01), k2-fsa contributors, Apache-2.0.',
 'https://github.com/k2-fsa/sherpa-onnx/releases/tag/kws-models',
 'Model: epoch-12-avg-2-chunk-16-left-64.int8. ONNX files renamed for distribution. No weight changes.',
 'https://modelscope.cn/models/pkufool/sherpa-onnx-kws-zipformer-wenetspeech-3.3M-2024-01-01',
 'See LICENSE.txt. ONNX Runtime (MIT):',
 'Copyright (c) Microsoft Corporation. All rights reserved.',
 'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
 'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
 'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.'
].join('\n')+'\n')
