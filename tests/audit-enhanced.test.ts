import { describe, expect, it } from 'vitest'
import { auditText, consistencyAudit, timelineAudit, ngramCopyrightAudit, fullBookAudit, estimateTokens } from '../src/main/lib/audit'
import type { CharacterProfile, Chapter, Foreshadowing, OutlineNode, WorldRule } from '../src/shared/types'

function makeCharacter(overrides: Partial<CharacterProfile> = {}): CharacterProfile {
  return {
    id: '1', createdAt: '', updatedAt: '', projectId: 'p1',
    name: '张三', basics: '', personality: '刚烈正直', habits: '',
    catchphrases: '俺不服', relationships: '', timeline: '',
    secrets: '', samples: '', locked: true, appearances: [],
    ...overrides
  }
}

function makeWorldRule(overrides: Partial<WorldRule> = {}): WorldRule {
  return {
    id: '1', createdAt: '', updatedAt: '', projectId: 'p1',
    category: '核心规则', title: '灵力体系', content: '修炼者不可逆天行事', taboo: '逆天', locked: true,
    ...overrides
  }
}

function makeForeshadowing(overrides: Partial<Foreshadowing> = {}): Foreshadowing {
  return {
    id: '1', createdAt: '', updatedAt: '', projectId: 'p1',
    title: '古剑碎片', plantedChapter: '第3章', setupNotes: '埋入', plannedRevealChapter: '第10章', status: 'planted',
    ...overrides
  }
}

describe('auditText', () => {
  it('should block banned terms', () => {
    const issues = auditText('这段包含未成年色情内容')
    expect(issues.some((i) => i.severity === 'block')).toBe(true)
  })

  it('should warn on risk terms', () => {
    const issues = auditText('这里有血腥虐杀描写')
    expect(issues.some((i) => i.severity === 'warn')).toBe(true)
  })

  it('should pass clean text', () => {
    const issues = auditText('清晨的阳光洒在山间')
    expect(issues.length).toBe(0)
  })
})

describe('consistencyAudit', () => {
  it('should detect OOC when character appears without catchphrase', () => {
    const text = '张三走进房间，四下张望。'
    const issues = consistencyAudit(text, [makeCharacter()], [], [])
    expect(issues.some((i) => i.type === 'ooc')).toBe(true)
  })

  it('should pass when catchphrase is present', () => {
    const text = '张三大喝一声："俺不服！"'
    const issues = consistencyAudit(text, [makeCharacter()], [], [])
    expect(issues.some((i) => i.type === 'ooc')).toBe(false)
  })

  it('should detect world rule taboo violation', () => {
    const text = '他竟然敢逆天行事'
    const issues = consistencyAudit(text, [], [makeWorldRule()], [])
    expect(issues.some((i) => i.type === 'world_rule')).toBe(true)
  })
})

describe('timelineAudit', () => {
  it('should detect timeline contradictions', () => {
    const chapters: Chapter[] = [
      { id: '1', createdAt: '', updatedAt: '', projectId: 'p1', chapterNo: 1, title: '第一章', goal: '', content: '三天后他回到了故乡', versions: [], generationSource: '' },
      { id: '2', createdAt: '', updatedAt: '', projectId: 'p1', chapterNo: 15, title: '第十五章', goal: '', content: '三天后他们再次出发', versions: [], generationSource: '' }
    ]
    const issues = timelineAudit(chapters, [])
    expect(issues.some((i) => i.type === 'timeline')).toBe(true)
  })

  it('should detect missing outline chapters', () => {
    const chapters: Chapter[] = [
      { id: '1', createdAt: '', updatedAt: '', projectId: 'p1', chapterNo: 1, title: '第一章', goal: '', content: '内容', versions: [], generationSource: '' }
    ]
    const outlines: OutlineNode[] = [
      { id: '1', createdAt: '', updatedAt: '', projectId: 'p1', lineType: 'main', chapterNo: 5, title: '关键转折', goal: '', hook: '', twist: '', sortOrder: 5 }
    ]
    const issues = timelineAudit(chapters, outlines)
    expect(issues.some((i) => i.message.includes('尚无对应正文'))).toBe(true)
  })
})

describe('ngramCopyrightAudit', () => {
  it('should detect high overlap with known text', () => {
    const original = '月光如水倾泻而下照在古城墙的青砖上仿佛给一切镀上了银色的薄纱远处传来几声犬吠'
    const text = original.slice(0, 40) + '然后故事继续发展主角开始新的冒险旅程'
    const knownTexts = [{ title: '原作', content: original }]
    const issues = ngramCopyrightAudit(text, knownTexts)
    expect(issues.length).toBeGreaterThan(0)
    expect(issues[0].type).toBe('copyright')
  })

  it('should pass original text', () => {
    const text = '这是一个完全原创的故事开头主角站在山巅远眺'
    const knownTexts = [{ title: '其他作品', content: '大海是蓝色的天空是白色的鸟儿在飞翔' }]
    const issues = ngramCopyrightAudit(text, knownTexts)
    expect(issues.length).toBe(0)
  })
})

describe('fullBookAudit', () => {
  it('should combine all audit types', () => {
    const chapters: Chapter[] = [
      { id: '1', createdAt: '', updatedAt: '', projectId: 'p1', chapterNo: 1, title: '第一章', goal: '', content: '张三走进房间，四处打量。', versions: [], generationSource: '' }
    ]
    const characters = [makeCharacter()]
    const worldRules = [makeWorldRule()]
    const foreshadowing = [makeForeshadowing({ status: 'planted', plantedChapter: '第1章' })]
    const outlines: OutlineNode[] = []

    const issues = fullBookAudit(chapters, characters, worldRules, foreshadowing, outlines)
    expect(issues.some((i) => i.type === 'ooc')).toBe(true)
  })
})

describe('estimateTokens', () => {
  it('should estimate tokens for Chinese text', () => {
    const tokens = estimateTokens('这是一段中文文本测试')
    expect(tokens).toBeGreaterThan(0)
  })
})
