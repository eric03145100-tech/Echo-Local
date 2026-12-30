// Pure calendar arithmetic. baseDate comes from the original recording in Taipei,
// never the computer's current clock. All results are proposals, including ISO dates.
const calendar = s => new Date(s + 'T00:00:00Z')
export function validDate(s) {
  if (typeof s !== 'string' || !/^[1-9]\d{3}-\d\d-\d\d$/.test(s)) return false
  const d = calendar(s)
  return Number.isFinite(d.valueOf()) && d.toISOString().slice(0,10) === s
}
const pad = n => String(n).padStart(2,'0')
const dayAt = (s,n) => new Date(+calendar(s) + n * 86400000).toISOString().slice(0,10)
const weekday = s => (calendar(s).getUTCDay()+6)%7
const weekdayIndex = c => '一二三四五六日'.indexOf(c === '天' ? '日' : c)
function numeral(s) {
  const digit = c => '零一二三四五六七八九'.indexOf(c)
  const [a,b] = s.replace(/[〇○]/g,'零').replace(/兩/g,'二').split('十')
  return b == null ? Array.from(a,digit).join('') : String((a ? digit(a) : 1)*10+(b ? digit(b) : 0))
}
const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const namedMonth = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4})\b)?/gi
function normalized(text) {
  return text.normalize('NFKC').replace(/(?:禮拜|星期|周)/g,'週').replace(/(下下|下|這|本|上)個(?=週)/g,'$1')
    .replace(namedMonth,(_,name,day,year) => (year ? year+'年' : '') + (months.indexOf(name.slice(0,3).toLowerCase())+1)+'月'+day+'日')
    .replace(/(週[一二三四五六日天])(?=[一二三四五六七八九十兩])/g,'$1 ')
    .replace(/([〇○零一二三四五六七八九兩十]{1,4})(?=年|月|日|號|點|時|分)/g,numeral)
    .replace(/([點時])([〇○零一二三四五六七八九兩十]{1,3})(?=以?前|$|要|繳|交|截止|上傳|[，,\s])/g,(_,unit,num)=>unit+numeral(num))
    .replace(/(\d)\s+(?=[年月日號點時分/])/g,'$1').replace(/([年月/])\s+(?=\d)/g,'$1')
}
const datePattern = /(?<![\d./-])(?:(\d{4})[年/-])?(\d{1,2})[月/](\d{1,2})(?![\d/-])[日號]?|(?<![\d/-])(\d{4})-(\d{1,2})-(\d{1,2})(?![\d/-])|大後天|後天|明天|明日|明晚|今天|今日|今晚|(?:下下|下|這|本|上)?週[一二三四五六日天]|\b(?:today|tomorrow)\b/gi
const delivery = /繳交|上繳|截止|期限|提交|補交|交件|交稿|交出|上傳|交給|[要前需請][繳交](?!通|流|叉|代)|[繳交](?:走位表|燈圖|施工圖|平面圖|設計圖|作業單|舞監本|提示本|Cue\s*表|排練紀錄|排練記錄|作業|報告|心得|初稿|簡報|檔案|模型|照片|劇本|到|齊)|(?<![公外社轉立提補上誤])交(?=$|[\s。，,;；!！?？、啦喔哦吧了唷])|繳(?=$|[\s。，,;；!！?？、]|清|回|完)|\b(?:due(?!\s+to\b)|deadline|submit|hand in|turn in)\b/i
const work = /作業|心得|報告|期末作品|企劃書|逐字稿|初稿|繳件|\b(?:assignment|homework|essay)\b/i
const rehearsal = /集合|報到|排練|彩排|技排|走位|讀劇|開會|開演|進場|rehearsal|call time/i
const uncertain = /改期|改到|改為|改成|更正|修正為|延[期至到]|順延|提前|暫定|待定|待確認|可能|或是|還是|不確定|再通知|另行通知|原[本定]|取消|不用|無須|不必|不[是用需交繳要]|免繳|免交|暫緩|不收|不再|[?？]|\b(?:not|cancel(?:l?ed)?|postponed|instead|maybe|extended|tentative|tbd)\b/i
const hasDate = s => Boolean(normalized(s).match(datePattern))
function actionable(s,task) {
  return delivery.test(s) || (!rehearsal.test(s) && (work.test(s) || task) && hasDate(s))
}
function clauses(text,task) {
  const out = []
  for (const sentence of text.split(/(?:[。；;\n]+|(?<=[!?！？])\s*|\.\s+(?=[A-Z]))/)) {
    if (!sentence.trim()) continue
    // A correction must stay attached to the former date.
    if (uncertain.test(sentence)) { out.push(sentence.trim()); continue }
    let current = '', dated = false, action = false, meeting = false
    for (const token of sentence.split(/([,，、]|以及|並且|\s+and\s+)/i)) {
      if (!token) continue
      const nextDate = hasDate(token), nextAction = actionable(token,task), nextMeeting = rehearsal.test(token)
      if (dated && (action || meeting) && ((nextAction && (nextDate || meeting)) || nextMeeting)) {
        out.push(current.replace(/(?:[,，、]|以及|並且|\s+and\s+)\s*$/i,'').trim())
        current = ''
        dated = action = meeting = false
      }
      current += token
      dated ||= nextDate
      action ||= nextAction || work.test(token)
      meeting ||= nextMeeting
    }
    if (current.trim()) out.push(current.trim())
  }
  return out
}
function resolveDay(t,base) {
  const hits = Array.from(t.matchAll(datePattern))
  if (!hits.length) return {reason:'未辨識到確切日期，請手動填寫'}
  const [hit,year,month,day,isoY,isoM,isoD] = hits[0]
  const end = hits[0].index + hit.length
  const suffix = t.slice(end).match(/^\s*(?:\(\s*)?(?:週([一二三四五六日天])|(?<=\()([一二三四五六日天])\))/)
  if (hits.length > (suffix?.[1] ? 2 : 1)) return {reason:'同一句有多個日期，請核對期限'}
  if (year || isoY || month) {
    if (!hit.includes('月') && !year && !isoY && /\b(?:due|deadline|submit)\b/i.test(t) && Number(month)<=12 && Number(day)<=12 && month!==day)
      return {reason:'月日順序可能混淆，請核對原文'}
    if (!year && !isoY && !validDate(base)) return {reason:'缺少錄音日期，請補年份'}
    const y = Number(year || isoY || base.slice(0,4))
    const tail = '-' + pad(month || isoM) + '-' + pad(day || isoD)
    let date = y + tail, reason = '依原文日期'
    if (!year && !isoY) {
      reason = '依錄音年份推算，請核對'
      if (date < base) {
        if (base.slice(5,7) >= '10' && tail.slice(1,3) <= '03') {
          date = (y+1) + tail
          reason = '未提年份，推算為隔年，請核對'
        } else return {reason:'未寫年份且日期已過，請核對'}
      }
    }
    if (!validDate(date)) return {reason:'日期無效，請核對原文'}
    if (suffix && weekdayIndex(suffix[1] || suffix[2]) !== weekday(date)) return {reason:'日期與星期不一致，請核對'}
    return {date,reason:date < base ? '日期早於錄音日，請核對' : reason}
  }
  if (!validDate(base)) return {reason:'相對日期需要原錄音日'}
  let delta = {今天:0,今日:0,今晚:0,明天:1,明日:1,明晚:1,後天:2,大後天:3,today:0,tomorrow:1}[hit.toLowerCase()]
  if (hit.includes('週')) {
    const weeks = {下下:2,下:1,本:0,這:0}[hit.split('週')[0]]
    if (weeks == null) return {reason:'星期未指定是哪一週，請核對'}
    delta = weeks*7 + weekdayIndex(hit.slice(-1)) - weekday(base)
    if (delta < 0) return {reason:'指定的星期已過，請核對'}
  }
  if (hits.length > 1) return {reason:'同一句有多個日期，請核對期限'}
  return {date:dayAt(base,delta),reason:'依錄音日 '+base+' 推算，請核對'}
}
function resolveTime(t) {
  const found = Array.from(t.matchAll(/(?:(早上|上午|凌晨|中午|下午|傍晚|晚上|今晚|明晚)\s*)?(?<!\d)(\d{1,2})(?:(?:\s*:\s*(\d{1,2})(?!\d))|(?:點|時)(?:(半)|(?:\s*(\d{1,2})分?))?|(?=\s*[ap]m\b))\s*([ap]m\b)?/gi))
  if (/[點時](?:[一三0-9]+刻|多|左右|\d{3}|[一二三四五六七八九十])|時區|美東|美西|:\d\d:|\b(?:UTC|GMT|PST|PDT|EST|EDT|CST|JST)\b/i.test(t)) return null
  if (!found.length) return /午夜|中午|晚上|今晚|明晚|下午|上午|凌晨|早上|傍晚|noon|midnight|\d\s*:/i.test(t) ? null : ''
  if (found.length !== 1) return null
  const [,period,h,mm,half,m,meridiem] = found[0]
  let hour = Number(h), minute = Number(mm || (half?'30':m || 0))
  if (hour>23 || minute>59 || (mm && mm.length!==2) || (period && meridiem)) return null
  if (period || meridiem) {
    if (hour<1 || hour>12) return null
    const p = (period || meridiem).toLowerCase()
    if ((/晚/.test(p) && hour === 12) || (p==='中午' && hour>2 && hour<11)) return null
    if (p !== '中午' || hour !== 11) hour = hour%12 + (/中午|下午|晚|pm/.test(p)?12:0)
  } else if (!mm && hour>=1 && hour<=12) return null
  return pad(hour)+':'+pad(minute)
}
export function extractDeadlines(rows,baseDate) {
  const result = []
  for (const row of rows) {
    if (typeof row?.text !== 'string') continue
    const revised = /更正|改期|改到|改成|延期|取消|順延/.test(row.text)
    for (const quote of clauses(row.text,!!row.task)) {
      if (!actionable(quote,!!row.task)) continue
      const t = normalized(quote)
      const item = {sourceId:String(row.id),quote,date:'',time:'',reason:''}
      if (uncertain.test(t) || revised) item.reason = '含否定、更動或不確定語氣，請先查證'
      else {
        const {date,reason} = resolveDay(t,baseDate)
        const time = resolveTime(t)
        if (!date) item.reason = reason
        else if (time == null) item.reason = '時間有歧義或無效，請核對日期與時刻'
        else Object.assign(item,{date,time,reason:reason+(time ? '' : '。未指定時刻，可選全天')})
      }
      result.push(item)
    }
  }
  return result
}
