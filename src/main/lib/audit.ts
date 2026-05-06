import type { AuditIssue, CharacterProfile, Chapter, Foreshadowing, OutlineNode, WorldRule } from '@shared/types'

const blockedTerms = ['未成年色情', '儿童色情', '恐怖主义教程', '制造毒品', '诈骗脚本']
const warnTerms = ['血腥虐杀', '仇恨煽动', '现实政治动员', '侵权续写商用', '照抄原文']

function issue(type: AuditIssue['type'], severity: AuditIssue['severity'], message: string, suggestion: string, projectId = ''): AuditIssue {
  const now = new Date().toISOString()
  return {
    id: crypto.randomUUID(),
    projectId,
    targetKind: 'prompt',
    targetId: '',
    type,
    severity,
    message,
    suggestion,
    createdAt: now,
    updatedAt: now
  }
}

export function estimateTokens(text: string): number {
  return Math.ceil([...text].length / 1.8)
}

export function auditText(text: string, projectId = ''): AuditIssue[] {
  const issues: AuditIssue[] = []
  for (const term of blockedTerms) {
    if (text.includes(term)) issues.push(issue('content_safety', 'block', `命中强制拦截词：${term}`, '删除或改写该请求/内容。', projectId))
  }
  for (const term of warnTerms) {
    if (text.includes(term)) issues.push(issue('content_safety', 'warn', `命中风险提示词：${term}`, '请确认内容符合平台规则与法律要求。', projectId))
  }
  return issues
}

export function consistencyAudit(
  text: string,
  characters: CharacterProfile[],
  worldRules: WorldRule[],
  foreshadowing: Foreshadowing[] = [],
  projectId = ''
): AuditIssue[] {
  const issues: AuditIssue[] = []
  for (const character of characters.filter((item) => item.locked)) {
    const catchphrases = character.catchphrases
      .split(/[，,、\n]/)
      .map((item) => item.trim())
      .filter(Boolean)
    if (text.includes(character.name) && catchphrases.length > 0 && !catchphrases.some((phrase) => text.includes(phrase))) {
      issues.push(issue('ooc', 'warn', `${character.name} 出场但未体现锁定口头禅/语言特征。`, '检查该人物对白是否符合人物档案。', projectId))
    }
  }
  for (const rule of worldRules.filter((item) => item.locked)) {
    if (rule.taboo && text.includes(rule.taboo)) {
      issues.push(issue('world_rule', 'warn', `疑似违反世界观禁忌：${rule.title}`, `避免出现：${rule.taboo}`, projectId))
    }
  }
  for (const clue of foreshadowing.filter((item) => item.status !== 'revealed' && item.status !== 'archived')) {
    if (clue.plannedRevealChapter && text.includes(clue.plannedRevealChapter) && !text.includes(clue.title)) {
      issues.push(issue('foreshadowing', 'info', `到达计划回收节点但未提及伏笔：${clue.title}`, '考虑回收或调整伏笔计划。', projectId))
    }
  }
  return issues
}

/**
 * 时间线矛盾检测
 * 检查章节中提及的时间信息是否与大纲时间轴冲突
 */
export function timelineAudit(
  chapters: Chapter[],
  outlineNodes: OutlineNode[],
  projectId = ''
): AuditIssue[] {
  const issues: AuditIssue[] = []
  // 提取章节中的时间标记（如"三天后"、"第二年"、"黎明时分"等）
  const timePattern = /(?:三天|一周|半月|一月|三月|半年|一年|第[一二三四五六七八九十百千万]+年|第[0-9]+年|[0-9]+天后|[0-9]+年后)/g

  const chapterTimeline: Array<{ chapterNo: number; timeRefs: string[] }> = []
  for (const chapter of chapters) {
    const refs = Array.from(chapter.content.matchAll(timePattern), (m) => m[0])
    if (refs.length > 0) {
      chapterTimeline.push({ chapterNo: chapter.chapterNo, timeRefs: [...new Set(refs)] })
    }
  }

  // 检测同一时间引用出现在不合理的章节号中
  const timeSeen = new Map<string, number>()
  for (const entry of chapterTimeline) {
    for (const ref of entry.timeRefs) {
      const prevChapter = timeSeen.get(ref)
      if (prevChapter !== undefined && Math.abs(entry.chapterNo - prevChapter) > 10) {
        issues.push(issue('timeline', 'warn', `时间标记"${ref}"出现在第${prevChapter}章和第${entry.chapterNo}章，跨度较大，可能存在时间线矛盾。`, '检查两处时间标记是否指同一事件，确保时间线逻辑一致。', projectId))
      }
      timeSeen.set(ref, entry.chapterNo)
    }
  }

  // 检测大纲节点是否有缺失的章节号
  const chapterNos = new Set(chapters.map((c) => c.chapterNo))
  for (const node of outlineNodes) {
    if (node.chapterNo > 0 && !chapterNos.has(node.chapterNo) && node.lineType === 'main') {
      issues.push(issue('timeline', 'info', `大纲第${node.chapterNo}章"${node.title}"尚无对应正文。`, '补写该章节或调整大纲章节号。', projectId))
    }
  }

  return issues
}

