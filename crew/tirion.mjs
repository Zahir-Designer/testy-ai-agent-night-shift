import { isAbsolute } from 'node:path'
import { CommandSubagentRunner, LocalSandbox, createShellSubagentProfile } from '@future-agi/omega-core'

const TAIL_CHARS = 600

const tail = text => (text ?? '').trim().slice(-TAIL_CHARS)

const failedRun = message => ({ status: 'failed', exitCode: -1, durationMs: 0, timedOut: false, summary: '', error: tail(message) })

// Tirion's location and home come from the environment, never from the source.
export function tirionSettings(env = process.env) {
  if (!env.TESTY_TIRION_BIN) return null
  const passThrough = (env.TESTY_TIRION_PASS_ENV ?? '').split(',').map(name => name.trim()).filter(Boolean)
  const forwarded = Object.fromEntries(['TIRION_HOME', ...passThrough].filter(name => env[name] !== undefined).map(name => [name, env[name]]))
  return { bin: env.TESTY_TIRION_BIN, env: forwarded }
}

// Hands one task to Tirion headless (`tirion --prompt`) through Omega's CommandSubagentRunner,
// inside `cwd`, with a hard time limit. The result is plain data; nothing here repairs anything.
export async function runTirion({ settings, task, cwd, timeoutMs, signal }) {
  // A bare name would be looked up through PATH, which may contain folders anyone can write to.
  if (!isAbsolute(settings.bin)) return failedRun('TESTY_TIRION_BIN must be the full path to the Tirion program, not a bare name')
  const sandbox = new LocalSandbox({ mode: 'local', root: cwd, inheritEnv: false, env: settings.env, timeoutMs })
  const profile = createShellSubagentProfile({
    id: 'tirion', name: 'Tirion', runtime: 'code-agent', command: settings.bin, args: ['--prompt', task], cwd, timeoutMs, env: settings.env
  })
  try {
    const result = await new CommandSubagentRunner({ defaultTimeoutMs: timeoutMs }).run({ task, profile, sandbox, cwd, timeoutMs, signal, traceValueFree: true })
    return {
      status: result.status,
      exitCode: result.exitCode,
      durationMs: result.durationMs,
      timedOut: result.timedOut,
      summary: tail(result.stdout),
      error: tail(result.stderr)
    }
  } catch (error) {
    if (signal?.aborted) throw error
    return failedRun(error.message)
  } finally {
    await sandbox.dispose?.()
  }
}
