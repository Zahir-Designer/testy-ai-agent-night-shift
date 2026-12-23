> The sample tests in this repository contain faults that were placed there on purpose, so that TESTY has something real to find. This pull request is a draft written by TESTY with Tirion. Nothing has been merged.

## What failed and how often
`sample/shared-claim.spec.mjs` (line 19). It was tested from 2026-12-23T05:36:50.053Z to 2026-12-23T12:01:13.688Z.

- Alone, "approve moves a pending claim to Approved": passed 132 of 132 attempts (100%): **none seen** (0 failures in 132 attempts).
- Alone, "reject moves a pending claim to Rejected": passed 132 of 132 attempts (100%): **none seen** (0 failures in 132 attempts).
- Together, "approve moves a pending claim to Approved": passed 132 of 132 attempts (100%): **none seen** (0 failures in 132 attempts).
- Together, "reject moves a pending claim to Rejected": passed 0 of 132 attempts (0%): **every time** (132 failures in 132 attempts).

## Why
"reject moves a pending claim to Rejected" passes alone (6 of 6 runs). It fails every time after "approve moves a pending claim to Approved" has run (6 of 6 runs). The app is fine. The tests get in each other's way.

Every test passed alone. Together, "reject moves a pending claim to Rejected" opened claim #1 after "approve moves a pending claim to Approved" had already approved it (it showed Approved).

- Test that changed the record: "approve moves a pending claim to Approved" (it approved claim #1).
- Test that suffered: "reject moves a pending claim to Rejected" (it found claim #1 already Approved).

## What changed
Tirion changed only `sample/shared-claim.spec.mjs`.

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

## The proof
- The repaired test passed 20 of 20 repeated runs, under the same conditions in which it failed before.
- Against an app whose Reject button was deliberately broken, the repaired test failed as it should in 3 of 3 runs, so it still catches a real bug.
- Clean run chance before the repair: 0 of 132 whole-file runs had every test pass (0%).
- Clean run chance after the repair: 20 of 20 proof runs had every test pass (100%).
This is what was measured. It does not mean the test can never be flaky again.

## SonarQube result
**passed.** SonarQube Cloud quality gate reports OK.
Open issues on this pull request: 0.

## What you should do
SonarQube passed this pull request. Read the change and the proof above. If you agree, mark it ready for review and merge it yourself; TESTY never merges.
