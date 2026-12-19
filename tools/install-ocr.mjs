// 下载仅用于识别店主截图的公开模型和浏览器运行组件。已有文件逐一核对，无需联网。
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const out=resolve(process.env.NOODLE_OCR_DIR||fileURLToPath(new URL('../reviews/ocr/',import.meta.url)))
const base='https://unpkg.com/onnxruntime-web@1.31.1/dist/'
const repo='https://raw.githubusercontent.com/'
// 中文字典的 SHA-256，字库与识别模型应配套更新。
const alphabetSha256='28b2362ad4ab2dc38769aa72feb535e3a9ddb3fd2a7585a05920e6393b1dc7f7'
const files=[
 ['recognizer.onnx','https://www.modelscope.cn/models/RapidAI/RapidOCR/resolve/v3.10.0/onnx/PP-OCRv4/rec/ch_PP-OCRv4_rec_mobile.onnx','48fc40f24f6d2a207a2b1091d3437eb3cc3eb6b676dc3ef9c37384005483683b'],
 ['keys.txt',repo+'PaddlePaddle/PaddleOCR/release/2.7/ppocr/utils/ppocr_keys_v1.txt',alphabetSha256],
 ['license-ort.txt',repo+'microsoft/onnxruntime/v1.31.1/LICENSE','2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c'],
 ['license-paddle.txt',repo+'PaddlePaddle/PaddleOCR/release/2.7/LICENSE','ff6311c56c1b22c9209c96cc8afc16da91c24ee55a15e14ebc46fe1960dbd856'],
 ['ort-wasm-simd-threaded.mjs',null,'30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3'],
 ['ort-wasm-simd-threaded.wasm',null,'4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d'],
 ['ort.wasm.min.mjs',null,'c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234']
]
const hash=b=>createHash('sha256').update(b).digest('hex')
const check=process.argv.includes('--check')
if(!check)mkdirSync(out,{recursive:true})
for(const [file,url,expected] of files){
 const local=join(out,file)
 if(existsSync(local)){
  if(hash(readFileSync(local))!==expected)throw Error('识别文件已有其他版本，请先核对 '+file)
  continue
 }
 if(check)throw Error('缺少文件 '+file)
 const response=await fetch(url||base+file,{signal:AbortSignal.timeout(160000)})
 if(!response.ok)throw Error('下载未成功 '+file)
 const data=Buffer.from(await response.arrayBuffer())
 if(hash(data)!==expected)throw Error('校验不符 '+file)
 writeFileSync(local,data,{flag:'wx'})
}
console.log('截图识别模型、字典、运行组件及许可校验通过，共 '+files.length+' 个文件。')
