export type EntityKind =
  | 'projects'
  | 'characters'
  | 'worldRules'
  | 'outlineNodes'
  | 'foreshadowing'
  | 'chapters'
  | 'providers'
  | 'modelBindings'
  | 'auditIssues'
  | 'callLogs'
  | 'memoryChunks'
  | 'analysisReports'
  | 'generationSessions'
  | 'styleSamples'
  | 'syncSuggestions'
  | 'customTemplates'
  | 'truthFiles'

export interface BaseEntity {
  id: string
  createdAt: string
  updatedAt: string
}

export interface Project extends BaseEntity {
  title: string
  genre: string
  synopsis: string
  status: 'drafting' | 'paused' | 'finished'
}

export interface CharacterProfile extends BaseEntity {
  projectId: string
  name: string
  basics: string
  personality: string
  habits: string
  catchphrases: string
  relationships: string
  timeline: string
  secrets: string
  samples: string
  locked: boolean
  appearances: string[]
}

export interface WorldRule extends BaseEntity {
  projectId: string
  category: string
  title: string
  content: string
  taboo: string
  locked: boolean
}

export interface OutlineNode extends BaseEntity {
  projectId: string
  lineType: 'main' | 'side' | 'character'
  chapterNo: number
  title: string
  goal: string
  hook: string
  twist: string
  sortOrder: number
}

export interface Foreshadowing extends BaseEntity {
  projectId: string
  title: string
  plantedChapter: string
  setupNotes: string
  plannedRevealChapter: string
  status: 'planned' | 'planted' | 'revealed' | 'archived'
}

export interface Chapter extends BaseEntity {
  projectId: string
  chapterNo: number
  title: string
  goal: string
  content: string
  versions: Array<{ at: string; content: string; source: string }>
  generationSource: string
}

export interface AIProvider extends BaseEntity {
  name: string
  type: 'openai-compatible' | 'ollama' | 'vllm' | 'claude' | 'custom'
  baseUrl: string
  apiKeyCipher?: string
  defaultModel: string
  headersJson: string
  paramsJson: string
  enabled: boolean
}

export interface AIModelBinding extends BaseEntity {
  scene: string
  providerId: string
  model: string
}

export interface AuditIssue extends BaseEntity {
  projectId: string
  targetKind: 'prompt' | 'chapter' | 'asset'
  targetId: string
  type: 'content_safety' | 'copyright' | 'ooc' | 'world_rule' | 'timeline' | 'foreshadowing'
  severity: 'block' | 'warn' | 'info'
  message: string
  suggestion: string
}

export interface CallLog extends BaseEntity {
  providerId: string
  model: string
  scene: string
  tokenEstimate: number
  promptSummary: string
  responseSummary: string
  blocked: boolean
}

export interface MemoryChunk extends BaseEntity {
  projectId: string
  sourceKind: string
  sourceId: string
  text: string
  keywords: string[]
}

export type AnalysisStepKey = 'characters' | 'style' | 'world' | 'plot' | 'starter'

export interface AnalysisStepResult {
  key: AnalysisStepKey
  title: string
  status: 'pending' | 'running' | 'done' | 'failed' | 'applied' | 'discarded'
  rawOutput: string
  data: unknown
  error: string
  updatedAt: string
}

export interface AnalysisReport extends BaseEntity {
  projectId: string
  chapterId: string
  sourceTitle: string
  sourceSummary: string
  stylePrompt: string
  starterPack: string
  providerId: string
  model: string
  status: 'running' | 'done' | 'failed'
  steps: AnalysisStepResult[]
}

export interface GenerateRequest {
  projectId: string
  scene: '续写章节' | '片段生成' | '纯对话' | '环境描写' | '心理活动' | '润色'
  providerId: string
  model: string
  instruction: string
  chapterGoal: string
  maxTokens: number
  variants: number
  /** 章节类型：开篇/爽点/过渡/悬念/自定义 */
  chapterType?: 'opening' | 'climax' | 'transition' | 'suspense' | 'custom'
  /** 情绪基调 */
  emotionTone?: string
  /** 叙事视角 */
  narrativeView?: string
  /** 爽点/反转密度 1-10 */
  paceDensity?: number
  /** 强制生成指令 */
  forcedInstructions?: string[]
  /** 禁止生成指令 */
  forbiddenInstructions?: string[]
  /** 去 AI 味模式 */
  deAiMode?: boolean
  /** 文风参考样本文本 */
  styleSampleText?: string
}

