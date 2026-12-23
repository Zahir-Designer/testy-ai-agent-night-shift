import { test, expect } from './support/app.mjs'

test.describe('expense decisions', () => {
  // Each test creates its own pending claim so the tests do not share data.
  test('approve moves a pending claim to Approved', async ({ page, app }) => {
    const claimId = await app.createClaim()
    await page.goto(`/claims/${claimId}`)
    await page.getByRole('button', { name: 'Approve', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Approved')
  })

  test('reject moves a pending claim to Rejected', async ({ page, app }) => {
    const claimId = await app.createClaim()
    await page.goto(`/claims/${claimId}`)
    await page.getByRole('button', { name: 'Reject', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Rejected')
  })
})
