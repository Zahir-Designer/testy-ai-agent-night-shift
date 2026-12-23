#!/usr/bin/env node
// A stand-in for `tirion --prompt`, used only by the crew's own tests and the short local patrol.
// FAKE_TIRION_MODE: ok (default), fail, hang, no-change, skip-test, other-file,
// drop:<N> (the first N calls for a file lose their connection after a half-finished edit and name their session)
// drop-nameless (the connection drops without naming a session), followup-skip (see below),
// signed-out (every call says the model sign-in is missing) or signed-out:<N> (only the first N calls do, then it works).
// A resumed call (`--resume <session> --prompt ...`) is told which file it is repairing by its session name.
// The sign-in check (a prompt starting "TESTY sign-in check") is logged as "sign-in-check" and answers in every mode
// except signed-out*, fail and hang, so the modes made for repairs do not change it.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'

const argAfter = name => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined)
const session = argAfter('--resume')
const prompt = argAfter('--prompt') ?? ''
const isSignInCheck = prompt.startsWith('TESTY sign-in check')
const file = isSignInCheck ? 'sign-in-check' : session ? session.replace(/^fake-/, '') : /^Repair one flaky Playwright test\. Test file: (\S+)/m.exec(prompt)?.[1]
const mode = process.env.FAKE_TIRION_MODE ?? 'ok'
const logFile = process.env.FAKE_TIRION_LOG
const earlierCalls = logFile && existsSync(logFile) ? readFileSync(logFile, 'utf8').split('\n').filter(Boolean) : []
const callsSoFar = earlierCalls.filter(line => line.startsWith(`${file}|`)).length
if (logFile) appendFileSync(logFile, `${file}|${mode}${session ? '|resume' : ''}\n`)

const signedOut = mode === 'signed-out' || (mode.startsWith('signed-out:') && earlierCalls.length < Number(mode.slice('signed-out:'.length)))
if (signedOut) {
  console.error('tirion: session sess_fake0123456789abcd\ntirion: failed after 0s, no tool calls, session sess_fake0123456789abcd\nerror: Claude Code isn\'t signed in · sign in with `claude auth login`')
  process.exit(1)
}
if (isSignInCheck && mode !== 'fail' && mode !== 'hang') {
  console.log('fake Tirion is answering')
  process.exit(0)
}

const separate = title => `  test('${title}', async ({ page, app }) => {\n    const claimId = await app.createClaim()\n    await page.goto(\`/claims/\${claimId}\`)\n`
const FIXES = {
  'shared-claim.spec.mjs': `import { test, expect } from './support/app.mjs'

test.describe('expense decisions', () => {
${separate('approve moves a pending claim to Approved')}    await page.getByRole('button', { name: 'Approve', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Approved')
  })

${separate('reject moves a pending claim to Rejected')}    await page.getByRole('button', { name: 'Reject', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Rejected')
  })
})
`,
  'early-check.spec.mjs': `import { test, expect } from './support/app.mjs'

// The app takes a variable amount of time to save a decision.
test.use({ appLatency: { minMs: 60, maxMs: 420 } })

${separate('reject is saved and shown as Rejected')}    await page.getByRole('button', { name: 'Reject', exact: true }).click()
    await expect.poll(async () => {
      await page.reload()
      return page.getByRole('status').innerText()
    }, { timeout: 5000 }).toBe('Rejected')
  })
`
}

function dropConnection(namesSession) {
  appendFileSync(file, '\n// half-finished edit\n')
  console.error(`fake Tirion: provider stream failed: connection reset${namesSession ? `\nnext: retry it in the session with \`tirion --resume fake-${file}\`` : ''}`)
  process.exit(1)
}

if (mode === 'drop-nameless') dropConnection(false)
if (mode.startsWith('drop:') && callsSoFar < Number(mode.slice('drop:'.length))) dropConnection(true)
if (mode === 'fail') {
  console.error('fake Tirion: simulated failure')
  process.exit(3)
}
if (mode === 'hang') await new Promise(resolve => setTimeout(resolve, 60_000))
if (mode === 'other-file') writeFileSync('support/extra.mjs', '// not allowed\n')
if (mode === 'skip-test') writeFileSync(file, `${readFileSync(file, 'utf8')}\ntest.skip('x', async () => {})\n`)
if ((mode === 'ok' || mode === 'followup-skip' || mode.startsWith('drop:') || mode.startsWith('signed-out:')) && FIXES[file]) writeFileSync(file, FIXES[file])
// A follow-up repair, asked for because SonarQube failed the pull request, adds its own visible change
// (or, in mode followup-skip, a skipped test, which the Verifier must turn down).
if (prompt.includes('SonarQube failed the pull request')) appendFileSync(file, mode === 'followup-skip' ? "\ntest.skip('x', async () => {})\n" : '// addressed the SonarQube findings\n')
console.log(`fake Tirion finished (${mode})`)
