import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { fork } from 'node:child_process';

export const voiceFiles = Object.freeze([
  ['model.int8.onnx', 237115547, '12ca1a2ae7ecf3e0019ef2822307ee0b5cadc9196569e379b4c4026f8205276d'],
  ['tokens.txt', 315894, 'f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc']
]);
const here = fileURLToPath(new URL('..', import.meta.url));
export function voicePath() {
  const dirs = [process.env.NOODLE_VOICE_DIR, join(here, 'ledger', 'voice'), join(here, '..', '..', 'work', 'ledger', 'voice')].filter(Boolean);
  return dirs.map(d => resolve(d)).find(d => voiceFiles.every(([file, size]) => {
    const p = join(d, file);
    try { return existsSync(p) && statSync(p).size === size; } catch { return false; }
  }));
}

// Browser sends 16 kHz little-endian mono PCM. Never save the input on disk.
// A separate recognizer process isolates native-library initialization from the order server.
let recognizer, busy = false, closeTimer;
export async function voiceToText(base64, fail) {
  const dir = voicePath();
  if (!dir) fail(503, '语音组件未安装，可先用文字记账');
  if (busy) fail(429, '上一条还在识别，请稍等');
  if (typeof base64 !== 'string' || base64.length > 1920100 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) fail(400, '录音格式不对或超过 45 秒');
  const pcm = Buffer.from(base64, 'base64');
  if (pcm.length < 8000 || pcm.length % 2 || pcm.length > 1440000) fail(400, '请录制 1 至 45 秒');
  let peak = 0;
  for (let i=0;i<pcm.length;i+=2) peak=Math.max(peak,Math.abs(pcm.readInt16LE(i)));
  if (peak<80) fail(400, '声音太轻，请靠近话筒再试');
  busy=true;
  clearTimeout(closeTimer);
  try {
    const child = recognizer ??= fork(new URL('./ledger-asr.js', import.meta.url), [], {
      cwd:dir, execArgv:[], windowsHide:true, serialization:'advanced', stdio:['ignore','ignore','ignore','ipc']
    });
    child.ref();
    child.channel?.ref();
    const result = await new Promise((resolve, reject) => {
      let ended = false;
      const stop = (err, text) => {
        if (ended) return;
        ended=true;
        clearTimeout(deadline);
        child.off('message', receive);
        child.off('error', failed);
        child.off('exit', failed);
        if (err) reject(err); else resolve(text);
      };
      const failed = () => stop(new Error('unavailable'));
      const receive = msg => typeof msg?.text === 'string' ? stop(null,msg.text) : failed();
      const deadline=setTimeout(failed, 40000);
      child.once('exit', failed);
      child.once('error', failed);
      child.once('message', receive);
      child.send(pcm, err => { if (err) failed(); });
    }).catch(() => {
      if (recognizer===child) recognizer=null;
      child.kill();
      fail(503, '语音服务没连上，请检查本机语音组件');
    });
    // Keep model weights warm between adjacent receipts, but let the parent exit normally.
    child.unref();
    child.channel?.unref();
    closeTimer=setTimeout(() => { if (recognizer===child) recognizer=null; child.kill(); }, 480000).unref();
    const text=result.replace(/<\|[^|]*\|>/g,'').trim();
    if(!text) fail(400,'没听清，请重说一遍');
    return text;
  } finally {
    pcm.fill(0);
    busy=false;
  }
}
