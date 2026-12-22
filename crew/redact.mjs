import { homedir, tmpdir } from 'node:os'
import { realpathSync } from 'node:fs'

const SECRET_NAME = /(TOKEN|SECRET|PASSWORD|API_?KEY|CREDENTIAL)/i
const MIN_SECRET_LENGTH = 8

function realTmp() {
  try { return realpathSync(tmpdir()) } catch { return tmpdir() }
}

function escapeForRegExp(text) {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}

// Values that must never reach a file under runs/: secrets from the environment and local absolute paths.
export function secretValues(env = process.env) {
  return Object.entries(env)
    .filter(([name, value]) => SECRET_NAME.test(name) && (value ?? '').length >= MIN_SECRET_LENGTH)
    .map(([, value]) => value)
}

export function createRedactor({ env = process.env, repoRoot } = {}) {
  const replacements = [
    ...secretValues(env).map(value => [value, '[redacted]']),
    ...(repoRoot ? [[repoRoot, '<repo>']] : []),
    [realTmp(), '<tmp>'],
    [tmpdir(), '<tmp>'],
    [homedir(), '~']
  ].filter(([from]) => from && from.length > 1)
    .sort((a, b) => b[0].length - a[0].length)
  const patterns = replacements.map(([from, to]) => [new RegExp(escapeForRegExp(from), 'g'), to])
  return text => patterns.reduce((out, [pattern, to]) => out.replace(pattern, to), text)
}
