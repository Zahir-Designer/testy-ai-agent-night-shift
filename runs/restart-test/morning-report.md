# Morning report: shift restart-test

## What needs you
1. app-bug.spec.mjs: the test is right and the app is wrong. Fix the app's Reject handler (`demo/server.mjs`); do not edit the test.
2. shared-claim.spec.mjs: review `patches/c0001-shared-claim.diff` and apply it yourself if you agree.
3. early-check.spec.mjs: collect more evidence. No failure was observed in any attempt, so there is nothing to explain yet.

Tirion has proposed 1 patch; 1 passed verification and 1 cleared the quality gate and wait for your review. Nothing was merged, pushed or published.

The sample tests in `sample/` contain faults that were placed there on purpose, so that TESTY has something real to find.

## Time
- Status: finished. Patrols finished: 1 of 1.
- Unattended work: 1m 48s of a 15m 00s shift, in 2 sessions (longest 1m 20s). Nobody was asked for input.
- Wall clock since the first start: 2m 12s. Downtime, not counted as work: 25s across 1 interruption.
- Finished steps reused after a restart instead of repeated: 11.
- Last resume: reused 2 finished roles and 11 finished steps; continued at step p001/verifier/shared-claim.
- Tirion reconnects after a dropped connection: 0 in 1 finished Tirion call. A reconnect continues the same session and counts as one call.

## Pull requests
Publishing is off: this shift was not started with --publish. Verified patches were kept in `patches/`. Nothing was pushed and no pull request was opened.

## What each test did

### shared-claim.spec.mjs

**In plain words:** "reject moves a pending claim to Rejected" passes alone (3 of 3 runs). It fails every time after "approve moves a pending claim to Approved" has run (3 of 3 runs). The app is fine. The tests get in each other's way.

**Cause: shared-data.** Every test passed alone. Together, "reject moves a pending claim to Rejected" opened claim #1 after "approve moves a pending claim to Approved" had already approved it (it showed Approved). (Same conclusion in 1 of 1 patrol.)

- What failed: `sample/shared-claim.spec.mjs`, line 19.
- When: started 2026-12-23T12:32:33.558Z, finished 2026-12-23T12:32:51.268Z; round 1.
- Conditions: app fixture e6d769eab65a, browser chromium 159.0.8154.113, seeds 1-3, one worker, no retries, a fresh app and fresh data for every attempt; app variant as set by the test file (the Investigator forces none).

- Alone, "approve moves a pending claim to Approved": passed 3 of 3 attempts (100%): **none seen** (0 failures in 3 attempts).
- Alone, "reject moves a pending claim to Rejected": passed 3 of 3 attempts (100%): **none seen** (0 failures in 3 attempts).
- Together, "approve moves a pending claim to Approved": passed 3 of 3 attempts (100%): **none seen** (0 failures in 3 attempts).
- Together, "reject moves a pending claim to Rejected": passed 0 of 3 attempts (0%): **every time** (3 failures in 3 attempts).

- Clean run chance before the repair: 0 of 3 whole-file runs had every test pass (0%).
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

  // Each test gets its own fresh pending claim, so tests do not share data.
  test.beforeEach(async ({ app }) => {
    claimId = await app.createClaim()
  })

```

Patched test: passed 20 of 20 repeated runs. Broken Reject app still caught in 3 of 3 runs.
Verifier: **verified**

Gate decision: **ready-for-review** (the quality gate is passed).

### early-check.spec.mjs

**In plain words:** TESTY cannot yet say why this test fails, or whether it fails at all, so it changed nothing.

**Cause: inconclusive.** No failure was observed in any attempt, so there is nothing to explain yet. (Same conclusion in 1 of 1 patrol.)

- What failed: no failing line was recorded in `sample/early-check.spec.mjs`.
- When: started 2026-12-23T12:32:51.280Z, finished 2026-12-23T12:32:54.555Z; round 1.
- Conditions: app fixture e6d769eab65a, browser chromium 159.0.8154.113, seeds 1-3, one worker, no retries, a fresh app and fresh data for every attempt; app variant as set by the test file (the Investigator forces none).

- Alone, "reject is saved and shown as Rejected": passed 3 of 3 attempts (100%): **none seen** (0 failures in 3 attempts).

- Clean run chance before the repair: 3 of 3 whole-file runs had every test pass (100%).
- Clean run chance after the repair: not measured, because no repair has been checked yet.

### app-bug.spec.mjs

**In plain words:** The test is right and the app is wrong. The app did not do what it was asked, so the test fails every time. A developer needs to fix the app.

**Cause: app-bug.** reject works on a fresh claim failed in every attempt on a fresh claim, and the app logged the decision without changing the claim. (Same conclusion in 1 of 1 patrol.)

- What failed: `sample/app-bug.spec.mjs`, line 17.
- When: started 2026-12-23T12:32:54.567Z, finished 2026-12-23T12:33:32.549Z; round 1.
- Conditions: app fixture e6d769eab65a, browser chromium 159.0.8154.113, seeds 1-3, one worker, no retries, a fresh app and fresh data for every attempt; app variant as set by the test file (the Investigator forces none).

- Alone, "approve works on a fresh claim": passed 3 of 3 attempts (100%): **none seen** (0 failures in 3 attempts).
- Alone, "reject works on a fresh claim": passed 0 of 3 attempts (0%): **every time** (3 failures in 3 attempts).
- Together, "approve works on a fresh claim": passed 3 of 3 attempts (100%): **none seen** (0 failures in 3 attempts).
- Together, "reject works on a fresh claim": passed 0 of 3 attempts (0%): **every time** (3 failures in 3 attempts).

- Clean run chance before the repair: 0 of 3 whole-file runs had every test pass (0%).
- Clean run chance after the repair: not measured, because no repair has been checked yet.

Evidence: in a failing attempt (alone, seed 1) the app recorded reject on claim #1 (Pending to Pending); claim IDs seen: #1.

## Quality gate
Quality gate: **passed**. SonarQube Cloud quality gate reports OK. Open issues: 0.

## What went wrong
- The process stopped without notice at 2026-12-23T12:33:53.555Z and resumed at 2026-12-23T12:34:18.084Z; that downtime (25s) is not counted as work.
