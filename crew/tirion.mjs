import { isAbsolute } from 'node:path'
import { CommandSubagentRunner, LocalSandbox, createShellSubagentProfile } from '@future-agi/omega-core'
import { sleep } from './sleep.mjs'

const TAIL_CHARS = 600
const DROPPED_CONNECTION = 'provider stream failed'
// A session name starts with a letter or digit, so it can never be read as a command-line option.
const SESSION_HINT = /tirion --resume ([A-Za-z0-9][A-Za-z0-9._-]{0,127})/
const CONTINUE_PROMPT = 'The connection dropped. Continue the repair where you stopped, and finish it.'

// Reconnecting is part of one Tirion call: a few more tries, each after a longer wait, inside the same time limit.
export const RECONNECT_DEFAULTS = { maxAttempts: 3, waitMs: 5000 }

const tail = text => (text ?? '').trim().slice(-TAIL_CHARS)

const failedRun = message => ({ status: 'failed', exitCode: -1, durationMs: 0, timedOut: false, summary: '', error: tail(message) })

// Tirion's location and home come from the environment, never from the source.
export function tirionSettings(env = process.env) {
  if (!env.TESTY_TIRION_BIN) return null
  const passThrough = (env.TESTY_TIRION_PASS_ENV ?? '').split(',').map(name => name.trim()).filter(Boolean)
  const forwarded = Object.fromEntries(['TIRION_HOME', ...passThrough].filter(name => env[name] !== undefined).map(name => [name, env[name]]))
  return { bin: env.TESTY_TIRION_BIN, env: forwarded }
}

// The session Tirion names when its model connection dropped ("provider stream failed ... tirion --resume <session>"),
// or null for any other outcome. Only a run that failed can have dropped.
function sessionAfterDrop(result) {
  if (result.status === 'succeeded') return null
  const text = `${result.stderr ?? ''}\n${result.stdout ?? ''}`
  const at = text.indexOf(DROPPED_CONNECTION)
  return at === -1 ? null : (SESSION_HINT.exec(text.slice(at))?.[1] ?? null)
}

// Runs Tirion once, inside `cwd`, with a hard time limit.
async function runOnce({ settings, args, task, cwd, timeoutMs, signal }) {
  const sandbox = new LocalSandbox({ mode: 'local', root: cwd, inheritEnv: false, env: settings.env, timeoutMs })
  const profile = createShellSubagentProfile({ id: 'tirion', name: 'Tirion', runtime: 'code-agent', command: settings.bin, args, cwd, timeoutMs, env: settings.env })
  try {
    const result = await new CommandSubagentRunner({ defaultTimeoutMs: timeoutMs }).run({ task, profile, sandbox, cwd, timeoutMs, signal, traceValueFree: true })
    return {
      status: result.status,
      exitCode: result.exitCode,
      durationMs: result.durationMs,
      timedOut: result.timedOut,
      summary: tail(result.stdout),
      error: tail(result.stderr),
      session: sessionAfterDrop(result)
    }
  } catch (error) {
    if (signal?.aborted) throw error
    return failedRun(error.message)
  } finally {
    await sandbox.dispose?.()
  }
}

// Waits, but never longer than the time left for the whole call. Each wait is longer than the last.
async function pauseBeforeReconnect({ waitMs, remainingMs, signal }) {
  const wait = Math.min(waitMs, Math.max(0, remainingMs))
  await sleep(wait, signal)
  if (signal?.aborted) throw signal.reason ?? new Error('Aborted')
  return wait
}

const timedOutRun = () => ({ ...failedRun('The time limit for this Tirion call ran out while reconnecting.'), status: 'timed_out', timedOut: true })

const attemptFor = (task, session) => (session
  ? { args: ['--resume', session, '--prompt', CONTINUE_PROMPT], task: CONTINUE_PROMPT }
  : { args: ['--prompt', task], task })

// Hands one task to Tirion headless (`tirion --prompt`) through Omega's CommandSubagentRunner.
// When its connection drops and it names its session, that session is continued with
// `--resume <session> --prompt ...` up to `reconnect.maxAttempts` times, each after a longer wait, all inside `timeoutMs`.
// `resume` ({ session, reconnects, usedMs }) continues a session saved before a restart.
// `onSession` is told the session as soon as it is known, and `onReconnect` before each new attempt.
// The result is plain data; nothing here repairs anything.
export async function runTirion({ settings, task, cwd, timeoutMs, signal, resume = null, reconnect = {}, onSession, onReconnect }) {
  // A bare name would be looked up through PATH, which may contain folders anyone can write to.
  if (!isAbsolute(settings.bin)) return failedRun('TESTY_TIRION_BIN must be the full path to the Tirion program, not a bare name')
  const { maxAttempts, waitMs } = { ...RECONNECT_DEFAULTS, ...reconnect }
  const startedAt = Date.now()
  const usedMs = () => (resume?.usedMs ?? 0) + Date.now() - startedAt
  let reconnects = resume ? resume.reconnects + 1 : 0
  let attempt = attemptFor(task, resume?.session)
  if (resume) onReconnect?.({ attempt: reconnects, session: resume.session, waitMs: 0, afterRestart: true })
  for (;;) {
    const remainingMs = timeoutMs - usedMs()
    if (remainingMs <= 0) return { ...timedOutRun(), reconnects }
    const run = await runOnce({ settings, ...attempt, cwd, timeoutMs: remainingMs, signal })
    if (!run.session || reconnects >= maxAttempts) return { ...run, reconnects }
    await onSession?.({ session: run.session, reconnects, usedMs: usedMs() })
    const wait = await pauseBeforeReconnect({ waitMs: waitMs * 2 ** reconnects, remainingMs: timeoutMs - usedMs(), signal })
    reconnects++
    onReconnect?.({ attempt: reconnects, session: run.session, waitMs: wait, afterRestart: false })
    attempt = attemptFor(task, run.session)
  }
}
