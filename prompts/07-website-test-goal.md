# Tirion task 7: a website test must check what the person asked for

Read sections 2, 5 and 11 of TESTY_RULES.md. A real try found this bug. The person asked for "The claim's status says Pending, and there is an Approve button and a Reject button". The test that was written only checked that a heading exists, so it would pass on a broken page.

Cause: console/website-test.mjs calls `buildTask(job.target)`, but `target` holds only the address. `goal` and `expected` are never sent, and JSON.stringify silently drops them.

1. Start with a failing test at the level of the whole job: the task handed to the fake Tirion must contain the address, the goal and the expected result exactly as typed.
2. Fix the cause. `buildTask` must refuse to build a task when any of the three is missing or empty.
3. Ask Tirion to check every separate thing the person expects, each with its own `expect`, with a short comment before each one that quotes the part of the expected result it covers, in the form `// Checks: "..."`.
4. Before showing the test, TESTY rejects one in which a `// Checks:` comment is missing, quotes words the person did not write, or is not followed by an `expect`. Allow one automatic second attempt that names the problem; then stop with a clear message.
5. On the review screen, show the expected result beside a plain list of what the test checks, taken from those comments, with the question "Does this cover everything you expect?" Say clearly that TESTY cannot judge this by itself.
6. Look for the same kind of bug elsewhere in console/ and crew/: a value the user gave that is silently dropped on the way to Tirion.

Working notes: never read, list or write any `.env*` file. One shell command at a time, each under 60 seconds. Ports 4180 and 4173 are in use: leave them alone. Do not touch runs/, console/runs/, sample/, demo/ or TESTY_RULES.md. No live Tirion calls and no commits. Update the README files if behavior changed. Finish with what passed and what failed.