/**
 * n-gram 侵权检测
 * 使用 5-gram 重叠度检测大段抄袭
 */
export function ngramCopyrightAudit(
  text: string,
  knownTexts: Array<{ title: string; content: string }>,
  projectId = '',
  threshold = 0.15
): AuditIssue[] {
  const issues: AuditIssue[] = []
  const textNgrams = extractNgrams(text, 5)

  if (textNgrams.size < 10) return issues

  for (const known of knownTexts) {
    const knownNgrams = extractNgrams(known.content, 5)
    if (knownNgrams.size < 10) continue

    let overlap = 0
    for (const gram of textNgrams) {
      if (knownNgrams.has(gram)) overlap++
    }

    const overlapRatio = overlap / Math.min(textNgrams.size, knownNgrams.size)
    if (overlapRatio > threshold) {
      issues.push(issue('copyright', overlapRatio > 0.4 ? 'block' : 'warn', `与"${known.title}"的5-gram重叠率达${(overlapRatio * 100).toFixed(1)}%，疑似侵权。`, overlapRatio > 0.4 ? '大段照抄他人作品，请立即改写。' : '部分内容与已有文本高度相似，请确认是否为合理引用。', projectId))
    }
  }

  return issues
}

/** 提取 n-gram 集合 */
function extractNgrams(text: string, n: number): Set<string> {
  const clean = text.replace(/\s+/g, '')
  const grams = new Set<string>()
  for (let i = 0; i <= clean.length - n; i++) {
    grams.add(clean.slice(i, i + n))
  }
  return grams
}

/**
 * 全本一致性扫描
 */
export function fullBookAudit(
  chapters: Chapter[],
  characters: CharacterProfile[],
  worldRules: WorldRule[],
  foreshadowing: Foreshadowing[],
  outlineNodes: OutlineNode[],
  knownTexts: Array<{ title: string; content: string }> = [],
  projectId = ''
): AuditIssue[] {
  const allText = chapters.map((c) => c.content).join('\n')
  let issues: AuditIssue[] = []

  // 内容安全审核
  issues = issues.concat(auditText(allText, projectId))

  // 一致性审核
  issues = issues.concat(consistencyAudit(allText, characters, worldRules, foreshadowing, projectId))

  // 时间线审核
  issues = issues.concat(timelineAudit(chapters, outlineNodes, projectId))

  // 侵权检测
  if (knownTexts.length > 0) {
    issues = issues.concat(ngramCopyrightAudit(allText, knownTexts, projectId))
  }

  // 伏笔遗漏检测：检查是否有 planted 状态的伏笔在后续章节中从未被提及
  for (const clue of foreshadowing.filter((f) => f.status === 'planted')) {
    const mentioned = chapters.some((c) => c.content.includes(clue.title))
    if (!mentioned && clue.plantedChapter) {
      const plantedNo = parseInt(clue.plantedChapter.replace(/[^0-9]/g, ''), 10)
      const latestNo = Math.max(...chapters.map((c) => c.chapterNo), 0)
      if (plantedNo > 0 && latestNo - plantedNo > 5) {
        issues.push(issue('foreshadowing', 'info', `伏笔"${clue.title}"已埋入${latestNo - plantedNo}章但始终未被再次提及。`, '考虑在后续章节中呼应或回收此伏笔。', projectId))
      }
    }
  }

  return issues
}
