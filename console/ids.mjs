import { randomBytes } from 'node:crypto'

// Ids become folder names under runs/, so they may only hold letters, digits, dot, dash and underscore.
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/

export const isSafeId = value => typeof value === 'string' && SAFE_ID.test(value)

export function newId(prefix, now = new Date()) {
  const stamp = now.toISOString().replaceAll(/[-:]/g, '').slice(0, 15)
  return `${prefix}-${stamp}-${randomBytes(2).toString('hex')}`
}