export interface GenerateResult {
  variants: string[]
  issues: AuditIssue[]
  prompt: string
  blocked: boolean
}

export interface ContextPreview {
  stylePrompt: string
  starterPack: string
  lockedCharacters: CharacterProfile[]
  lockedWorldRules: WorldRule[]
  unresolvedForeshadowing: Foreshadowing[]
  recentChapters: Array<{ id: string; title: string; summary: string }>
  memoryChunks: MemoryChunk[]
  rawPrompt: string
}

export interface ImportResult {
  title: string
  text: string
  notice: string
}

export interface AppStatus {
  userDataPath: string
  databasePath: string
  chroma: { enabled: boolean; status: string; port?: number }
}

/** 分步生成阶段 */
export type GenerationPhase = 'outline_confirm' | 'plot_decompose' | 'draft_generate' | 'polish_optimize' | 'completed'

/** 分步生成会话 */
export interface GenerationSession extends BaseEntity {
  projectId: string
  phase: GenerationPhase
  outline: string
  plotBreakdown: string
  draftContent: string
  polishedContent: string
  config: {
    providerId: string
    model: string
    chapterType: 'opening' | 'climax' | 'transition' | 'suspense' | 'custom'
    emotionTone: string
    narrativeView: string
    paceDensity: number
    forcedInstructions: string[]
    forbiddenInstructions: string[]
    deAiMode: boolean
    styleSampleId?: string
    maxTokens: number
  }
}

/** 文风参考样本 */
export interface StyleSample extends BaseEntity {
  projectId: string
  title: string
  text: string
  source: string
}

/** 内容同步建议类型 */
export type SyncSuggestionType = 'new_character' | 'foreshadowing_update' | 'world_rule_match' | 'timeline_event'

/** 内容同步建议 */
export interface SyncSuggestion extends BaseEntity {
  projectId: string
  chapterId: string
  type: SyncSuggestionType
  description: string
  data: Record<string, unknown>
  status: 'pending' | 'applied' | 'dismissed'
}

/** 自定义接口模板 */
export interface CustomTemplate extends BaseEntity {
  projectId: string
  name: string
  baseUrl: string
  headersJson: string
  /** 请求体模板，使用 {{prompt}}, {{maxTokens}}, {{temperature}} 占位符 */
  bodyTemplate: string
  /** 响应路径，如 data.choices.0.message.content */
  responsePath: string
  defaultModel: string
}

export type TruthFileKind =
  | 'current_state'
  | 'particle_ledger'
  | 'pending_hooks'
  | 'chapter_summaries'
  | 'subplot_board'
  | 'emotional_arcs'
  | 'character_matrix'

export const TRUTH_FILE_META: Record<TruthFileKind, { label: string; description: string; icon: string }> = {
  current_state: { label: '当前状态', description: '角色位置、关系、已知信息、活跃冲突', icon: 'MapPin' },
  particle_ledger: { label: '资源账本', description: '物品、金钱、修为等级的数量追踪', icon: 'Coins' },
  pending_hooks: { label: '未闭合伏笔', description: '伏笔生命周期追踪：计划→已埋→进展中→已回收', icon: 'Link' },
  chapter_summaries: { label: '章节摘要', description: '各章1-2句话关键情节压缩', icon: 'BookOpen' },
  subplot_board: { label: '支线进度', description: '主线/副线/人物线 A/B/C 进度追踪', icon: 'GitBranch' },
  emotional_arcs: { label: '情感弧线', description: '按角色按章节追踪情感变化', icon: 'Heart' },
  character_matrix: { label: '角色矩阵', description: '角色交互矩阵与信息边界', icon: 'Users' }
}

export interface TruthFile extends BaseEntity {
  projectId: string
  kind: TruthFileKind
  content: string
  generatedAt: string
  sourceChapters: string[]
  autoGenerated: boolean
}
