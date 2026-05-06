const cases = [
  {
    name: 'MiMo think标签',
    raw: '<think thinking>\n我需要分析人物...\n</think thinking>\n\n{"characters":[{"name":"林舟","basics":"男主角","personality":"谨慎","habits":"独处","catchphrases":"不可轻举妄动","relationships":"与苏晚同行","timeline":"初入青铜城","secrets":"身世之谜","samples":"林舟目光凝重","appearances":["第一章"]}]}'
  },
  {
    name: 'MiMo 截断输出',
    raw: '{"characters":[{"name":"林舟","basics":"男主角，年轻修士，天赋异禀","personality":"谨慎而有主见，不轻易相信他人","habits":"喜欢独处修炼，每天清晨打坐","catchphrases":"不可轻举妄动'
  },
  {
    name: 'MiMo trailing comma',
    raw: '好的，以下是分析结果：\n\n{"characters":[{"name":"林舟","basics":"男主角","personality":"谨慎","habits":"独处","catchphrases":"不可轻举妄动","relationships":"与苏晚同行","timeline":"初入青铜城","secrets":"身世之谜","samples":"林舟目光凝重","appearances":["第一章"],}]}'
  },
  {
    name: 'MiMo 纯文本',
    raw: '这段文本中主要出现了两个人物：\n1. 林舟 - 主角，谨慎的年轻修士\n2. 苏晚 - 女主角，提醒林舟不要触碰石门\n\n两人之间是同行伙伴关系。'
  },
  {
    name: 'MiMo 单引号JSON',
    raw: "以下是分析：\n\n{'characters':[{'name':'林舟','basics':'男主角','personality':'谨慎'}]}"
  },
  {
    name: 'MiMo 多余文字在JSON值内',
    raw: '分析完毕\n{"characters":[{"name":"林舟","basics":"男主角","personality":"谨慎，有主见（内心os: 这石门不简单）","habits":"独处","catchphrases":"不可轻举妄动！","relationships":"与苏晚同行","timeline":"初入青铜城","secrets":"身世之谜（疑似与上古大能有关）","samples":"林舟目光凝重，低声道","appearances":["第一章"]}]}'
  }
]

function extractJson(raw) {
  try { return JSON.parse(raw.trim()) } catch {}
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim()
  if (fenced) { try { return JSON.parse(fenced) } catch {} }
  const source = fenced || raw
  function extractBalanced(text, open, close) {
    const start = text.indexOf(open)
    if (start < 0) return null
    let depth = 0, inStr = false, esc = false
    for (let i = start; i < text.length; i++) {
      const ch = text[i]
      if (esc) { esc = false; continue }
      if (ch === '\\' && inStr) { esc = true; continue }
      if (ch === '"') { inStr = !inStr; continue }
      if (inStr) continue
      if (ch === open) depth++
      else if (ch === close) {
        depth--
        if (depth === 0) {
          try { return JSON.parse(text.slice(start, i + 1)) } catch { return null }
        }
      }
    }
    return null
  }
  const objR = extractBalanced(source, '{', '}')
  if (objR) return objR
  const arrR = extractBalanced(source, '[', ']')
  if (arrR) return arrR
  const f = source.indexOf('{'), l = source.lastIndexOf('}')
  if (f >= 0 && l > f) { try { return JSON.parse(source.slice(f, l + 1)) } catch {} }
  throw new Error('FAIL')
}

for (const c of cases) {
  try {
    const result = extractJson(c.raw)
    console.log('PASS', c.name)
  } catch (e) {
    console.log('FAIL', c.name, e.message)
  }
}
