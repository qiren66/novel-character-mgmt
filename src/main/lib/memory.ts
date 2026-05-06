import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createServer } from 'node:net'
import type { MemoryChunk } from '@shared/types'
import type { SecureStore } from './store'

/** BM25 参数 */
const BM25_K1 = 1.5
const BM25_B = 0.75

export class MemoryService {
  private chroma?: ChildProcessWithoutNullStreams
  private port?: number
  private status = '未启动'

  constructor(private readonly store: SecureStore) {}

  async start(): Promise<void> {
    this.port = await findPort()
    try {
      this.chroma = spawn('python', ['-m', 'chromadb', 'run', '--host', '127.0.0.1', '--port', String(this.port)], {
        windowsHide: true
      })
      this.status = '启动中；若未安装 chromadb，将自动使用全文检索降级'
      this.chroma.once('error', () => {
        this.status = 'ChromaDB 不可用，已降级为 BM25 全文检索'
      })
      setTimeout(() => {
        if (this.chroma && !this.chroma.killed) this.status = 'ChromaDB sidecar 已尝试启动；当前使用 BM25 全文检索兜底'
      }, 1200)
    } catch {
      this.status = 'ChromaDB 不可用，已降级为 BM25 全文检索'
    }
  }

  stop(): void {
    this.chroma?.kill()
  }

  getStatus(): { enabled: boolean; status: string; port?: number } {
    return { enabled: this.status.includes('ChromaDB sidecar'), status: this.status, port: this.port }
  }

  index(projectId: string, sourceKind: string, sourceId: string, text: string): MemoryChunk[] {
    const chunks = smartSplit(text)
    const items = chunks.map((chunk) => {
      const keywords = Array.from(new Set(tokenize(chunk))).slice(0, 30)
      return {
        projectId,
        sourceKind,
        sourceId,
        text: chunk,
        keywords
      } as MemoryChunk
    })
    return this.store.upsertBatch<MemoryChunk>('memoryChunks', items)
  }

  search(projectId: string, query: string, limit = 6): MemoryChunk[] {
    const queryTerms = tokenize(query)
    if (queryTerms.length === 0) return []

    const chunks = this.store
      .list<MemoryChunk>('memoryChunks')
      .filter((chunk) => chunk.projectId === projectId)

    if (chunks.length === 0) return []

    // BM25 评分
    const avgDl = chunks.reduce((sum, c) => sum + c.text.length, 0) / chunks.length
    const N = chunks.length

    // 计算每个 query term 的 IDF
    const idfMap = new Map<string, number>()
    for (const term of queryTerms) {
      const df = chunks.filter((c) => c.keywords.includes(term) || c.text.includes(term)).length
      const idf = Math.log((N - df + 0.5) / (df + 0.5) + 1)
      idfMap.set(term, idf)
    }

    const scored = chunks.map((chunk) => {
      const dl = chunk.text.length
      const tfNorm = dl / avgDl
      let score = 0

      for (const term of queryTerms) {
        // 计算 TF：在 chunk 关键词和文本中的出现次数
        const tf = chunk.keywords.filter((k) => k === term).length + countOccurrences(chunk.text, term)
        const idf = idfMap.get(term) ?? 0
        // BM25 公式
        const numerator = tf * (BM25_K1 + 1)
        const denominator = tf + BM25_K1 * (1 - BM25_B + BM25_B * tfNorm)
        score += idf * (numerator / denominator)
      }

      // 精确短语匹配加分
      if (chunk.text.includes(query.slice(0, 24))) score += 4

      return { chunk, score }
    })

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .filter((item) => item.score > 0)
      .map((item) => item.chunk)
  }
}

/** 智能分块：按段落/场景边界切割 */
function smartSplit(text: string): string[] {
  const clean = text.replace(/\r/g, '').trim()
  if (clean.length <= 2000) return [clean]

  const chunks: string[] = []
  // 优先按双换行（段落边界）分割
  const paragraphs = clean.split(/\n{2,}/)

  let currentChunk = ''
  for (const para of paragraphs) {
    if (currentChunk.length + para.length + 2 > 2000 && currentChunk.length > 0) {
      chunks.push(currentChunk.trim())
      currentChunk = para
    } else {
      currentChunk += (currentChunk ? '\n\n' : '') + para
    }
  }
  if (currentChunk.trim()) chunks.push(currentChunk.trim())

  // 如果单段落超长，按句子边界二次分割
  const result: string[] = []
  for (const chunk of chunks) {
    if (chunk.length <= 3000) {
      result.push(chunk)
    } else {
      const sentences = chunk.split(/(?<=[。！？；\n])/g)
      let subChunk = ''
      for (const sentence of sentences) {
        if (subChunk.length + sentence.length > 2500 && subChunk.length > 0) {
          result.push(subChunk.trim())
          subChunk = sentence
        } else {
          subChunk += sentence
        }
      }
      if (subChunk.trim()) result.push(subChunk.trim())
    }
  }

  return result.filter(Boolean)
}

/** 中文分词：提取2-4字词组 */
function tokenize(text: string): string[] {
  const matches = text.match(/[\p{Script=Han}A-Za-z0-9]{2,}/gu) || []
  // 额外提取3-4字中文组合（bigram/trigram）
  const hanChars = text.match(/[\p{Script=Han}]/gu) || []
  const ngrams: string[] = []
  for (let i = 0; i < hanChars.length - 1; i++) {
    ngrams.push(hanChars[i] + hanChars[i + 1])
    if (i < hanChars.length - 2) {
      ngrams.push(hanChars[i] + hanChars[i + 1] + hanChars[i + 2])
    }
  }
  return Array.from(new Set([...matches, ...ngrams])).slice(0, 40)
}

/** 计算词在文本中的出现次数 */
function countOccurrences(text: string, term: string): number {
  let count = 0
  let pos = 0
  while ((pos = text.indexOf(term, pos)) !== -1) {
    count++
    pos += term.length
  }
  return count
}

async function findPort(): Promise<number> {
  return new Promise((resolve) => {
    const server = createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 8000
      server.close(() => resolve(port))
    })
  })
}
