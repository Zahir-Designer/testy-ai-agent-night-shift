// A stand-in for the Playwright CLI, used only by the crew's own tests so they need no browser.
// It reads the spec's text to decide what the app would do, then writes a Playwright JSON report
// whose attachments carry the same app-events the real sample fixture attaches.
import { appendFileSync, existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'

// Nothing from the command line or the environment is trusted: each path is checked before it is used.
function specInWorkingDirectory(argument) {
  const refusal = new Error(`fake Playwright only runs a .spec.mjs file directly inside the working directory, not "${argument}"`)
  const path = resolve(process.cwd(), String(argument))
  if (dirname(path) !== process.cwd() || !basename(path).endsWith('.spec.mjs')) throw refusal
  // A link must not lead out of the working directory either.
  if (!existsSync(path) || dirname(realpathSync(path)) !== realpathSync(process.cwd())) throw refusal
  return path
}

// An output file must have the expected name and sit under the system temporary folder.
function outputInTemporaryFolder(name, value, suffix) {
  const path = resolve(String(value ?? ''))
  const inside = relative(realpathSync(tmpdir()), join(realpathSync(dirname(path)), basename(path)))
  if (!path.endsWith(suffix) || inside.startsWith('..') || isAbsolute(inside)) {
    throw new Error(`fake Playwright only writes ${name} files named *${suffix} under the temporary folder, not "${value}"`)
  }
  return path
}

const [, , , specArgument, flag, grep] = process.argv
const file = specInWorkingDirectory(specArgument)
const reportFile = outputInTemporaryFolder('report', process.env.PLAYWRIGHT_JSON_OUTPUT_FILE, 'report.json')
const logFile = outputInTemporaryFolder('log', process.env.FAKE_PW_LOG, '.log')
const text = readFileSync(file, 'utf8')
const seed = Number(process.env.TESTY_LATENCY_SEED)
const variant = process.env.TESTY_APP_VARIANT || (text.includes("appVariant: 'broken-reject'") ? 'broken-reject' : 'normal')
const sharedClaim = text.includes('beforeAll(')
const earlyWait = text.includes('waitForTimeout')
const titles = [...text.matchAll(/\btest\(\s*'([^']*)'/g)].map(match => match[1])
const lineOf = title => text.slice(0, text.indexOf(`'${title}'`)).split('\n').length
const describe = /\btest\.describe\(\s*'([^']*)'/.exec(text)?.[1]
// Like the real runner, --grep is a regular expression tested against the FULL title:
// file, describe name and test title joined by single spaces.
const fullTitle = title => [basename(file), ...(describe ? [describe] : []), title].join(' ')
const selected = flag === '--grep' ? titles.filter(title => new RegExp(grep).test(fullTitle(title))) : titles

appendFileSync(logFile, `${process.cwd()}|${basename(file)}|${grep ?? 'all'}|${seed}|${variant}\n`)

const claims = new Map()
let seq = 0
const event = fields => ({ seq: ++seq, at: seq, ...fields })

function simulate(title, index) {
  const claimId = sharedClaim ? 1 : index + 1
  const action = /reject/i.test(title) ? 'reject' : 'approve'
  const status = claims.get(claimId) ?? 'Pending'
  const events = [event({ kind: 'view', claimId, status })]
  if (status !== 'Pending') return { events, ok: false, error: 'Timeout waiting for the button' }
  const applied = variant === 'broken-reject' && action === 'reject' ? 'Pending' : (action === 'reject' ? 'Rejected' : 'Approved')
  const late = earlyWait && seed % 2 === 1
  if (late) events.push(event({ kind: 'view', claimId, status: 'Pending' }))
  events.push(event({ kind: 'decide', claimId, action, before: 'Pending', after: applied }))
  claims.set(claimId, applied)
  if (!late) events.push(event({ kind: 'view', claimId, status: applied }))
  return { events, ok: applied !== 'Pending' && !late, error: 'expect(received).toBe(expected)' }
}

const specs = selected.map((title, index) => {
  const { events, ok, error } = simulate(title, index)
  const result = {
    status: ok ? 'passed' : 'failed',
    duration: 5,
    ...(ok ? {} : { error: { message: error, location: { line: lineOf(title) + 1 } } }),
    attachments: [
      { name: 'app-events', contentType: 'application/json', body: Buffer.from(JSON.stringify(events)).toString('base64') },
      { name: 'browser-version', contentType: 'text/plain', body: Buffer.from('chromium 0.0.0-fake').toString('base64') }
    ]
  }
  return { title, line: lineOf(title), tests: [{ results: [result] }] }
})

writeFileSync(reportFile, JSON.stringify({ suites: [{ specs }], errors: [] }))
await new Promise(resolve => setTimeout(resolve, Number(process.env.FAKE_PW_DELAY_MS ?? 0)))
process.exitCode = specs.some(spec => spec.tests[0].results[0].status !== 'passed') ? 1 : 0
