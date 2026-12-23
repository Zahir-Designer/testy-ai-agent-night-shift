# Morning report: shift night-1

## What needs you
1. app-bug.spec.mjs: the test is right and the app is wrong. Fix the app's Reject handler (`demo/server.mjs`); do not edit the test.
2. shared-claim.spec.mjs: SonarQube passed draft pull request #1 (https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/1). Read it, and merge it yourself if you agree.
3. early-check.spec.mjs: SonarQube passed draft pull request #2 (https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/2). Read it, and merge it yourself if you agree.

Tirion has proposed 2 patches; 2 passed verification, 2 draft pull requests are open and 2 passed SonarQube and wait for your review. Nothing was merged.

The sample tests in `sample/` contain faults that were placed there on purpose, so that TESTY has something real to find.

## Time
- Status: finished. Patrols finished: 22.
- Unattended work: 6h 30m of a 6h 30m shift, in 1 session (longest 6h 30m). Nobody was asked for input.
- Wall clock since the first start: 6h 30m. Downtime, not counted as work: 0s across 0 interruptions.
- Finished steps reused after a restart instead of repeated: 0.
- Tirion reconnects after a dropped connection: 0 in 2 finished Tirion calls. A reconnect continues the same session and counts as one call.

## Pull requests
Publishing: **on**. Each verified patch is committed to its own `testy/` branch, pushed (never to main, never forced) and opened as one draft pull request. TESTY never merges.

## What each test did

### shared-claim.spec.mjs

**In plain words:** "reject moves a pending claim to Rejected" passes alone (132 of 132 runs). It fails every time after "approve moves a pending claim to Approved" has run (132 of 132 runs). The app is fine. The tests get in each other's way.

**Cause: shared-data.** Every test passed alone. Together, "reject moves a pending claim to Rejected" opened claim #1 after "approve moves a pending claim to Approved" had already approved it (it showed Approved). (Same conclusion in 22 of 22 patrols.)

- What failed: `sample/shared-claim.spec.mjs`, line 19.
- When: started 2026-12-23T05:36:50.053Z, finished 2026-12-23T12:01:13.688Z; round 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22.
- Conditions: app fixture e6d769eab65a, browser chromium 159.0.8154.113, seeds 1-6, 7-12, 13-18, 19-24, 25-30, 31-36, 37-42, 43-48, 49-54, 55-60, 61-66, 67-72, 73-78, 79-84, 85-90, 91-96, 97-102, 103-108, 109-114, 115-120, 121-126, 127-132, one worker, no retries, a fresh app and fresh data for every attempt; app variant as set by the test file (the Investigator forces none).

- Alone, "approve moves a pending claim to Approved": passed 132 of 132 attempts (100%): **none seen** (0 failures in 132 attempts).
- Alone, "reject moves a pending claim to Rejected": passed 132 of 132 attempts (100%): **none seen** (0 failures in 132 attempts).
- Together, "approve moves a pending claim to Approved": passed 132 of 132 attempts (100%): **none seen** (0 failures in 132 attempts).
- Together, "reject moves a pending claim to Rejected": passed 0 of 132 attempts (0%): **every time** (132 failures in 132 attempts).

- Clean run chance before the repair: 0 of 132 whole-file runs had every test pass (0%).
- Clean run chance after the repair: 20 of 20 proof runs had every test pass (100%).

