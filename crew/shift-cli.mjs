import { LockHeldError } from './lock.mjs'
import { parseOptions } from './options.mjs'
import { runShift } from './shift.mjs'

const controller = new AbortController()
for (const name of ['SIGINT', 'SIGTERM']) process.once(name, () => controller.abort(new Error(`Stopped by ${name}`)))

try {
  const options = parseOptions(process.argv.slice(2))
  const state = await runShift({ ...options, echo: true, signal: controller.signal, runsDir: process.env.TESTY_RUNS_DIR })
  console.log(`Shift ${state.id} ${state.status}. Report: runs/${state.id}/morning-report.md`)
} catch (error) {
  console.error(error.message)
  process.exitCode = error instanceof LockHeldError ? 2 : 1
}
