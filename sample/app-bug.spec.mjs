import { test, expect } from './support/app.mjs'

// This suite runs against the app variant in which Reject leaves the claim Pending.
test.use({ appVariant: 'broken-reject' })

test('approve works on a fresh claim', async ({ page, app }) => {
  const claimId = await app.createClaim()
  await page.goto(`/claims/${claimId}`)
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Approved')
})

test('reject works on a fresh claim', async ({ page, app }) => {
  const claimId = await app.createClaim()
  await page.goto(`/claims/${claimId}`)
  await page.getByRole('button', { name: 'Reject', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Rejected')
})
