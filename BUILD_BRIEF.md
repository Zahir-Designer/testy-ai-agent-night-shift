# TESTY

TESTY investigates unreliable automated tests, proposes a small repair when it can show the cause, and gives developers the evidence they need to review the change.

## First scenario

Use an expense app with two browser tests. The approval test expects a pending expense to become Approved. The rejection test expects a pending expense to become Rejected. Each action works on a fresh pending claim. When the tests accidentally share a claim, the first decision wins and the other test can fail because the app correctly refuses a second decision.

## First working run

1. Use Tirion as the main coding tool. Create a small Node.js project with an expense demo and Playwright tests. Use the published Omega packages under the `@future-agi` scope.
2. Have the investigation agent run the tests alone, in parallel with a shared claim, and in parallel with separate claims. Start each attempt with fresh test data. Keep the app build and browser fixed. Record the claim ID, action order, expected status, actual status, timestamp, and result. Start with 30 attempts per setup and record actual results.
3. Have the repair agent give Tirion the test files and evidence when the shared claim explains the failure. Tirion should propose a test-only change that creates a pending claim for each test. Keep the tests' expected outcomes intact.
4. Rerun both tests together on the proposed patch. Also deliberately make Reject leave its claim pending in the test environment and require the rejection check to catch that failure. Run the surrounding tests and record those results.
5. Produce a Markdown morning report and a timestamped run log. Include the actual before-and-after counts, the cause and its evidence, verification results, the proposed patch, and one clear next action for the developer. If the evidence is inconclusive, report the missing evidence. If a fresh pending claim still fails, flag a possible application bug.

## Recovery and review

- Save the investigation evidence, repair status, and review artifact so Omega resumes after a process restart from the last completed step. Use a stable issue identifier and reuse an existing draft PR when resuming publication.
- Offer the verified patch locally. With an explicitly configured repository and GitHub publishing enabled, open a draft PR after verification. Include the evidence and report any pending or failed checks. The developer decides whether to merge. The team's existing release process handles deployment.
- Use the public repository's SonarQube Cloud quality gate for the Night Shift entry. Capture a real unattended run of at least six consecutive hours and record a separate stop-and-resume demonstration.

## Done when

- The report shows a shared-claim failure reproduced on the same app version, the claim IDs and action order, and the corresponding comparison with separate claims.
- The proposed patch passes the repeated test and preserves the ability to catch a broken rejection.
- The job can resume from saved evidence after interruption, and repeating the publication step cannot create a second draft PR for the same finding.
