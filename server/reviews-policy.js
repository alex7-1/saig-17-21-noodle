import {banned,sensitive} from './base.js';
import {warningKind,riskSummary,billingConcern} from './review-alerts.js';

// 评价原文只在导入时短暂使用。写库前将敏感片段整段隐藏，模型和后厨只拿预设问题标签。
const INERT = /[\p{Cf}\p{Cc}\p{Co}\p{Cs}\u034f\ufe00-\ufe0f]/gu;
const COMPACT = /[\s\p{P}\p{S}]/gu;
const CONTACT = /(?:[0-9０-９]{4}|[一二三四五六七八九零〇幺壹贰叁肆伍陆柒捌玖]{5}|微信|微[信芯]|企微|微号|加我|[vV][xX信]|[qQ]{2}|[wW][xX号]|手机号|手机号码|邮箱|电邮|座机|身份证|证件号|银行卡|信用卡|支付宝|收款码|二维码|住址|地址|街道号|门牌|小区|单元门|开户行|邮编|生日|密码|暗号|昵称|实名|真实姓名|联系我|联系方式|联系人|电话号码|电话是|收货人|客户名|顾客名|我叫|我姓|姓名|您姓|您住|您家住|我住|住在|我的名字|订单号|取餐码|订单编号|房间号|尾号|配送位置|快递单号|快递柜|门禁|学号|工号|社会信用代码|https?|www|mailto|[A-Za-z]{5})/iu;
const LOCATION = /(?:[\p{Script=Han}]{1,12}(?:省(?!心|了|事|钱|时|掉|去|下)|自治州|自治区|大道|大街|胡同|社区|家属院|写字楼|公寓|大厦|商务楼|街道|宾馆|街区|学校|大学|学院|中学|小学|医院|园区|花园|宿舍|宿舍楼|产业园)|[\p{Script=Han}]{1,8}(?:市|区|县|镇|街|路|巷|里弄|村)(?:[\p{Script=Han}\d]{0,12}(?:号|栋|幢|座|室|层|楼|路|街|区|巷|村)|$)|[一二三四五六七八九零〇幺两0-9]{1,6}(?:室|层(?!葱|油|酱|纸|膜|保温|包装)|楼|栋|号|座|门|街道|路|幢|单元|年|月|日)|(?:发到|送到|寄到|送去|送往|寄给|所在|来自|住处)(?:[\p{Script=Han}]{1,10}(?:学校|园|街|路|楼|站|号|区|幢|苑|门|广场|店|大厦|办公楼|单位|公司|宿舍|家|院|镇|村|巷|市)))/u;
const PERSON = /(?:[\p{Script=Han}]{1,4}(?:先生|女士|小姐|同学|主任|师傅|太太|老总|经理|老师|总监|阿姨|医生|大哥|大姐|小姐姐)|(?:小(?!黄瓜|菜|份|吃)|老(?!顾客|客户|板))[赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜谢邹彭葛范潘黄萧肖欧林郭徐高胡马刘宋唐程邓曾钟罗梁苏叶余董顾白江龚段宋廖尹武许郑邱]|\p{Script=Han}{1,5}您好|名字是|我是[\p{Script=Han}]{2,3}(?:$|的|住|您|在|和)|您是[\p{Script=Han}]{2,4})/u;
const NAME_START  = /^(?!谢谢|感谢|高兴|张罗|黄瓜|白饭|师傅)(?:赵|钱|孙|李|周|吴|郑|王|冯|陈|蒋|沈|韩|杨|朱|秦|许|何|吕|张|曹|金|魏|陶|姜|谢|邹|彭|范|潘|黄|肖|欧|林|郭|徐|高|胡|马|刘|宋|唐|程|邓|曾|钟|罗|梁|苏|叶|余|董|顾|白|江|龚|段|廖|尹|武|郑|邱|欧阳|诸葛|上官|司马)[\p{Script=Han}]{1,2}(?:$|您|你|的|住|在|订|叫|收|已|同学|您好|老板|经理|先生|女士)/u;

