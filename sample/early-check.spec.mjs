import { test, expect } from './support/app.mjs'

// The app takes a variable amount of time to save a decision.
test.use({ appLatency: { minMs: 60, maxMs: 420 } })

test('reject is saved and shown as Rejected', async ({ page, app }) => {
  const claimId = await app.createClaim()
  await page.goto(`/claims/${claimId}`)
  await page.getByRole('button', { name: 'Reject', exact: true }).click()
  // Wait for the app to finish saving the decision, rather than guessing how long it takes.
  await app.server.idle()
  await page.goto(`/claims/${claimId}`)
  const status = await page.getByRole('status').innerText()
  expect(status).toBe('Rejected')
})
