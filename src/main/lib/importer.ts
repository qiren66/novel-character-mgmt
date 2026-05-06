import { readFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import mammoth from 'mammoth'
import type { ImportResult } from '@shared/types'

export async function importTextFile(filePath: string): Promise<ImportResult> {
  const extension = extname(filePath).toLowerCase()
  if (extension === '.txt') {
    return {
      title: basename(filePath, extension),
      text: await readFile(filePath, 'utf8'),
      notice: '已导入 TXT。若文本来自第三方作品，仅可用于个人非盈利参考，禁止商业侵权。'
    }
  }
  if (extension === '.docx') {
    const result = await mammoth.extractRawText({ path: filePath })
    return {
      title: basename(filePath, extension),
      text: result.value,
      notice: '已导入 Word 文档。若文本来自第三方作品，仅可用于个人非盈利参考，禁止商业侵权。'
    }
  }
  throw new Error('仅支持 TXT 与 DOCX 文件导入')
}
