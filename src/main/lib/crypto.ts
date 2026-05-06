import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { mkdirSync } from 'node:fs'

const ALGORITHM = 'aes-256-gcm'

export function ensureMasterKey(keyPath: string): Buffer {
  mkdirSync(dirname(keyPath), { recursive: true })
  if (!existsSync(keyPath)) {
    writeFileSync(keyPath, randomBytes(32).toString('base64'), { mode: 0o600 })
  }
  return Buffer.from(readFileSync(keyPath, 'utf8'), 'base64')
}

export function encryptBuffer(data: Uint8Array, key: Buffer): Buffer {
  const iv = randomBytes(12)
  const cipher = createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([Buffer.from('ANDB1:'), iv, tag, encrypted])
}

export function decryptBuffer(data: Buffer, key: Buffer): Buffer {
  if (!data.subarray(0, 6).equals(Buffer.from('ANDB1:'))) return data
  const iv = data.subarray(6, 18)
  const tag = data.subarray(18, 34)
  const encrypted = data.subarray(34)
  const decipher = createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(encrypted), decipher.final()])
}

export function encryptText(value: string, key: Buffer): string {
  return encryptBuffer(Buffer.from(value, 'utf8'), key).toString('base64')
}

export function decryptText(value: string | undefined, key: Buffer): string {
  if (!value) return ''
  return decryptBuffer(Buffer.from(value, 'base64'), key).toString('utf8')
}

export function derivePreviewHash(value: string): string {
  return scryptSync(value, 'local-preview', 12).toString('hex')
}
