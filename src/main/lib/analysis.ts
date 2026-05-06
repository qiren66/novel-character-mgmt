import type {
  AnalysisReport,
  AnalysisStepKey,
  AnalysisStepResult,
  Chapter,
  CharacterProfile,
  Foreshadowing,
  OutlineNode,
  WorldRule
} from '@shared/types'
import type { AIService } from './ai'
import { estimateTokens } from './audit'
import type { SecureStore } from './store'

const stepTitles: Record<AnalysisStepKey, string> = {
  characters: '人物分析',
  style: '文风拆解',
  world: '世界观规则',
  plot: '剧情/伏笔梳理',
  starter: '续写启动包'
}

const orderedSteps: AnalysisStepKey[] = ['characters', 'style', 'world', 'plot', 'starter']

export class AnalysisService {
  constructor(
    private readonly store: SecureStore,
    private readonly ai: AIService
  ) {}

  async start(input: { projectId: string; chapterId: string; providerId: string; model: string }): Promise<AnalysisReport> {
    const chapter = this.store.get<Chapter>('chapters', input.chapterId)
    if (!chapter) throw new Error('未找到待解析章节，请先导入或保存正文。')
    const now = new Date().toISOString()
    let report = this.store.upsert<AnalysisReport>('analysisReports', {
      projectId: input.projectId,
      chapterId: input.chapterId,
      sourceTitle: chapter.title,
      sourceSummary: summarize(chapter.content),
      stylePrompt: '',
      starterPack: '',
      providerId: input.providerId,
      model: input.model,
      status: 'running',
      steps: orderedSteps.map((key) => emptyStep(key, now))
    } as AnalysisReport)

    for (const key of orderedSteps) {
      report = this.updateStep(report.id, key, { status: 'running', error: '' })
      try {
        const prompt = buildPrompt(key, chapter, report)
        const rawOutput = await this.ai.complete(input.providerId, input.model, prompt, {
          scene: `预解析-${stepTitles[key]}`,
          maxTokens: key === 'characters' ? 4000 : key === 'plot' ? 3600 : 2600,
          temperature: 0.2
        })
        const data = extractJson(rawOutput)
        report = this.updateStep(report.id, key, { status: 'done', rawOutput, data, error: '' })
        report = this.syncDerivedFields(report.id)
      } catch (error) {
        report = this.updateStep(report.id, key, { status: 'failed', error: String(error) })
      }
    }

    const latest = this.store.get<AnalysisReport>('analysisReports', report.id)!
    const failed = latest.steps.some((step) => step.status === 'failed')
    return this.store.upsert<AnalysisReport>('analysisReports', { ...latest, status: failed ? 'failed' : 'done' })
  }