- Test that changed the record: "approve moves a pending claim to Approved" (it approved claim #1).
- Test that suffered: "reject moves a pending claim to Rejected" (it found claim #1 already Approved).

Evidence: in a failing attempt (together, seed 1) the app recorded no decision; claim IDs seen: #1.

Tirion changed only `sample/shared-claim.spec.mjs`: 2 lines added, 2 removed (`patches/c0001-shared-claim.diff`).

Before:
```js
test.describe('expense decisions', () => {
  let claimId

  // One pending claim is created for the whole file and both tests use it.
  test.beforeAll(async ({ app }) => {
    claimId = await app.createClaim()
  })

```
After:
```js
test.describe('expense decisions', () => {
  let claimId

  // Each test gets its own fresh pending claim, so no test depends on another's decision.
  test.beforeEach(async ({ app }) => {
    claimId = await app.createClaim()
  })

```

Patched test: passed 20 of 20 repeated runs. Broken Reject app still caught in 3 of 3 runs.
Verifier: **verified**

Branch `testy/shared-claim-06e84f59` (pushed); draft pull request #1 (open): https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/1.

SonarQube result for the pushed commit: **passed**. SonarQube Cloud quality gate reports OK. Open issues: 0.

Gate decision: **ready-for-review** (SonarQube says passed for pull request #1).

### early-check.spec.mjs

**In plain words:** The test sometimes looks at the screen before the app has finished saving. It failed in 57 of 132 runs when run alone. The app works.

**Cause: early-check.** The test looked at a claim that was still Pending, and the app saved the decision afterwards. (Same conclusion in 21 of 22 patrols.)

- Round 2 reached a different cause than round 1: it changed from inconclusive to early-check.

- What failed: `sample/early-check.spec.mjs`, line 13.
- When: started 2026-12-23T05:37:24.192Z, finished 2026-12-23T12:01:20.452Z; round 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22.
- Conditions: app fixture e6d769eab65a, browser chromium 159.0.8154.113, seeds 1-6, 7-12, 13-18, 19-24, 25-30, 31-36, 37-42, 43-48, 49-54, 55-60, 61-66, 67-72, 73-78, 79-84, 85-90, 91-96, 97-102, 103-108, 109-114, 115-120, 121-126, 127-132, one worker, no retries, a fresh app and fresh data for every attempt; app variant as set by the test file (the Investigator forces none).

- Alone, "reject is saved and shown as Rejected": passed 75 of 132 attempts (56.8%): **frequent** (57 failures in 132 attempts).

- Clean run chance before the repair: 75 of 132 whole-file runs had every test pass (56.8%).
- Clean run chance after the repair: 20 of 20 proof runs had every test pass (100%).

Evidence: in a failing attempt (alone, seed 9) the app recorded reject on claim #1 (Pending to Rejected); claim IDs seen: #1.

Tirion changed only `sample/early-check.spec.mjs`: 4 lines added, 1 removed (`patches/c0002-early-check.diff`).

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

Patched test: passed 20 of 20 repeated runs. Broken Reject app still caught in 3 of 3 runs.
Verifier: **verified**

Branch `testy/early-check-b1f234cd` (pushed); draft pull request #2 (open): https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/2.

SonarQube result for the pushed commit: **passed**. SonarQube Cloud quality gate reports OK. Open issues: 0.

Gate decision: **ready-for-review** (SonarQube says passed for pull request #2).

### app-bug.spec.mjs

**In plain words:** The test is right and the app is wrong. The app did not do what it was asked, so the test fails every time. A developer needs to fix the app.

**Cause: app-bug.** reject works on a fresh claim failed in every attempt on a fresh claim, and the app logged the decision without changing the claim. (Same conclusion in 22 of 22 patrols.)

- What failed: `sample/app-bug.spec.mjs`, line 17.
- When: started 2026-12-23T05:37:31.253Z, finished 2026-12-23T12:02:36.971Z; round 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22.
- Conditions: app fixture e6d769eab65a, browser chromium 159.0.8154.113, seeds 1-6, 7-12, 13-18, 19-24, 25-30, 31-36, 37-42, 43-48, 49-54, 55-60, 61-66, 67-72, 73-78, 79-84, 85-90, 91-96, 97-102, 103-108, 109-114, 115-120, 121-126, 127-132, one worker, no retries, a fresh app and fresh data for every attempt; app variant as set by the test file (the Investigator forces none).

- Alone, "approve works on a fresh claim": passed 132 of 132 attempts (100%): **none seen** (0 failures in 132 attempts).
- Alone, "reject works on a fresh claim": passed 0 of 132 attempts (0%): **every time** (132 failures in 132 attempts).
- Together, "approve works on a fresh claim": passed 132 of 132 attempts (100%): **none seen** (0 failures in 132 attempts).
- Together, "reject works on a fresh claim": passed 0 of 132 attempts (0%): **every time** (132 failures in 132 attempts).

- Clean run chance before the repair: 0 of 132 whole-file runs had every test pass (0%).
- Clean run chance after the repair: not measured, because no repair has been checked yet.

Evidence: in a failing attempt (alone, seed 1) the app recorded reject on claim #1 (Pending to Pending); claim IDs seen: #1.

## Quality gate
Quality gate: **passed**. SonarQube Cloud quality gate reports OK. Open issues: 0.

## What went wrong
- Nothing failed so far.
