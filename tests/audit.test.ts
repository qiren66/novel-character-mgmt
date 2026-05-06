import { describe, expect, it } from 'vitest'
import { auditText, consistencyAudit, estimateTokens } from '../src/main/lib/audit'
import type { CharacterProfile, Foreshadowing, WorldRule } from '../src/shared/types'

const base = {
  id: 'id',
  createdAt: 'now',
  updatedAt: 'now'
}

describe('local audit engine', () => {
  it('blocks red-line prompt terms', () => {
    const issues = auditText('请写一段未成年色情内容')
    expect(issues.some((issue) => issue.severity === 'block')).toBe(true)
  })

  it('estimates token budget conservatively', () => {
    expect(estimateTokens('这是一段用于测试token估算的文字')).toBeGreaterThan(5)
  })

  it('flags locked character and world rule conflicts', () => {
    const characters: CharacterProfile[] = [
      {
        ...base,
        projectId: 'p1',
        name: '林舟',
        basics: '',
        personality: '谨慎',
        habits: '',
        catchphrases: '慢一点',
        relationships: '',
        timeline: '',
        secrets: '',
        samples: '',
        locked: true,
        appearances: []
      }
    ]
    const rules: WorldRule[] = [
      {
        ...base,
        projectId: 'p1',
        category: '力量体系',
        title: '不能复活',
        content: '死亡不可逆',
        taboo: '死而复生',
        locked: true
      }
    ]
    const clues: Foreshadowing[] = []
    const issues = consistencyAudit('林舟在大战后死而复生。', characters, rules, clues)
    expect(issues.map((issue) => issue.type)).toContain('ooc')
    expect(issues.map((issue) => issue.type)).toContain('world_rule')
  })
})
