import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import { z } from 'zod'
import { writeFileSync } from 'node:fs'
import { is } from '@electron-toolkit/utils'
import { AIService } from './lib/ai'
import { AnalysisService } from './lib/analysis'
import { auditText, consistencyAudit, fullBookAudit } from './lib/audit'
import { importTextFile } from './lib/importer'
import { MemoryService } from './lib/memory'
import { SecureStore } from './lib/store'
import { SyncService } from './lib/sync'
import { TruthFileManager } from './lib/truth-files'
import {
  analysisStartSchema,
  analysisStepSchema,
  analysisUpdateStepSchema,
  contextPreviewSchema,
  createProjectSchema,
  entityPayloadSchema,
  generateSchema,
  idSchema,
  providerTestSchema,
  truthFileRefreshSchema,
  truthFileUpsertSchema,
  truthFileKindSchema
} from '@shared/schemas'
import type { CharacterProfile, Chapter, Foreshadowing, OutlineNode, WorldRule } from '@shared/types'

let store: SecureStore
let memory: MemoryService
let ai: AIService
let analysis: AnalysisService
let sync: SyncService
let truthFiles: TruthFileManager

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1180,
    minHeight: 760,
    title: 'AI小说创作助手',
    backgroundColor: '#f5f2ea',
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (is.dev && process.env.ELECTRON_RENDERER_URL) mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  else mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
}

