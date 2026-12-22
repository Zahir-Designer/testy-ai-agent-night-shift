# TESTY morning report

Run: 2026-12-22T20-49-36-583Z-3b0db56d
Fixture SHA-256: 789c9a72078d455536ea5c5b1fb40281f0b9de7ff6062addd2fa7dbf64196536
Chrome: 159.0.8154.113

Change the test setup: create a fresh pending claim for each test. Keep Approved and Rejected expectations unchanged.

- fresh-reject: 2 passed, 0 test failures, 2 assertions
- shared: 4 passed, 4 test failures, 8 assertions
- isolated: 8 passed, 0 test failures, 8 assertions
- broken-reject: 0 passed, 2 test failures, 2 assertions

Shared trials deliberately order two pages opened on the same Pending claim; this demonstrates interference, not an unbiased race-frequency estimate. IDs are scoped to each trial fixture. Expected failures are assertion outcomes, not infrastructure errors.

Advice only: create a claim in each test before navigating; retain the original status expectations. No patch was applied. No PR, Sonar gate, or qualification run was retrieved or claimed.