  /** 深度解析：人物弧光 + 爽点分布 + 诊断报告 */
  async deepAnalysis(input: { projectId: string; providerId: string; model: string }): Promise<Record<string, unknown>> {
    const chapters = this.store.list<Chapter>('chapters').filter((c) => c.projectId === input.projectId)
    const characters = this.store.list<CharacterProfile>('characters').filter((c) => c.projectId === input.projectId)
    const worldRules = this.store.list<WorldRule>('worldRules').filter((w) => w.projectId === input.projectId)
    const foreshadowing = this.store.list<Foreshadowing>('foreshadowing').filter((f) => f.projectId === input.projectId)
    const outline = this.store.list<OutlineNode>('outlineNodes').filter((o) => o.projectId === input.projectId)

    const fullText = chapters.map((c) => c.content).join('\n\n').slice(0, 60000)
    const contextSummary = `已知人物：${characters.map((c) => c.name).join('、') || '暂无'}\n世界观规则：${worldRules.map((w) => w.title).join('、') || '暂无'}\n伏笔：${foreshadowing.map((f) => f.title).join('、') || '暂无'}\n大纲节点：${outline.length}个`

    // 人物弧光分析
    const arcPrompt = `你是小说创作助手。基于以下作品全文和人物信息，分析每个人物的弧光变化。\n\n${contextSummary}\n\n全文片段：\n${fullText.slice(0, 30000)}\n\n任务：分析每个人物的成长弧光。输出格式：{"characterArcs":[{"name":"","arcType":"","startingState":"","keyEvents":[""],"endingState":"","growthSummary":"","oocRisk":""}]}\narcType可选：成长型、堕落型、扁平型、反转型`

    const arcResult = await this.ai.complete(input.providerId, input.model, arcPrompt, {
      scene: '深度解析-人物弧光',
      maxTokens: 3000,
      temperature: 0.2
    })

    // 爽点/悬念分布分析
    const pacePrompt = `你是小说创作助手。基于以下作品全文，分析爽点和悬念的分布。\n\n全文片段：\n${fullText.slice(0, 30000)}\n\n任务：分析爽点和悬念的分布密度和节奏。输出格式：{"paceAnalysis":{"overallPace":"","paceScore":0,"climaxPoints":[{"chapter":"","description":"","intensity":0}],"suspensePoints":[{"chapter":"","description":"","tensionLevel":0}],"pacingIssues":[""],"suggestions":[""]}}\npaceScore 1-10，intensity 1-10，tensionLevel 1-10`

    const paceResult = await this.ai.complete(input.providerId, input.model, pacePrompt, {
      scene: '深度解析-爽点分布',
      maxTokens: 3000,
      temperature: 0.2
    })

    // 诊断报告
    const diagPrompt = `你是小说创作助手。基于以下作品信息和全文，生成完整诊断报告。\n\n${contextSummary}\n\n全文片段：\n${fullText.slice(0, 20000)}\n\n任务：生成内容优缺点诊断报告。输出格式：{"diagnosis":{"strengths":[""],"weaknesses":[""],"characterConsistency":0,"plotLogic":0,"pacing":0,"worldConsistency":0,"overallScore":0,"criticalIssues":[""],"improvementSuggestions":[""]}}\n评分 1-10`

    const diagResult = await this.ai.complete(input.providerId, input.model, diagPrompt, {
      scene: '深度解析-诊断报告',
      maxTokens: 3000,
      temperature: 0.2
    })

    return {
      characterArcs: extractJson(arcResult),
      paceAnalysis: extractJson(paceResult),
      diagnosis: extractJson(diagResult)
    }
  }

  /** 对标作品拆解 */
  async benchmarkAnalysis(input: { projectId: string; providerId: string; model: string; benchmarkText: string }): Promise<Record<string, unknown>> {
    const text = input.benchmarkText.slice(0, 40000)

    const prompt = `你是小说创作助手。请深度拆解以下对标作品。\n\n对标作品：\n${text}\n\n任务：拆解对标作品的核心技巧。输出格式：{"benchmark":{"outlineStructure":{"pattern":"","chapterHooks":[""],"turningPoints":[""]},"characterDesign":{"highlights":[""],"flaws":[""]},"pacePattern":{"rhythm":"","climaxFrequency":"","hookTechniques":[""]},"openingHook":"","chapterEndTechniques":[""],"uniqueTechniques":[""],"suggestions":[""]}}`

    const result = await this.ai.complete(input.providerId, input.model, prompt, {
      scene: '对标作品拆解',
      maxTokens: 4000,
      temperature: 0.2
    })
    return extractJson(result)
  }

  /** 多维度定向润色 */
  async polish(input: { projectId: string; providerId: string; model: string; text: string; dimensions: string[] }): Promise<string> {
    const dimensionMap: Record<string, string> = {
      文笔润色: '提升文笔质感，使用更精准的词汇和更生动的比喻，去除陈词滥调',
      情绪强化: '强化情绪表达，增加内心独白和感官描写，让读者更有代入感',
      节奏提速: '压缩冗余描写，加快叙事节奏，增加短句和动作推进',
      节奏放缓: '增加环境描写和细节铺陈，让节奏慢下来，增强沉浸感',
      对话打磨: '让对话更口语化、有潜台词，减少说明性对话，增加人物辨识度',
      悬念升级: '增加信息差、误导和反转，强化悬念钩子，让读者欲罢不能',
      逻辑补全: '检查并补全逻辑漏洞，增加因果链条，让情节更合理'
    }
    const instructions = input.dimensions.map((d) => dimensionMap[d] || d).join('；')
    const prompt = `你是小说润色专家。请按以下维度润色文本：${instructions}\n\n只输出润色后的文本，不要添加解释。\n\n原文：\n${input.text.slice(0, 20000)}`

    return this.ai.complete(input.providerId, input.model, prompt, {
      scene: '定向润色',
      maxTokens: Math.min(input.text.length * 1.5, 8000),
      temperature: 0.3
    })
  }

  list(projectId: string): AnalysisReport[] {
    return this.store.list<AnalysisReport>('analysisReports').filter((report) => report.projectId === projectId)
  }