function registerIpc(): void {
  ipcMain.handle('app:status', () => ({
    userDataPath: app.getPath('userData'),
    databasePath: store.dbPath,
    chroma: memory.getStatus()
  }))

  ipcMain.handle('projects:create', (_event, payload) => store.createProject(createProjectSchema.parse(payload)))
  ipcMain.handle('projects:list', () => store.list('projects'))
  ipcMain.handle('providers:injectKey', (_event, payload) => {
    const p = z.object({ providerName: z.string().min(1), apiKey: z.string().min(1) }).parse(payload)
    const providers = store.list<import('@shared/types').AIProvider>('providers')
    const provider = providers.find((pv) => pv.name === p.providerName)
    if (!provider) return { ok: false, error: '未找到供应商' }
    if (provider.apiKeyCipher) return { ok: false, error: '该供应商已有 Key' }
    store.upsert('providers', { ...provider, apiKeyCipher: store.encryptSecret(p.apiKey) })
    return { ok: true }
  })
  ipcMain.handle('projects:export', async () => {
    const result = await dialog.showSaveDialog({ filters: [{ name: 'JSON', extensions: ['json'] }], defaultPath: 'ai-novel-export.json' })
    if (result.canceled || !result.filePath) return { ok: false }
    writeFileSync(result.filePath, JSON.stringify(store.exportAll(), null, 2), 'utf8')
    return { ok: true, filePath: result.filePath }
  })
  ipcMain.handle('projects:deleteAll', () => {
    store.deleteAll()
    return { ok: true }
  })

  ipcMain.handle('entity:list', (_event, kind) => store.list(entityPayloadSchema.shape.kind.parse(kind) as never))
  ipcMain.handle('entity:upsert', (_event, payload) => {
    const parsed = entityPayloadSchema.parse(payload)
    if ('apiKeyPlain' in parsed.data) {
      const data = { ...parsed.data } as Record<string, unknown>
      data.apiKeyCipher = store.encryptSecret(String(data.apiKeyPlain || ''))
      delete data.apiKeyPlain
      return store.upsert(parsed.kind as never, data)
    }
    return store.upsert(parsed.kind as never, parsed.data)
  })
  ipcMain.handle('entity:remove', (_event, payload) => {
    const parsed = z.object({ kind: z.string().min(1), id: idSchema }).parse(payload)
    store.remove(parsed.kind as never, parsed.id)
    return { ok: true }
  })

  ipcMain.handle('memory:index', (_event, payload) => memory.index(payload.projectId, payload.sourceKind, payload.sourceId, payload.text))
  ipcMain.handle('memory:search', (_event, payload) => memory.search(payload.projectId, payload.query, payload.limit))

  ipcMain.handle('ai:test', (_event, payload) => {
    const parsed = providerTestSchema.parse(payload)
    return ai.test(parsed.providerId, parsed.model)
  })
  ipcMain.handle('ai:generate', async (_event, payload) => ai.generate(generateSchema.parse(payload)))
  ipcMain.handle('ai:contextPreview', (_event, payload) => ai.contextPreview(contextPreviewSchema.parse(payload)))

  ipcMain.handle('analysis:start', (_event, payload) => analysis.start(analysisStartSchema.parse(payload)))
  ipcMain.handle('analysis:list', (_event, projectId) => analysis.list(idSchema.parse(projectId)))
  ipcMain.handle('analysis:applyStep', (_event, payload) => {
    const parsed = analysisStepSchema.parse(payload)
    return analysis.applyStep(parsed.reportId, parsed.step)
  })
  ipcMain.handle('analysis:discardStep', (_event, payload) => {
    const parsed = analysisStepSchema.parse(payload)
    return analysis.discardStep(parsed.reportId, parsed.step)
  })
  ipcMain.handle('analysis:updateStep', (_event, payload) => {
    const parsed = analysisUpdateStepSchema.parse(payload)
    return analysis.updateStepData(parsed.reportId, parsed.step, parsed.data)
  })
  ipcMain.handle('analysis:deepAnalysis', (_event, payload) => {
    const p = z.object({ projectId: idSchema, providerId: idSchema, model: z.string().min(1) }).parse(payload)
    return analysis.deepAnalysis(p)
  })
  ipcMain.handle('analysis:benchmark', (_event, payload) => {
    const p = z.object({ projectId: idSchema, providerId: idSchema, model: z.string().min(1), benchmarkText: z.string().min(100) }).parse(payload)
    return analysis.benchmarkAnalysis(p)
  })
  ipcMain.handle('analysis:polish', (_event, payload) => {
    const p = z.object({ projectId: idSchema, providerId: idSchema, model: z.string().min(1), text: z.string().min(1), dimensions: z.array(z.string()) }).parse(payload)
    return analysis.polish(p)
  })

  ipcMain.handle('audit:scan', (_event, payload) => {
    const text = String(payload.text || '')
    const projectId = String(payload.projectId || '')
    const scope = String(payload.scope || 'chapter')
    if (scope === 'fullbook') {
      const chapters = store.list<Chapter>('chapters').filter((c) => c.projectId === projectId)
      const characters = store.list<CharacterProfile>('characters').filter((c) => c.projectId === projectId)
      const worldRules = store.list<WorldRule>('worldRules').filter((w) => w.projectId === projectId)
      const foreshadowing = store.list<Foreshadowing>('foreshadowing').filter((f) => f.projectId === projectId)
      const outlineNodes = store.list<OutlineNode>('outlineNodes').filter((o) => o.projectId === projectId)
      return fullBookAudit(chapters, characters, worldRules, foreshadowing, outlineNodes, [], projectId)
    }
    return auditText(text, projectId).concat(
      consistencyAudit(
        text,
        store.list<CharacterProfile>('characters').filter((item) => item.projectId === projectId),
        store.list<WorldRule>('worldRules').filter((item) => item.projectId === projectId),
        store.list<Foreshadowing>('foreshadowing').filter((item) => item.projectId === projectId),
        projectId
      )
    )
  })

  ipcMain.handle('chapters:save', (_event, payload) => {
    const p = z.object({
      id: z.string().optional(),
      projectId: idSchema,
      chapterNo: z.number().int().min(1).optional().default(1),
      title: z.string().min(1).max(200).default('未命名章节'),
      goal: z.string().max(5000).default(''),
      content: z.string().max(500000).default(''),
      generationSource: z.string().max(50).default('manual')
    }).parse(payload)
    const existing = p.id ? store.get<Chapter>('chapters', p.id) : undefined
    const versions = existing ? [...existing.versions, { at: new Date().toISOString(), content: existing.content, source: 'auto-backup' }] : []
    const saved = store.upsert<Chapter>('chapters', { ...p, versions })
    memory.index(saved.projectId, 'chapter', saved.id, `${saved.title}\n${saved.goal}\n${saved.content}`)
    return saved
  })

  ipcMain.handle('import:file', async () => {
    const result = await dialog.showOpenDialog({ filters: [{ name: 'Text or Word', extensions: ['txt', 'docx'] }], properties: ['openFile'] })
    if (result.canceled || !result.filePaths[0]) return undefined
    return importTextFile(result.filePaths[0])
  })

  ipcMain.handle('sync:analyze', (_event, payload) => {
    return sync.analyzeChapter(String(payload.projectId), String(payload.content), String(payload.providerId), String(payload.model))
  })
  ipcMain.handle('sync:pending', (_event, projectId) => sync.listPending(String(projectId)))
  ipcMain.handle('sync:apply', (_event, suggestionId) => sync.applySuggestion(String(suggestionId)))
  ipcMain.handle('sync:dismiss', (_event, suggestionId) => { sync.dismissSuggestion(String(suggestionId)) })

  ipcMain.handle('truth-files:list', (_event, projectId) => truthFiles.list(String(projectId)))
  ipcMain.handle('truth-files:get', (_event, projectId, kind) => truthFiles.get(String(projectId), truthFileKindSchema.parse(kind)))
  ipcMain.handle('truth-files:refresh', async (_event, payload) => {
    const parsed = truthFileRefreshSchema.parse(payload)
    return truthFiles.refreshAll(parsed.projectId, parsed.providerId, parsed.model, parsed.kinds)
  })
  ipcMain.handle('truth-files:upsert', (_event, payload) => {
    const parsed = truthFileUpsertSchema.parse(payload)
    return truthFiles.upsert(parsed.projectId, parsed.kind, parsed.content)
  })
}

app.whenReady().then(async () => {
  store = new SecureStore()
  await store.init()
  memory = new MemoryService(store)
  await memory.start()
  ai = new AIService(store, memory)
  analysis = new AnalysisService(store, ai)
  sync = new SyncService(store, ai, truthFiles)
  truthFiles = new TruthFileManager(store, ai)
  registerIpc()
  createWindow()
})

app.on('window-all-closed', () => {
  memory?.stop()
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