export function clean(value) {
  return typeof value === 'string' ? value.normalize('NFC').replace(/[Ａ-Ｚａ-ｚ０-９]/g,v=>v.normalize('NFKC')).replace(INERT, ' ').replace(/\s+/g, ' ').trim() : '';
}
export function hasPrivacy(text) {
  const flat = clean(text).normalize('NFKC')
    .replace(/(?:一|半)小段(?=扎带|塑料|金属|铁丝|绳子|头发|木屑|线头|胶带)/gu,'一截')
    .replace(/一路(?=滴|漏|洒)/gu,'一直')
    .replace(/省得(?=我|你|咱|大家|还|再|多|重新|麻烦|跑|来回)/gu,'免得')
    .replace(/一层(?=黑乎乎|油花|汤汁|水汽|葱花|芝麻|浮沫|灰尘|污垢|油污|塑料袋|塑料包装|包装袋|纸袋|保鲜膜)/gu,'表面')
    .replace(/(?:可以|下回|下次|能|能不能)省点/gu,'节约').replace(COMPACT, '');
  if (/[@＠<>\/\\#=_{}`|]|[a-z0-9]+\.[a-z]{2,}/i.test(text)) return true;
  return CONTACT.test(flat) || LOCATION.test(flat) || PERSON.test(flat) || NAME_START.test(flat);
}

export function redact(value) {
  const txt = clean(value);
  if (!hasPrivacy(txt)) return { text:txt, masked:false };
  // 同一个号码被夹入标点时，整段移除，防止残留片段拼回。
  const fragments = txt.split(/[。！？，：；!?;、,:]/u).map(t=>t.trim()).filter(Boolean);
  const kept = fragments.filter(s => !hasPrivacy(s) &&
    !/[\dA-Za-z@]|^[一二三四五六七八九零〇幺]{1,5}$|(?:^.{0,6}[号栋室楼路街巷区村院门座]$)/.test(s) &&
    s.length>2 && !txt.includes('@'+s));
  const result = kept.join('，');
  const visible = result && !hasPrivacy(result) ? result+'。' : '部分内容已隐藏';
  const warning = warningKind(txt);
  const safety = warning && warningKind(visible)!==warning ? riskSummary[warning]+'。' : '';
  const charge = billingConcern(txt) && !billingConcern(visible) ? '提到疑似重复扣款。' : '';
  return { text:safety+charge+visible, masked:true };
}

const BANNED = /最正宗|第一|最好|最佳|独一无二|全网最低|绝对|全城首|百分百|包治|调理|治疗|疗效|功效|补血|养生|降糖|减肥|抗癌|护肝|降压|刷单|刷评|好评返|评价有礼|改成好评|删掉差评|删除差评|撤销差评|好评|五星|返现|给个赞|好处费|改评|差评威胁|给我删|玻璃心|吃不起|活该|脑残|傻[子逼]|闭嘴|诬陷|胡说八道|找茬|故意差评|已(?:经|给您|为您)?(?:退款|退回|赔付|补偿|打款|发券)|给您免单|马上退款|私下转账|全额赔偿|请您留电|加好友|差评师|黑名单|恶意评价|[删撤]评/iu;
export function replyError(value) {
  const text = clean(value);
  if (!text || text.length<5 || text.length>220) return '回复请写 5 到 220 个字';
  if (hasPrivacy(text) || /[a-zA-Z]|(?:电话|手机号|快递地址|姓名|地址|外卖单号|截图给|身份证|银行卡|个人信息|留个号码|隐藏内容|已隐藏|打给您|打给你)/u.test(text) ||
    /(?:[0-9一二三四五六七八九零〇幺]{4,})/u.test(text.replace(COMPACT,'')))
    return '回复里可能有个人信息，请去掉后再保存';
  if (sensitive.test(text)) return '请去掉个人信息后再保存';
  if (banned.test(text.replace(COMPACT,'')) || BANNED.test(text.replace(COMPACT,''))) return '请去掉夸大宣传、诱导评价或不当承诺';
  if (/[\p{Script=Han}]{2,3}(?:您好|你好|先生|女士)/u.test(text)) return '请省略顾客称呼';
  return '';
}