  updateStepData(reportId: string, stepKey: AnalysisStepKey, data: unknown): AnalysisReport {
    return this.updateStep(reportId, stepKey, { data, status: 'done', error: '' })
  }

  applyStep(reportId: string, stepKey: AnalysisStepKey): AnalysisReport {
    const report = this.store.get<AnalysisReport>('analysisReports', reportId)
    if (!report) throw new Error('未找到解析报告')
    const step = report.steps.find((item) => item.key === stepKey)
    if (!step) throw new Error('未找到解析步骤')
    if (step.status === 'discarded') return report

    if (stepKey === 'characters') this.applyCharacters(report.projectId, step.data)
    if (stepKey === 'world') this.applyWorldRules(report.projectId, step.data)
    if (stepKey === 'plot') this.applyPlot(report.projectId, step.data)
    if (stepKey === 'style' || stepKey === 'starter') this.syncDerivedFields(report.id)
    return this.updateStep(reportId, stepKey, { status: 'applied' })
  }

  discardStep(reportId: string, stepKey: AnalysisStepKey): AnalysisReport {
    return this.updateStep(reportId, stepKey, { status: 'discarded' })
  }

  private applyCharacters(projectId: string, data: unknown): void {
    const items = asArray<Record<string, unknown>>((data as { characters?: unknown })?.characters ?? data)
    for (const item of items) {
      this.store.upsert<CharacterProfile>('characters', {
        projectId,
        name: text(item.name, '未命名人物'),
        basics: text(item.basics),
        personality: text(item.personality),
        habits: text(item.habits),
        catchphrases: text(item.catchphrases),
        relationships: text(item.relationships),
        timeline: text(item.timeline),
        secrets: text(item.secrets),
        samples: text(item.samples),
        locked: false,
        appearances: asArray<string>(item.appearances).map(String)
      } as CharacterProfile)
    }
  }

  private applyWorldRules(projectId: string, data: unknown): void {
    const root = data as { worldRules?: unknown; rules?: unknown }
    const items = asArray<Record<string, unknown>>(root?.worldRules ?? root?.rules ?? data)
    for (const item of items) {
      this.store.upsert<WorldRule>('worldRules', {
        projectId,
        category: text(item.category, '核心规则'),
        title: text(item.title, '未命名规则'),
        content: text(item.content),
        taboo: text(item.taboo),
        locked: false
      } as WorldRule)
    }
  }

  private applyPlot(projectId: string, data: unknown): void {
    const root = data as { outlineNodes?: unknown; outline?: unknown; foreshadowing?: unknown; clues?: unknown }
    const outline = asArray<Record<string, unknown>>(root?.outlineNodes ?? root?.outline)
    outline.forEach((item, index) => {
      this.store.upsert<OutlineNode>('outlineNodes', {
        projectId,
        lineType: ['main', 'side', 'character'].includes(String(item.lineType)) ? item.lineType : 'main',
        chapterNo: Number(item.chapterNo) || index + 1,
        title: text(item.title, `剧情节点 ${index + 1}`),
        goal: text(item.goal),
        hook: text(item.hook),
        twist: text(item.twist),
        sortOrder: Number(item.sortOrder) || index + 1
      } as OutlineNode)
    })
    const clues = asArray<Record<string, unknown>>(root?.foreshadowing ?? root?.clues)
    for (const item of clues) {
      this.store.upsert<Foreshadowing>('foreshadowing', {
        projectId,
        title: text(item.title, '未命名伏笔'),
        plantedChapter: text(item.plantedChapter),
        setupNotes: text(item.setupNotes),
        plannedRevealChapter: text(item.plannedRevealChapter),
        status: ['planned', 'planted', 'revealed', 'archived'].includes(String(item.status)) ? item.status : 'planned'
      } as Foreshadowing)
    }
  }

  private syncDerivedFields(reportId: string): AnalysisReport {
    const report = this.store.get<AnalysisReport>('analysisReports', reportId)!
    const style = report.steps.find((step) => step.key === 'style')?.data as { stylePrompt?: string; summary?: string } | undefined
    const starter = report.steps.find((step) => step.key === 'starter')?.data as { starterPack?: string; summary?: string } | undefined
    return this.store.upsert<AnalysisReport>('analysisReports', {
      ...report,
      stylePrompt: text(style?.stylePrompt, text(style?.summary)),
      starterPack: text(starter?.starterPack, text(starter?.summary))
    })
  }

