import { describe, expect, it } from 'vitest'
import { MemoryService } from '../src/main/lib/memory'

describe('memory fallback retrieval', () => {
  it('returns keyword matched chunks first', () => {
    const rows: unknown[] = []
    const store = {
      upsert: (_kind: string, data: unknown) => {
        rows.push(data)
        return data
      },
      list: () => rows
    }
    const service = new MemoryService(store as never)
    service.index('p1', 'chapter', 'c1', '林舟进入青铜城，发现禁忌石门。')
    service.index('p1', 'chapter', 'c2', '海边小镇正在下雨。')
    const result = service.search('p1', '青铜城 石门', 1)
    expect(result[0].text).toContain('青铜城')
  })
})
