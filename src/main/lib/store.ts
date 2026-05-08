import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'
import { decryptBuffer, decryptText, encryptBuffer, encryptText, ensureMasterKey } from './crypto'
import type { AIProvider, BaseEntity, EntityKind, Project } from '@shared/types'

const require = createRequire(import.meta.url)

const tables: EntityKind[] = [
  'projects',
  'characters',
  'worldRules',
  'outlineNodes',
  'foreshadowing',
  'chapters',
  'providers',
  'modelBindings',
  'auditIssues',
  'callLogs',
  'memoryChunks',
  'analysisReports',
  'generationSessions',
  'styleSamples',
  'syncSuggestions',
  'customTemplates',
  'truthFiles'
]

export class SecureStore {
  private SQL?: SqlJsStatic
  private db?: Database
  private key!: Buffer
  public readonly dbPath: string

  constructor(private readonly userData = app.getPath('userData')) {
    this.dbPath = join(userData, 'secure-novel.sqlite.aes')
  }

  async init(): Promise<void> {
    mkdirSync(this.userData, { recursive: true })
    this.key = ensureMasterKey(join(this.userData, 'master.key'))
    this.SQL = await initSqlJs({ locateFile: () => require.resolve('sql.js/dist/sql-wasm.wasm') })
    if (existsSync(this.dbPath)) {
      this.db = new this.SQL.Database(decryptBuffer(readFileSync(this.dbPath), this.key))
    } else {
      this.db = new this.SQL.Database()
    }
    this.migrate()
    this.seedProviders()
    this.injectPendingKeys()
    this.persist()
  }

  list<T>(kind: EntityKind): T[] {
    this.assertKind(kind)
    const rows = this.db!.exec(`SELECT data FROM ${kind} ORDER BY updatedAt DESC`)
    if (!rows[0]) return []
    return rows[0].values.map(([data]) => JSON.parse(String(data)) as T)
  }

  get<T>(kind: EntityKind, id: string): T | undefined {
    this.assertKind(kind)
    const stmt = this.db!.prepare(`SELECT data FROM ${kind} WHERE id = ?`)
    try {
      stmt.bind([id])
      return stmt.step() ? (JSON.parse(String(stmt.get()[0])) as T) : undefined
    } finally {
      stmt.free()
    }
  }

  upsert<T extends object>(kind: EntityKind, data: T & Partial<BaseEntity>): T & BaseEntity {
    this.assertKind(kind)
    const now = new Date().toISOString()
    const entity = {
      ...data,
      id: data.id || crypto.randomUUID(),
      createdAt: data.createdAt || now,
      updatedAt: now
    } as T & BaseEntity
    this.db!.run(`INSERT OR REPLACE INTO ${kind} (id, updatedAt, data) VALUES (?, ?, ?)`, [
      entity.id,
      entity.updatedAt,
      JSON.stringify(entity)
    ])
    this.persist()
    return entity
  }

  upsertBatch<T extends object>(kind: EntityKind, items: Array<T & Partial<BaseEntity>>): Array<T & BaseEntity> {
    this.assertKind(kind)
    const now = new Date().toISOString()
    const results: Array<T & BaseEntity> = []

    this.db!.run('BEGIN TRANSACTION')
    try {
      for (const data of items) {
        const entity = {
          ...data,
          id: data.id || crypto.randomUUID(),
          createdAt: data.createdAt || now,
          updatedAt: now
        } as T & BaseEntity
        this.db!.run(`INSERT OR REPLACE INTO ${kind} (id, updatedAt, data) VALUES (?, ?, ?)`, [
          entity.id,
          entity.updatedAt,
          JSON.stringify(entity)
        ])
        results.push(entity)
      }
      this.db!.run('COMMIT')
    } catch (e) {
      this.db!.run('ROLLBACK')
      throw e
    }

    this.persist()
    return results
  }

  remove(kind: EntityKind, id: string): void {
    this.assertKind(kind)
    this.db!.run(`DELETE FROM ${kind} WHERE id = ?`, [id])
    this.persist()
  }

  createProject(input: { title: string; genre: string; synopsis: string }): Project {
    return this.upsert<Project>('projects', { ...input, status: 'drafting' } as Project)
  }