  private updateStep(reportId: string, stepKey: AnalysisStepKey, patch: Partial<AnalysisStepResult>): AnalysisReport {
    const report = this.store.get<AnalysisReport>('analysisReports', reportId)
    if (!report) throw new Error('未找到解析报告')
    const steps = report.steps.map((step) =>
      step.key === stepKey ? { ...step, ...patch, updatedAt: new Date().toISOString() } : step
    )
    return this.store.upsert<AnalysisReport>('analysisReports', { ...report, steps })
  }
}

export function extractJson(raw: string): unknown {
  // 0. 清除 <think thinking>...</think thinking> 等思考标签
  const cleaned = raw.replace(/<think[^>]*>[\s\S]*?<\/think>/gi, '').trim()

  // 1. 尝试直接解析（模型严格遵循指令时）
  try {
    return JSON.parse(cleaned)
  } catch {
    // continue
  }

  // 2. 提取 markdown 代码块中的内容
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim()
  if (fenced) {
    try {
      return JSON.parse(fenced)
    } catch {
      // continue
    }
  }

  // 3. 从文本中提取最外层的 JSON 对象或数组（使用括号匹配）
  const source = fenced || cleaned

  // 尝试提取 JSON 对象
  const objResult = extractBalancedJson(source, '{', '}')
  if (objResult !== null) return objResult

  // 尝试提取 JSON 数组
  const arrResult = extractBalancedJson(source, '[', ']')
  if (arrResult !== null) return arrResult

  // 4. 尝试修复常见 JSON 错误后解析
  const repaired = tryRepairJson(source)
  if (repaired !== null) return repaired

  // 5. 最终降级：取第一个 { 和最后一个 } 之间的内容
  const firstBrace = source.indexOf('{')
  const lastBrace = source.lastIndexOf('}')
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const slice = source.slice(firstBrace, lastBrace + 1)
    try {
      return JSON.parse(slice)
    } catch {
      // 尝试修复后再解析
      const repairedSlice = tryRepairJson(slice)
      if (repairedSlice !== null) return repairedSlice
    }
  }
  const firstBracket = source.indexOf('[')
  const lastBracket = source.lastIndexOf(']')
  if (firstBracket >= 0 && lastBracket > firstBracket) {
    try {
      return JSON.parse(source.slice(firstBracket, lastBracket + 1))
    } catch {
      // continue
    }
  }

  throw new Error('AI 返回内容不是合法 JSON，请在界面中手动编辑后保存。')
}

/** 尝试修复常见的 JSON 格式错误 */
function tryRepairJson(text: string): unknown | null {
  // 找到第一个 { 或 [
  const objStart = text.indexOf('{')
  const arrStart = text.indexOf('[')
  let jsonCandidate = text

  if (objStart >= 0 && (arrStart < 0 || objStart < arrStart)) {
    jsonCandidate = text.slice(objStart)
  } else if (arrStart >= 0) {
    jsonCandidate = text.slice(arrStart)
  }

  // 修复1: 单引号 → 双引号
  let repaired = jsonCandidate.replace(/'/g, '"')

  // 修复2: trailing comma（对象和数组末尾多余的逗号）
  repaired = repaired.replace(/,\s*([}\]])/g, '$1')

  // 修复3: 截断的 JSON — 尝试补全
  repaired = tryCompleteTruncatedJson(repaired)

  try {
    return JSON.parse(repaired)
  } catch {
    return null
  }
}

