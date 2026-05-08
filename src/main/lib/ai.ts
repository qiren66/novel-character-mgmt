import type {
  AIProvider,
  AnalysisReport,
  CharacterProfile,
  Chapter,
  ContextPreview,
  Foreshadowing,
  GenerateRequest,
  GenerateResult,
  TruthFile,
  WorldRule
} from '@shared/types'
import { auditText, consistencyAudit, estimateTokens } from './audit'
import type { MemoryService } from './memory'
import type { SecureStore } from './store'

export class AIService {
  constructor(
    private readonly store: SecureStore,
    private readonly memory: MemoryService
  ) {}

  async test(providerId: string, model: string): Promise<{ ok: boolean; message: string }> {
    const provider = this.store.get<AIProvider>('providers', providerId)
    if (!provider) return { ok: false, message: '未找到模型供应商配置。' }
    try {
      const response = await fetch(`${provider.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: this.headers(provider),
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: '请回复：连接成功' }],
          max_tokens: 16,
          temperature: 0.1
        })
      })
      return { ok: response.ok, message: response.ok ? '连接成功' : `连接失败：HTTP ${response.status}` }
    } catch (error) {
      return { ok: false, message: `连接失败：${String(error)}` }
    }
  }

  async generate(input: GenerateRequest): Promise<GenerateResult> {
    const provider = this.store.get<AIProvider>('providers', input.providerId)
    if (!provider) throw new Error('未找到模型供应商配置')
    const context = this.buildContext(input)
    const controlLines = this.buildControlPrompt(input)
    const prompt = `${context}\n\n【本次任务】\n场景：${input.scene}${controlLines}\n章节目标：${input.chapterGoal}\n用户指令：${input.instruction}\n请输出小说创作内容，并严格遵守锁定设定、世界观规则、内容安全和版权合规。`
    const preIssues = auditText(prompt)
    if (preIssues.some((item) => item.severity === 'block')) {
      this.logCall(provider.id, input.model, input.scene, prompt, '已被前置审核拦截', true)
      return { variants: [], issues: preIssues, prompt, blocked: true }
    }
    if (estimateTokens(prompt) + input.maxTokens > 1000000) {
      preIssues.push({
        ...preIssues[0],
        id: crypto.randomUUID(),
        severity: 'warn',
        type: 'content_safety',
        message: '本次请求 token 消耗较大，建议缩短上下文或降低生成长度。',
        suggestion: '开启二次确认后再提交。'
      })
    }

    const variants: string[] = []
    for (let i = 0; i < input.variants; i++) {
      variants.push(await this.callProvider(provider, input.model, prompt, input.maxTokens, i))
    }
    const postIssues = variants.flatMap((text) =>
      auditText(text).concat(
        consistencyAudit(
          text,
          this.store.list<CharacterProfile>('characters').filter((item) => item.projectId === input.projectId),
          this.store.list<WorldRule>('worldRules').filter((item) => item.projectId === input.projectId),
          this.store.list<Foreshadowing>('foreshadowing').filter((item) => item.projectId === input.projectId)
        )
      )
    )
    this.logCall(input.providerId, input.model, input.scene, prompt, variants.join('\n---\n'), false)
    return { variants, issues: preIssues.concat(postIssues), prompt, blocked: false }
  }

  /** 根据增强控制参数构建附加 prompt 片段 */
  private buildControlPrompt(input: GenerateRequest): string {
    const lines: string[] = []
    if (input.chapterType) {
      const typeMap: Record<string, string> = { opening: '开篇', climax: '爽点高潮', transition: '过渡衔接', suspense: '悬念收尾', custom: '自定义' }
      lines.push(`章节类型：${typeMap[input.chapterType] || input.chapterType}`)
    }
    if (input.emotionTone) lines.push(`情绪基调：${input.emotionTone}`)
    if (input.narrativeView) lines.push(`叙事视角：${input.narrativeView}`)
    if (input.paceDensity) lines.push(`爽点/反转密度：${input.paceDensity}/10（越高越密集）`)
    if (input.forcedInstructions?.length) lines.push(`强制生成指令：${input.forcedInstructions.join('；')}`)
    if (input.forbiddenInstructions?.length) lines.push(`禁止生成指令：${input.forbiddenInstructions.join('；')}`)
    if (input.deAiMode) lines.push('去AI味模式：请避免常见的AI腔调，包括但不限于——过度使用比喻排比、空洞形容词、不自然的信息密集、机械式开头结尾、缺少留白和潜台词。使用更接近人类作家的质朴、节奏分明、有呼吸感的写法。')
    if (input.styleSampleText) lines.push(`【文风参考样本】\n${input.styleSampleText.slice(0, 3000)}`)
    return lines.length ? '\n' + lines.join('\n') : ''
  }

  async complete(providerId: string, model: string, prompt: string, options: { scene: string; maxTokens?: number; temperature?: number }): Promise<string> {
    const provider = this.store.get<AIProvider>('providers', providerId)
    if (!provider) throw new Error('未找到模型供应商配置')
    const issues = auditText(prompt)
    if (issues.some((item) => item.severity === 'block')) {
      this.logCall(provider.id, model, options.scene, prompt, '已被前置审核拦截', true)
      throw new Error('请求被本地内容安全审核拦截')
    }
    const response = await this.callProvider(provider, model, prompt, options.maxTokens || 2600, 0, options.temperature)
    this.logCall(provider.id, model, options.scene, prompt, response, false)
    return response
  }

  buildContext(input: Pick<GenerateRequest, 'projectId' | 'instruction' | 'chapterGoal'>): string {
    const preview = this.contextPreview(input)
    return preview.rawPrompt
  }

  contextPreview(input: Pick<GenerateRequest, 'projectId' | 'instruction' | 'chapterGoal'>): ContextPreview {
    const characters = this.store.list<CharacterProfile>('characters').filter((item) => item.projectId === input.projectId && item.locked)
    const worldRules = this.store.list<WorldRule>('worldRules').filter((item) => item.projectId === input.projectId && item.locked)
    const clues = this.store.list<Foreshadowing>('foreshadowing').filter((item) => item.projectId === input.projectId && item.status !== 'revealed')
    const memory = this.memory.search(input.projectId, `${input.chapterGoal}\n${input.instruction}`, 5)
    const latestReport = this.store
      .list<AnalysisReport>('analysisReports')
      .filter((item) => item.projectId === input.projectId && item.status !== 'failed')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
    const recentChapters = this.store
      .list<Chapter>('chapters')
      .filter((item) => item.projectId === input.projectId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 3)

    const truthFiles = this.store.list<TruthFile>('truthFiles').filter((f) => f.projectId === input.projectId)
    const currentState = truthFiles.find((f) => f.kind === 'current_state')
    const pendingHooks = truthFiles.find((f) => f.kind === 'pending_hooks')
    const chapterSummaries = truthFiles.find((f) => f.kind === 'chapter_summaries')

    const sections: string[] = []

    sections.push('【预解析文风锁定】')
    sections.push(latestReport?.stylePrompt || '暂无')

    sections.push('【续写启动包】')
    sections.push(latestReport?.starterPack || '暂无')

    if (currentState) {
      sections.push('【当前故事状态（真相文件）】')
      sections.push(currentState.content)
    } else {
      sections.push('【锁定人物档案】')
      sections.push(characters.map((item) => `${item.name}：性格=${item.personality}; 习惯=${item.habits}; 口头禅=${item.catchphrases}; 秘密/伏笔=${item.secrets}`).join('\n') || '暂无')
      sections.push('【锁定世界观规则】')
      sections.push(worldRules.map((item) => `${item.category}/${item.title}：${item.content}; 禁忌=${item.taboo}`).join('\n') || '暂无')
    }

    if (pendingHooks) {
      sections.push('【未闭合伏笔（真相文件）】')
      sections.push(pendingHooks.content)
    } else {
      sections.push('【未回收伏笔】')
      sections.push(clues.map((item) => `${item.title}：${item.setupNotes}，计划回收=${item.plannedRevealChapter}`).join('\n') || '暂无')
    }

    if (chapterSummaries) {
      sections.push('【章节摘要（真相文件）】')
      sections.push(chapterSummaries.content)
    } else {
      sections.push('【最近章节摘要】')
      sections.push(recentChapters.map((item) => `${item.title}：${item.content.replace(/\s+/g, ' ').slice(0, 500)}`).join('\n') || '暂无')
    }

    sections.push('【长文记忆检索】')
    sections.push(memory.map((item) => item.text).join('\n---\n') || '暂无')

    const rawPrompt = sections.join('\n')

    return {
      stylePrompt: latestReport?.stylePrompt || '',
      starterPack: latestReport?.starterPack || '',
      lockedCharacters: characters,
      lockedWorldRules: worldRules,
      unresolvedForeshadowing: clues,
      recentChapters: recentChapters.map((item) => ({ id: item.id, title: item.title, summary: item.content.replace(/\s+/g, ' ').slice(0, 500) })),
      memoryChunks: memory,
      rawPrompt
    }
  }

  private async callProvider(provider: AIProvider, model: string, prompt: string, maxTokens: number, seed: number, temperature?: number): Promise<string> {
    try {
      const response = await fetch(`${provider.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: this.headers(provider),
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: '你是辅助小说创作工具，只提供合规、原创、可编辑的创作建议。' },
            { role: 'user', content: prompt }
          ],
          max_tokens: maxTokens,
          temperature: temperature ?? 0.72 + seed * 0.08
        })
      })
      if (!response.ok) {
        let errorMsg = `AI 调用失败：HTTP ${response.status}`
        try {
          const errorBody = await response.json() as { error?: { message?: string; type?: string } }
          if (errorBody.error) {
            const msg = errorBody.error.message || ''
            if (msg.includes('context_length_exceeded') || msg.includes('maximum context length') || msg.includes('too long')) {
              errorMsg = `文本超出模型上下文窗口限制，请尝试缩短文本或更换更大上下文的模型。原始错误：${msg}`
            } else {
              errorMsg = `AI 调用失败：${msg}`
            }
          }
        } catch { /* ignore json parse error */ }
        return errorMsg
      }
      const json = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
      return json.choices?.[0]?.message?.content || 'AI 未返回正文内容。'
    } catch (error) {
      return `AI 调用失败：${String(error)}`
    }
  }

  private headers(provider: AIProvider): Record<string, string> {
    let headers: Record<string, string> = {}
    try {
      headers = JSON.parse(provider.headersJson || '{}') as Record<string, string>
    } catch {
      headers = {}
    }
    const apiKey = this.store.decryptSecret(provider.apiKeyCipher)
    return {
      'content-type': 'application/json',
      ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
      ...headers
    }
  }

  private logCall(providerId: string, model: string, scene: string, prompt: string, response: string, blocked: boolean): void {
    this.store.upsert('callLogs', {
      providerId,
      model,
      scene,
      tokenEstimate: estimateTokens(prompt) + estimateTokens(response),
      promptSummary: prompt.slice(0, 300),
      responseSummary: response.slice(0, 300),
      blocked
    } as Record<string, unknown>)
  }
}
