import { appendFileSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, writeSync } from 'node:fs'
import { dirname, join } from 'node:path'

// Durable, redacted file store for one shift. Every write is a temp file, fsync, then rename,
// so a SIGKILL leaves either the old file or the complete new one.
export function createStore(root, redact = text => text) {
  const resolve = relative => join(root, relative)

  const writeText = (relative, text) => {
    const path = resolve(relative)
    mkdirSync(dirname(path), { recursive: true })
    const temporary = `${path}.${process.pid}.tmp`
    const fd = openSync(temporary, 'w')
    try {
      writeSync(fd, redact(text))
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    renameSync(temporary, path)
  }

  const readJson = (relative, fallback = null) => {
    try {
      return JSON.parse(readFileSync(resolve(relative), 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') return fallback
      throw error
    }
  }

  return {
    root,
    resolve,
    has: relative => existsSync(resolve(relative)),
    writeText,
    readText: (relative, fallback = null) => existsSync(resolve(relative)) ? readFileSync(resolve(relative), 'utf8') : fallback,
    writeJson: (relative, value) => writeText(relative, `${JSON.stringify(value, null, 2)}\n`),
    readJson,
    list: relative => existsSync(resolve(relative)) ? readdirSync(resolve(relative)).filter(name => !name.endsWith('.tmp')).sort() : [],
    append(relative, text) {
      mkdirSync(dirname(resolve(relative)), { recursive: true })
      appendFileSync(resolve(relative), redact(text))
    }
  }
}

// A step is finished once its file exists. Re-running a finished step returns the saved value.
export function createLedger(store, { onReuse = () => {}, onStart = () => {} } = {}) {
  const file = key => `steps/${key}.json`
  return {
    get: key => store.readJson(file(key)),
    async run(key, work) {
      const saved = store.readJson(file(key))
      if (saved) {
        onReuse(key)
        return saved.value
      }
      onStart(key)
      const value = await work()
      store.writeJson(file(key), { key, finishedAt: new Date().toISOString(), value })
      return value
    }
  }
}

// Trims by index so a long run of dashes costs one pass, not a regular-expression backtrack.
function trimDashes(text) {
  let start = 0
  let end = text.length
  while (start < end && text[start] === '-') start++
  while (end > start && text[end - 1] === '-') end--
  return text.slice(start, end)
}

export function slug(text) {
  return trimDashes(text.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')).slice(0, 40)
}