/** 尝试补全截断的 JSON（常见于 max_tokens 不够时） */
function tryCompleteTruncatedJson(text: string): string {
  let depth = 0
  let inString = false
  let escape = false
  const stack = []

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (escape) { escape = false; continue }
    if (ch === '\\' && inString) { escape = true; continue }
    if (ch === '"') { inString = !inString; continue }
    if (inString) continue

    if (ch === '{') { depth++; stack.push('}') }
    else if (ch === '[') { depth++; stack.push(']') }
    else if (ch === '}') { depth--; stack.pop() }
    else if (ch === ']') { depth--; stack.pop() }
  }

  // 如果在字符串内被截断，先关闭字符串
  if (inString) {
    text += '"'
  }

  // 移除末尾可能的不完整 key:value
  // 找最后一个逗号或冒号，截断不完整的值
  const lastComma = text.lastIndexOf(',')
  const lastColon = text.lastIndexOf(':')

  // 如果最后一个冒号在最后一个逗号之后，说明有一个不完整的值
  if (lastColon > lastComma) {
    // 截断到冒号前（即上一个完整 key:value 之后）
    const truncatePos = text.lastIndexOf(',', lastColon)
    if (truncatePos > 0) {
      text = text.slice(0, truncatePos)
    }
  }

  // 补全未关闭的括号
  // 重新计算 depth
  depth = 0
  inString = false
  escape = false
  stack.length = 0

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (escape) { escape = false; continue }
    if (ch === '\\' && inString) { escape = true; continue }
    if (ch === '"') { inString = !inString; continue }
    if (inString) continue
    if (ch === '{') { depth++; stack.push('}') }
    else if (ch === '[') { depth++; stack.push(']') }
    else if (ch === '}') { depth--; stack.pop() }
    else if (ch === ']') { depth--; stack.pop() }
  }

  // 反向补全
  while (stack.length > 0) {
    text += stack.pop()
  }

  return text
}

/** 使用括号匹配提取完整 JSON，避免 lastIndexOf 截断嵌套结构 */
function extractBalancedJson(text: string, openChar: string, closeChar: string): unknown | null {
  const start = text.indexOf(openChar)
  if (start < 0) return null

  let depth = 0
  let inString = false
  let escape = false

  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (escape) {
      escape = false
      continue
    }
    if (ch === '\\' && inString) {
      escape = true
      continue
    }
    if (ch === '"') {
      inString = !inString
      continue
    }
    if (inString) continue

    if (ch === openChar) depth++
    else if (ch === closeChar) {
      depth--
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1))
        } catch {
          return null
        }
      }
    }
  }
  return null
}

export function buildPrompt(step: AnalysisStepKey, chapter: Chapter, report?: AnalysisReport): string {
  const source = chapter.content.slice(0, 18000)
  const common = `你是小说创作助手。重要：你的回复必须是且仅是一个合法的 JSON 对象，不要包含任何 Markdown 格式、代码块标记、解释文字或思考过程。直接输出 JSON，不要用 \`\`\`json\`\`\` 包裹。\n作品片段标题：${chapter.title}\n文本 token 估算：${estimateTokens(source)}\n作品片段：\n${source}`
  if (step === 'characters') {
    return `${common}\n\n任务：分析全部主要人物。输出格式：{"characters":[{"name":"","basics":"","personality":"","habits":"","catchphrases":"","relationships":"","timeline":"","secrets":"","samples":"","appearances":[""]}]}`
  }
  if (step === 'style') {
    return `${common}\n\n任务：拆解文风、叙事视角、节奏、句式、对话习惯，并生成续写可用的文风锁定 prompt。输出格式：{"summary":"","narrativeView":"","rhythm":"","stylePrompt":""}`
  }
  if (step === 'world') {
    return `${common}\n\n任务：提取世界观、力量体系、禁忌、地理、势力、时间规则。输出格式：{"worldRules":[{"category":"","title":"","content":"","taboo":""}]}`
  }
  if (step === 'plot') {
    return `${common}\n\n已知人物步骤：${JSON.stringify(report?.steps.find((item) => item.key === 'characters')?.data ?? {})}\n任务：梳理剧情节点和伏笔。输出格式：{"outlineNodes":[{"lineType":"main","chapterNo":1,"title":"","goal":"","hook":"","twist":"","sortOrder":1}],"foreshadowing":[{"title":"","plantedChapter":"","setupNotes":"","plannedRevealChapter":"","status":"planned"}]}`
  }
  return `${common}\n\n已知解析：${JSON.stringify(report?.steps.map((item) => ({ key: item.key, data: item.data })).slice(0, 4))}\n任务：生成续写启动包，包含前序核心剧情、当前节点状态、待解决冲突、下一章建议目标、必须遵守事项。输出格式：{"summary":"","starterPack":"","nextChapterGoal":"","mustFollow":[""]}`
}

function emptyStep(key: AnalysisStepKey, now: string): AnalysisStepResult {
  return { key, title: stepTitles[key], status: 'pending', rawOutput: '', data: undefined, error: '', updatedAt: now }
}

function summarize(value: string): string {
  return value.replace(/\s+/g, ' ').slice(0, 420)
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

function text(value: unknown, fallback = ''): string {
  if (Array.isArray(value)) return value.map(String).join('；')
  return value === undefined || value === null || value === '' ? fallback : String(value)
}
