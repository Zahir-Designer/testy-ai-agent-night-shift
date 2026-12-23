> The sample tests in this repository contain faults that were placed there on purpose, so that TESTY has something real to find. This pull request is a draft written by TESTY with Tirion. Nothing has been merged.

## What failed and how often
`sample/early-check.spec.mjs` (line 13). It was tested from 2026-12-23T05:37:24.192Z to 2026-12-23T12:01:20.452Z.

- Alone, "reject is saved and shown as Rejected": passed 75 of 132 attempts (56.8%): **frequent** (57 failures in 132 attempts).

## Why
The test sometimes looks at the screen before the app has finished saving. It failed in 4 of 6 runs when run alone. The app works.

The test looked at a claim that was still Pending, and the app saved the decision afterwards.

## What changed
Tirion changed only `sample/early-check.spec.mjs`.

Before:
```js
  const claimId = await app.createClaim()
  await page.goto(`/claims/${claimId}`)
  await page.getByRole('button', { name: 'Reject', exact: true }).click()
  await page.waitForTimeout(250)
  await page.goto(`/claims/${claimId}`)
  const status = await page.getByRole('status').innerText()
  expect(status).toBe('Rejected')
```

After:
```js
  const claimId = await app.createClaim()
  await page.goto(`/claims/${claimId}`)
  await page.getByRole('button', { name: 'Reject', exact: true }).click()
  // Wait for the app to record the decision, not for a fixed time.
  await expect.poll(() => app.server.events.some(event =>
    event.kind === 'decide' && event.claimId === claimId && event.action === 'reject'
  )).toBe(true)
  await page.goto(`/claims/${claimId}`)
  const status = await page.getByRole('status').innerText()
  expect(status).toBe('Rejected')
```

## The proof
- The repaired test passed 20 of 20 repeated runs, under the same conditions in which it failed before.
- Against an app whose Reject button was deliberately broken, the repaired test failed as it should in 3 of 3 runs, so it still catches a real bug.
- Clean run chance before the repair: 75 of 132 whole-file runs had every test pass (56.8%).
- Clean run chance after the repair: 20 of 20 proof runs had every test pass (100%).
This is what was measured. It does not mean the test can never be flaky again.

## SonarQube result
**passed.** SonarQube Cloud quality gate reports OK.
Open issues on this pull request: 0.

## What you should do
SonarQube passed this pull request. Read the change and the proof above. If you agree, mark it ready for review and merge it yourself; TESTY never merges.