  encryptSecret(value: string): string {
    return encryptText(value, this.key)
  }

  decryptSecret(value?: string): string {
    return decryptText(value, this.key)
  }

  exportAll(): Record<string, unknown[]> {
    return Object.fromEntries(tables.map((table) => [table, this.list(table)]))
  }

  deleteAll(): void {
    for (const table of tables) this.db!.run(`DELETE FROM ${table}`)
    this.seedProviders()
    this.persist()
  }

  private migrate(): void {
    this.db!.run('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
    for (const table of tables) {
      this.db!.run(`CREATE TABLE IF NOT EXISTS ${table} (id TEXT PRIMARY KEY, updatedAt TEXT NOT NULL, data TEXT NOT NULL)`)
    }
    this.db!.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('schemaVersion', '1')")
  }

  private seedProviders(): void {
    const existing = this.list<Record<string, unknown>>('providers')
    const allPresets = [
      ['OpenAI兼容接口', 'openai-compatible', 'https://api.openai.com/v1', 'gpt-4o-mini'],
      ['Ollama 本地模型', 'ollama', 'http://127.0.0.1:11434/v1', 'qwen2.5:7b'],
      ['vLLM 本地服务', 'vllm', 'http://127.0.0.1:8000/v1', 'local-model'],
      ['Claude 兼容代理', 'claude', 'https://api.anthropic.com/v1', 'claude-sonnet-4-5'],
      ['通义千问兼容接口', 'openai-compatible', 'https://dashscope.aliyuncs.com/compatible-mode/v1', 'qwen-plus'],
      ['豆包兼容接口', 'openai-compatible', 'https://ark.cn-beijing.volces.com/api/v3', 'doubao-seed-1-6'],
      ['智谱AI兼容接口', 'openai-compatible', 'https://open.bigmodel.cn/api/paas/v4', 'glm-4'],
      ['月之暗面兼容接口', 'openai-compatible', 'https://api.moonshot.cn/v1', 'moonshot-v1-8k'],
      ['MiniMax 海螺AI', 'openai-compatible', 'https://api.minimax.chat/v1', 'MiniMax-Text-01'],
      ['小米 MiMo', 'openai-compatible', 'https://api.xiaomimimo.com/v1', 'mimo-v2.5-pro'],
      ['DeepSeek', 'openai-compatible', 'https://api.deepseek.com/v1', 'deepseek-chat']
    ] as const
    // 只添加还不存在的预设
    const existingNames = new Set(existing.map((p) => p.name))
    for (const [name, type, baseUrl, defaultModel] of allPresets) {
      if (!existingNames.has(name)) {
        this.upsert('providers', { name, type, baseUrl, defaultModel, headersJson: '{}', paramsJson: '{}', enabled: true })
      }
    }
  }

  /** 一次性注入：为指定供应商写入 API Key（仅当该供应商无 key 时执行） */
  private injectPendingKeys(): void {
    const pendingPath = join(dirname(this.dbPath), 'pending-keys.json')
    if (!existsSync(pendingPath)) return
    let pending: Record<string, string>
    try {
      pending = JSON.parse(readFileSync(pendingPath, 'utf8')) as Record<string, string>
    } catch {
      return
    }
    const providers = this.list<AIProvider>('providers')
    for (const [providerName, apiKeyPlain] of Object.entries(pending)) {
      const provider = providers.find((p) => p.name === providerName)
      if (provider && !provider.apiKeyCipher && apiKeyPlain) {
        this.upsert('providers', { ...provider, apiKeyCipher: this.encryptSecret(apiKeyPlain) })
        console.log(`[SecureStore] 已为 ${providerName} 注入 API Key`)
      }
    }
    // 注入完成后删除明文文件（无论是否成功匹配）
    try { unlinkSync(pendingPath) } catch { /* ignore */ }
  }

  private persist(): void {
    mkdirSync(dirname(this.dbPath), { recursive: true })
    writeFileSync(this.dbPath, encryptBuffer(this.db!.export(), this.key))
  }

  private assertKind(kind: EntityKind): void {
    if (!tables.includes(kind)) throw new Error(`Unsupported entity kind: ${kind}`)
  }
}
