import { describe, expect, it } from 'vitest'
import { AnalysisService, buildPrompt, extractJson } from '../src/main/lib/analysis'
import type { Chapter } from '../src/shared/types'

const base = { id: 'id', createdAt: 'now', updatedAt: 'now' }
const chapter: Chapter = {
  ...base,
  projectId: 'p1',
  chapterNo: 1,
  title: '第一章',
  goal: '导入文本',
  content: '林舟进入青铜城，发现禁忌石门。苏晚提醒他不要触碰石门。',
  versions: [],
  generationSource: 'import'
}

describe('analysis helpers', () => {
  it('extracts plain and fenced json', () => {
    expect(extractJson('{"summary":"ok"}')).toEqual({ summary: 'ok' })
    expect(extractJson('说明\n```json\n{"summary":"ok"}\n```')).toEqual({ summary: 'ok' })
    expect(extractJson('前缀 {"summary":"ok"} 后缀')).toEqual({ summary: 'ok' })
  })

  it('extracts json from model outputs with extra text', () => {
    // 模型带思考过程
    expect(extractJson('好的，我来分析：\n{"characters":[{"name":"张三"}]}')).toEqual({ characters: [{ name: '张三' }] })
    // 带尾部分析文字
    expect(extractJson('{"summary":"ok"}\n以上是分析结果。')).toEqual({ summary: 'ok' })
    // 嵌套对象（括号匹配）
    expect(extractJson('解释\n{"a":{"b":1},"c":2}\n备注')).toEqual({ a: { b: 1 }, c: 2 })
    // JSON 数组
    expect(extractJson('[1,2,3]')).toEqual([1, 2, 3])
  })

  it('builds prompts with required source context', () => {
    const prompt = buildPrompt('characters', chapter)
    expect(prompt).toContain('JSON')
    expect(prompt).toContain('林舟进入青铜城')
    expect(prompt).toContain('characters')
  })
})

describe('analysis asset application', () => {
  it('maps character and plot steps into existing assets', () => {
    const rows: Record<string, unknown[]> = {
      analysisReports: [],
      characters: [],
      worldRules: [],
      outlineNodes: [],
      foreshadowing: []
    }
    const store = {
      get: (kind: string, id: string) => rows[kind].find((item) => (item as { id: string }).id === id),
      list: (kind: string) => rows[kind] || [],
      upsert: (kind: string, data: Record<string, unknown>) => {
        rows[kind] ||= []
        const entity = { ...data, id: data.id || `${kind}-${rows[kind].length + 1}`, createdAt: 'now', updatedAt: 'now' }
        rows[kind] = rows[kind].filter((item) => (item as { id: string }).id !== entity.id).concat(entity)
        return entity
      }
    }
    const report = store.upsert('analysisReports', {
      projectId: 'p1',
      chapterId: 'c1',
      sourceTitle: '第一章',
      sourceSummary: '',
      stylePrompt: '',
      starterPack: '',
      providerId: 'provider',
      model: 'model',
      status: 'done',
      steps: [
        {
          key: 'characters',
          title: '人物分析',
          status: 'done',
          rawOutput: '',
          error: '',
          updatedAt: 'now',
          data: { characters: [{ name: '林舟', personality: '谨慎' }] }
        },
        {
          key: 'plot',
          title: '剧情/伏笔梳理',
          status: 'done',
          rawOutput: '',
          error: '',
          updatedAt: 'now',
          data: {
            outlineNodes: [{ title: '进入青铜城', goal: '发现石门' }],
            foreshadowing: [{ title: '禁忌石门', setupNotes: '不能触碰' }]
          }
        }
      ]
    })
    const service = new AnalysisService(store as never, {} as never)
    service.applyStep(String(report.id), 'characters')
    service.applyStep(String(report.id), 'plot')
    expect(rows.characters).toHaveLength(1)
    expect(rows.outlineNodes).toHaveLength(1)
    expect(rows.foreshadowing).toHaveLength(1)
  })
})
