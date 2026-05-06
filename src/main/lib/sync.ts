import type { CharacterProfile, Foreshadowing, SyncSuggestion, WorldRule } from '@shared/types'
import type { AIService } from './ai'
import type { SecureStore } from './store'
import type { TruthFileManager } from './truth-files'

/**
 * 内容自动同步服务
 * AI 生成内容保存时，后置分析提取变更建议，用户确认后写入资产库
 */
export class SyncService {
  constructor(
    private readonly store: SecureStore,
    private readonly ai: AIService,
    private readonly truthFiles?: TruthFileManager
  ) {}

  /**
   * 分析保存的章节内容，提取可能的资产变更建议
   */
  async analyzeChapter(projectId: string, chapterContent: string, providerId: string, model: string): Promise<SyncSuggestion[]> {
    if (!chapterContent || chapterContent.length < 100) return []

    const existingCharacters = this.store.list<CharacterProfile>('characters').filter((c) => c.projectId === projectId)
    const existingWorldRules = this.store.list<WorldRule>('worldRules').filter((w) => w.projectId === projectId)
    const existingForeshadowing = this.store.list<Foreshadowing>('foreshadowing').filter((f) => f.projectId === projectId)

    const prompt = `你是小说创作助手。请分析以下章节内容，提取可能需要更新到创作资产库的信息。

已有人物：${existingCharacters.map((c) => c.name).join('、') || '暂无'}
已有世界观规则：${existingWorldRules.map((w) => w.title).join('、') || '暂无'}
已有伏笔：${existingForeshadowing.map((f) => f.title).join('、') || '暂无'}

章节内容：
${chapterContent.slice(0, 8000)}

请输出合法 JSON，格式如下：
{
  "newCharacters": [{"name":"人物名","reason":"出现原因和简要描述"}],
  "foreshadowingUpdates": [{"title":"伏笔名","action":"planted|revealed","reason":"原因"}],
  "worldRuleMatches": [{"title":"规则名","reason":"涉及原因"}]
}

只输出真正需要新增或更新的内容，不要输出已存在的且无变化的内容。如果无变更，输出空数组。`

    try {
      const response = await this.ai.complete(providerId, model, prompt, {
        scene: '内容同步分析',
        maxTokens: 2000,
        temperature: 0.2
      })

      const data = extractJson(response)
      const suggestions = this.createSuggestions(projectId, '', data)

      if (this.truthFiles) {
        this.truthFiles.autoRefreshAfterSave(projectId, '', providerId, model).catch(() => {})
      }

      return suggestions
    } catch {
      return []
    }
  }

  /**
   * 将分析结果转为 SyncSuggestion 实体
   */
  private createSuggestions(projectId: string, chapterId: string, data: Record<string, unknown>): SyncSuggestion[] {
    const suggestions: SyncSuggestion[] = []

    const newChars = Array.isArray(data.newCharacters) ? data.newCharacters : []
    for (const char of newChars) {
      if (typeof char === 'object' && char !== null && 'name' in char) {
        suggestions.push(this.store.upsert<SyncSuggestion>('syncSuggestions', {
          projectId,
          chapterId,
          type: 'new_character',
          description: `发现新出场人物：${String(char.name)}。${String(char.reason || '')}`,
          data: { name: String(char.name), reason: String(char.reason || '') },
          status: 'pending'
        } as SyncSuggestion))
      }
    }

    const foreshadowUpdates = Array.isArray(data.foreshadowingUpdates) ? data.foreshadowingUpdates : []
    for (const update of foreshadowUpdates) {
      if (typeof update === 'object' && update !== null && 'title' in update) {
        suggestions.push(this.store.upsert<SyncSuggestion>('syncSuggestions', {
          projectId,
          chapterId,
          type: 'foreshadowing_update',
          description: `伏笔状态更新：${String(update.title)} → ${String(update.action)}。${String(update.reason || '')}`,
          data: { title: String(update.title), action: String(update.action), reason: String(update.reason || '') },
          status: 'pending'
        } as SyncSuggestion))
      }
    }

    const worldMatches = Array.isArray(data.worldRuleMatches) ? data.worldRuleMatches : []
    for (const match of worldMatches) {
      if (typeof match === 'object' && match !== null && 'title' in match) {
        suggestions.push(this.store.upsert<SyncSuggestion>('syncSuggestions', {
          projectId,
          chapterId,
          type: 'world_rule_match',
          description: `涉及世界观规则：${String(match.title)}。${String(match.reason || '')}`,
          data: { title: String(match.title), reason: String(match.reason || '') },
          status: 'pending'
        } as SyncSuggestion))
      }
    }

    return suggestions
  }

  /**
   * 应用建议：将确认的建议写入对应资产库
   */
  async applySuggestion(suggestionId: string): Promise<void> {
    const suggestion = this.store.get<SyncSuggestion>('syncSuggestions', suggestionId)
    if (!suggestion || suggestion.status !== 'pending') return

    const data = suggestion.data

    if (suggestion.type === 'new_character') {
      this.store.upsert<CharacterProfile>('characters', {
        projectId: suggestion.projectId,
        name: String(data.name || '未命名人物'),
        basics: String(data.reason || ''),
        personality: '',
        habits: '',
        catchphrases: '',
        relationships: '',
        timeline: '',
        secrets: '',
        samples: '',
        locked: false,
        appearances: []
      } as CharacterProfile)
    }

    if (suggestion.type === 'foreshadowing_update') {
      const existing = this.store.list<Foreshadowing>('foreshadowing').find(
        (f) => f.projectId === suggestion.projectId && f.title === data.title
      )
      if (existing) {
        this.store.upsert<Foreshadowing>('foreshadowing', {
          ...existing,
          status: data.action === 'revealed' ? 'revealed' : 'planted'
        })
      }
    }

    this.store.upsert<SyncSuggestion>('syncSuggestions', { ...suggestion, status: 'applied' })
  }

  /**
   * 忽略建议
   */
  dismissSuggestion(suggestionId: string): void {
    const suggestion = this.store.get<SyncSuggestion>('syncSuggestions', suggestionId)
    if (!suggestion) return
    this.store.upsert<SyncSuggestion>('syncSuggestions', { ...suggestion, status: 'dismissed' })
  }

  /**
   * 获取项目下的待处理建议
   */
  listPending(projectId: string): SyncSuggestion[] {
    return this.store.list<SyncSuggestion>('syncSuggestions').filter(
      (s) => s.projectId === projectId && s.status === 'pending'
    )
  }
}

function extractJson(raw: string): Record<string, unknown> {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]
  const source = fenced || raw
  try {
    return JSON.parse(source) as Record<string, unknown>
  } catch {
    const start = Math.min(source.indexOf('{'), source.indexOf('['))
    const end = Math.max(source.lastIndexOf('}'), source.lastIndexOf(']'))
    if (start >= 0 && end > start) return JSON.parse(source.slice(start, end + 1))
    return {}
  }
}
