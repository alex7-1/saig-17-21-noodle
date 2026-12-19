import {rateLimit} from 'express-rate-limit'
import {fail} from './base.js'

// Public, fixed product tips only. Never accept arbitrary text or customer data.
export const tips = {
  17:['先选面和份量，再把每碗的辣度、忌口分开写。','对照数量和合计，最后由顾客确认。'],
  18:['先把收入、进货和其他支出分开，再逐项核对金额。','备料前对照现有库存、近期用量和可能的损耗。'],
  19:['可以写“让您久等了，真抱歉。方便说下大概时段吗？我们好核对出餐情况。”','去掉顾客资料和没有把握的承诺，再由店主发送。'],
  20:['试试“鱼籽轻轻一爆，炸酱裹满每一根面”。主图给一碗刚拌好的面。','核对菜品和店名，价格与营业时间以门店确认为准。'],
  21:['先选愿意接收消息的顾客，再拟一句简短的到店邀请。','核对活动期限和退订方式，发送由店主决定。']
}
export const readings = new Map()
for (const [topic, rows] of Object.entries(tips)) {
  rows.forEach((text, variant) => {
    const body = text.replace(/[。！]$/, '')
    for (const [tone, line] of Object.entries({yuan:'来试试！'+body+'！', meng:'要不要试试呀？'+body+'～', qiao:'我有个小主意，'+body+'。', wen:body+'。'})) {
      readings.set(topic+'-'+variant+'-'+tone, line)
    }
  })
}
export function tuntun(ctx) {
  ctx.app.get('/api/tuntun/reading/:reference', rateLimit({windowMs:60000, limit:75, standardHeaders:'draft-7', legacyHeaders:false, message:{error:'请稍后再听'}}), async (req, res) => {
    const text = readings.get(req.params.reference)
    if (!text || Object.keys(req.query).length) fail(404, '请重新打开豚豚')
    if (!ctx.buddyAudio) fail(503, '语音播放暂不可用')
    const audio = await ctx.buddyAudio(text)
    res.set({'Content-Type':'audio/wav', 'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'}).send(audio)
  })
}
