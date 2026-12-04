'use strict'
// Server-side chat profanity filter. Only player messages are checked; staff
// replies are never blocked. Burmese has no reliable word boundaries, so the
// listed Burmese terms are matched as substrings; Chinese uses phrase patterns
// and English uses word boundaries to avoid ordinary-word false positives.

const BURMESE_TERMS = [
  'မင်းမေလိုး', 'ငါလိုးမသား', 'မေလိုး', 'လိုးမသား',
  'ဖာသည်', 'စပက်', 'ဆက်ပက်', 'ခွေးသား',
  'လိုးကား', 'လီးကား', 'ဖာချ', 'စောက်ကောင်', 'လိုး', 'လီး'
]

const CHINESE_PATTERNS = [
  '操你妈', '操你媽', '操你娘', '草泥马', '草泥馬', '尼玛', '尼瑪',
  '他妈的', '他媽的', '你妈的', '你媽的',
  '(?<![我妈])妈的(?!妈)', '(?<![我媽])媽的(?!媽)',
  '妈的个逼', '媽的個逼', '妈的逼', '媽的逼', '妈了个逼', '媽了個逼',
  '日你妈', '日你媽', '干你娘', '幹你娘',
  '傻逼', '傻B', '傻b', '傻比', '煞笔', '煞筆', '傻屌',
  '狗日的', '狗日', '狗娘养的', '狗娘養的', '王八蛋', '混蛋', '畜生',
  '杂种', '雜種', '贱人', '賤人', '婊子', '婊子养的', '婊子養的', '妓女',
  '去死', '滚蛋', '滾蛋', '死全家', '全家死光', '断子绝孙', '斷子絕孫',
  '不得好死', '你妈死了', '你媽死了',
  '智障', '脑残', '腦殘', '白痴', '废物', '廢物', '垃圾', '卧槽', '臥槽'
]

const ENGLISH_WORDS = [
  'fuck', 'fucking', 'fucker', 'fucked', 'motherfucker', 'motherfucking',
  'shit', 'shitty', 'bitch', 'bitches', 'asshole', 'bastard', 'cunt',
  'dickhead', 'whore', 'slut', 'retard', 'retarded'
]

const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const CHINESE = new RegExp(CHINESE_PATTERNS.join('|'), 'u')
const ENGLISH = new RegExp('\\b(' + ENGLISH_WORDS.map(escape).join('|') + ')\\b', 'i')

function normalize(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export function containsProfanity(value) {
  const text = normalize(value)
  if (!text) return false
  const compact = text.replace(/\s+/g, '')
  if (BURMESE_TERMS.some(term => text.includes(term) || compact.includes(term))) return true
  if (CHINESE.test(text) || CHINESE.test(compact)) return true
  return ENGLISH.test(text) || ENGLISH.test(compact)
}
