#!/usr/bin/env node
// A stand-in for `tirion --prompt`, used only by the crew's own tests and the short local patrol.
// FAKE_TIRION_MODE: ok (default), fail, hang, no-change, skip-test or other-file.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'

const prompt = process.argv[process.argv.indexOf('--prompt') + 1] ?? ''
const file = /^Repair one flaky Playwright test\. Test file: (\S+)/m.exec(prompt)?.[1]
const mode = process.env.FAKE_TIRION_MODE ?? 'ok'
if (process.env.FAKE_TIRION_LOG) appendFileSync(process.env.FAKE_TIRION_LOG, `${file}|${mode}\n`)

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

if (mode === 'fail') {
  console.error('fake Tirion: simulated failure')
  process.exit(3)
}
if (mode === 'hang') await new Promise(resolve => setTimeout(resolve, 60_000))
if (mode === 'other-file') writeFileSync('support/extra.mjs', '// not allowed\n')
if (mode === 'skip-test') writeFileSync(file, `${readFileSync(file, 'utf8')}\ntest.skip('x', async () => {})\n`)
if (mode === 'ok' && FIXES[file]) writeFileSync(file, FIXES[file])
console.log(`fake Tirion finished (${mode})`)
