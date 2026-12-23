import { test, expect } from './support/app.mjs'

test.describe('expense decisions', () => {
  let claimId

  // Each test gets its own fresh pending claim, so no test depends on another's decision.
  test.beforeEach(async ({ app }) => {
    claimId = await app.createClaim()
  })

  test('approve moves a pending claim to Approved', async ({ page }) => {
    await page.goto(`/claims/${claimId}`)
    await page.getByRole('button', { name: 'Approve', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Approved')
  })

  test('reject moves a pending claim to Rejected', async ({ page }) => {
    await page.goto(`/claims/${claimId}`)
    await page.getByRole('button', { name: 'Reject', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Rejected')
  })
})
