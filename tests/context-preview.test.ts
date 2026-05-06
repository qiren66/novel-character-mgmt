import { describe, expect, it } from 'vitest'
import { AIService } from '../src/main/lib/ai'

describe('context preview', () => {
  it('uses only locked assets and unresolved foreshadowing as constraints', () => {
    const rows: Record<string, unknown[]> = {
      characters: [
        { id: 'c1', projectId: 'p1', name: '林舟', locked: true, personality: '谨慎', habits: '先观察', catchphrases: '慢一点', secrets: '', createdAt: '1', updatedAt: '1' },
        { id: 'c2', projectId: 'p1', name: '苏晚', locked: false, personality: '果断', habits: '', catchphrases: '', secrets: '', createdAt: '1', updatedAt: '1' }
      ],
      worldRules: [
        { id: 'w1', projectId: 'p1', category: '力量体系', title: '死亡不可逆', content: '死者不能复生', taboo: '死而复生', locked: true, createdAt: '1', updatedAt: '1' },
        { id: 'w2', projectId: 'p1', category: '地理', title: '草稿规则', content: '未确认', taboo: '', locked: false, createdAt: '1', updatedAt: '1' }
      ],
      foreshadowing: [
        { id: 'f1', projectId: 'p1', title: '禁忌石门', setupNotes: '不能触碰', plannedRevealChapter: '第三章', status: 'planned', createdAt: '1', updatedAt: '1' },
        { id: 'f2', projectId: 'p1', title: '已回收玉佩', setupNotes: '', plannedRevealChapter: '第二章', status: 'revealed', createdAt: '1', updatedAt: '1' }
      ],
      memoryChunks: [],
      analysisReports: [],
      chapters: []
    }
    const store = { list: (kind: string) => rows[kind] || [] }
    const memory = { search: () => [] }
    const service = new AIService(store as never, memory as never)
    const preview = service.contextPreview({ projectId: 'p1', instruction: '续写', chapterGoal: '推进剧情' })
    expect(preview.lockedCharacters.map((item) => item.name)).toEqual(['林舟'])
    expect(preview.lockedWorldRules.map((item) => item.title)).toEqual(['死亡不可逆'])
    expect(preview.unresolvedForeshadowing.map((item) => item.title)).toEqual(['禁忌石门'])
    expect(preview.rawPrompt).toContain('林舟')
    expect(preview.rawPrompt).not.toContain('苏晚：')
  })
})
