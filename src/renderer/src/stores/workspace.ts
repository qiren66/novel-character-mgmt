import { defineStore } from 'pinia'
import type {
  AIProvider,
  AnalysisReport,
  AnalysisStepKey,
  ContextPreview,
  AuditIssue,
  CharacterProfile,
  Chapter,
  Foreshadowing,
  GenerateResult,
  OutlineNode,
  Project,
  TruthFile,
  TruthFileKind,
  WorldRule
} from '@shared/types'

type Tab = 'write' | 'analysis' | 'characters' | 'world' | 'outline' | 'foreshadowing' | 'ai' | 'audit' | 'truth'

export const useWorkspaceStore = defineStore('workspace', {
  state: () => ({
    status: undefined as unknown,
    activeTab: 'write' as Tab,
    projects: [] as Project[],
    activeProjectId: '',
    characters: [] as CharacterProfile[],
    worldRules: [] as WorldRule[],
    outlineNodes: [] as OutlineNode[],
    foreshadowing: [] as Foreshadowing[],
    chapters: [] as Chapter[],
    providers: [] as AIProvider[],
    analysisReports: [] as AnalysisReport[],
    truthFiles: [] as TruthFile[],
    issues: [] as AuditIssue[],
    lastGenerate: undefined as GenerateResult | undefined,
    contextPreview: undefined as ContextPreview | undefined,
    busy: false,
    toast: ''
  }),
  getters: {
    activeProject(state): Project | undefined {
      return state.projects.find((item) => item.id === state.activeProjectId)
    },
    activeProvider(state): AIProvider | undefined {
      return state.providers.find((item) => item.enabled)
    }
  },
  actions: {
    async boot() {
      this.status = await window.novelAPI.status()
      await this.refreshAll()
      if (!this.projects[0]) {
        const project = await window.novelAPI.projects.create({
          title: '未命名长篇小说',
          genre: '玄幻 / 都市 / 悬疑',
          synopsis: '在这里记录作品核心卖点、主角目标和当前创作方向。'
        })
        this.activeProjectId = project.id
        await this.refreshAll()
      } else {
        this.activeProjectId = this.projects[0].id
        await this.refreshAnalysis()
      }
      // 自动注入预设 Key（如果 pending-keys 存在于 localStorage）
      const pendingKeys = localStorage.getItem('pending-api-keys')
      if (pendingKeys) {
        try {
          const keys = JSON.parse(pendingKeys) as Record<string, string>
          for (const [name, key] of Object.entries(keys)) {
            await window.novelAPI.projects.injectKey({ providerName: name, apiKey: key })
          }
          localStorage.removeItem('pending-api-keys')
          await this.refreshAll()
        } catch { /* ignore */ }
      }
    },
    async refreshAll() {
      const [projects, characters, worldRules, outlineNodes, foreshadowing, chapters, providers] = await Promise.all([
        window.novelAPI.projects.list(),
        window.novelAPI.entity.list('characters'),
        window.novelAPI.entity.list('worldRules'),
        window.novelAPI.entity.list('outlineNodes'),
        window.novelAPI.entity.list('foreshadowing'),
        window.novelAPI.entity.list('chapters'),
        window.novelAPI.entity.list('providers')
      ])
      this.projects = projects
      this.characters = characters
      this.worldRules = worldRules
      this.outlineNodes = outlineNodes
      this.foreshadowing = foreshadowing
      this.chapters = chapters
      this.providers = providers
      this.analysisReports = this.activeProjectId ? await window.novelAPI.analysis.list(this.activeProjectId) : []
      this.truthFiles = this.activeProjectId ? await window.novelAPI.truthFiles.list(this.activeProjectId) : []
    },
    async save(kind: string, data: Record<string, unknown>) {
      const saved = await window.novelAPI.entity.upsert(kind, { projectId: this.activeProjectId, ...data })
      await this.refreshAll()
      this.toast = '已保存'
      return saved
    },
    async remove(kind: string, id: string) {
      await window.novelAPI.entity.remove(kind, id)
      await this.refreshAll()
      this.toast = '已删除'
    },
    async saveChapter(data: Partial<Chapter>) {
      const saved = await window.novelAPI.chapters.save({
        projectId: this.activeProjectId,
        chapterNo: this.chapters.length + 1,
        title: '新章节',
        goal: '',
        content: '',
        generationSource: 'manual',
        ...data
      })
      await this.refreshAll()
      this.toast = '章节已保存并自动备份'
      return saved
    },
    async generate(payload: {
      providerId: string; model: string; instruction: string; chapterGoal: string
      maxTokens: number; variants: number
      chapterType?: 'opening' | 'climax' | 'transition' | 'suspense' | 'custom'
      emotionTone?: string; narrativeView?: string; paceDensity?: number
      forcedInstructions?: string[]; forbiddenInstructions?: string[]
      deAiMode?: boolean; styleSampleText?: string
    }) {
      this.busy = true
      try {
        const result = await window.novelAPI.ai.generate({
          projectId: this.activeProjectId,
          scene: '续写章节',
          ...payload
        })
        this.lastGenerate = result
        this.issues = result.issues
      } finally {
        this.busy = false
      }
    },
    async loadContextPreview(payload: { instruction: string; chapterGoal: string }) {
      this.contextPreview = await window.novelAPI.ai.contextPreview({ projectId: this.activeProjectId, ...payload })
    },
    async audit(text: string, scope: 'chapter' | 'fullbook' = 'chapter') {
      this.issues = await window.novelAPI.audit.scan({ projectId: this.activeProjectId, text, scope })
      this.activeTab = 'audit'
    },
    async importFile() {
      const result = await window.novelAPI.import.file()
      if (!result) return
      const chapter = await this.saveChapter({
        title: result.title,
        goal: '导入文本预解析起点',
        content: result.text,
        generationSource: 'import'
      })
      await window.novelAPI.memory.index({ projectId: this.activeProjectId, sourceKind: 'chapter', sourceId: chapter.id, text: result.text })
      this.toast = result.notice
    },
    async refreshAnalysis() {
      this.analysisReports = this.activeProjectId ? await window.novelAPI.analysis.list(this.activeProjectId) : []
    },
    async startAnalysis(payload: { chapterId: string; providerId: string; model: string }) {
      this.busy = true
      try {
        const report = await window.novelAPI.analysis.start({ projectId: this.activeProjectId, ...payload })
        await this.refreshAll()
        this.activeTab = 'analysis'
        return report
      } finally {
        this.busy = false
      }
    },
    async applyAnalysisStep(reportId: string, step: AnalysisStepKey) {
      await window.novelAPI.analysis.applyStep({ reportId, step })
      await this.refreshAll()
    },
    async discardAnalysisStep(reportId: string, step: AnalysisStepKey) {
      await window.novelAPI.analysis.discardStep({ reportId, step })
      await this.refreshAnalysis()
    },
    async updateAnalysisStep(reportId: string, step: AnalysisStepKey, data: unknown) {
      await window.novelAPI.analysis.updateStep({ reportId, step, data })
      await this.refreshAnalysis()
    },
    async refreshTruthFiles() {
      this.truthFiles = this.activeProjectId
        ? await window.novelAPI.truthFiles.list(this.activeProjectId)
        : []
    },
    async saveTruthFile(kind: TruthFileKind, content: string) {
      await window.novelAPI.truthFiles.upsert({ projectId: this.activeProjectId, kind, content })
      await this.refreshTruthFiles()
      this.toast = '真相文件已保存'
    }
  }
})
