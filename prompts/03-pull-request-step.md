# Tirion task 3: the pull request step

TESTY_RULES.md is the authority, especially sections 2, 3, 8, 9 and 11. Read README.md and crew/ first. Plan, then build.

## First: a dropped connection must not lose a repair
In a live trial, Tirion's model connection dropped after 48 seconds ("provider stream failed ... next: retry it in the session with `tirion --resume <session>`"). The Fixer gave up and marked the repair needs-human, although Tirion was halfway through.
- When Tirion exits with a dropped connection and names its session, continue that session with `--resume <session> --prompt <short continue instruction>`, up to 3 times, with a growing wait, inside the same total time limit. This counts as one Tirion call. Any other failure keeps today's behavior.
- Save the session name as soon as it is known, so a restarted shift continues it too.
- Record each reconnect in the log and count them in the morning report.
- Tell Tirion in the repair task to edit only the one test file and not to run the tests: the independent Verifier does that. This also makes each call shorter.
- Never keep a half-finished edit: a repair is proposed only when Tirion finishes normally.
Add tests with the fake Tirion for: reconnects then finishes, never recovers, and a restart in between.

## Also: close a loophole in the patch review
`withoutLineComment` in crew/patch-review.mjs cuts a line at the first `//`, so `await page.goto('http://x'); await page.waitForTimeout(500)` hides its fixed pause. A `//` inside a string is not a comment. Start with a failing test, then fix it without a pattern that can backtrack.

## Pull request step
Add a Publisher after the Verifier. It is off unless TESTY_GITHUB_REPO is set and publishing is enabled. It commits only the verified test change to a branch named `testy/<finding-id>`, pushes that branch and opens one draft pull request holding the evidence. A stable finding ID and saved PR reference prevent duplicates after a restart. The Gatekeeper then reads the SonarQube result for that pull request and records ready for review or on hold. Never push to main, never merge, never force push. Use the installed gh CLI without reading or logging its token.

## The gate must judge the repair itself
The quality gate on `main` says nothing about a new repair. When a pull request exists, the Gatekeeper must read the SonarQube result for that pull request, wait a bounded time for the analysis to appear, and check that the analysis is for the commit that was pushed. A missing, old or unfinished result is `unknown` and stays on hold. Later rounds check it again. If SonarQube fails the pull request, record its open issues and hand them to Tirion as a new repair attempt within the existing call limit. The new patch must pass the Verifier again before the same branch is updated.

If publishing is off, keep today's behavior and say so plainly in the report.

## Pull request text
Plain English, in this order: what failed and how often, why, what changed, the proof (repeated runs and the broken-app result), the SonarQube result, and what the developer should do. Say that the sample tests contain faults placed there on purpose.

## Judges may repeat the restart test on a clean computer
- Add `npm run check`, which reports Node, Chrome, Tirion, GitHub and SonarQube as ready or gives the one step needed. It never prints a secret.
- README: a short section with one command to start, how to stop it in the middle of a job, one command to resume, and what to look for in the log and report.
- After a resume, print which saved steps were reused and which step continued.
- README and morning report state that the sample faults were placed there on purpose.

Working notes: never read, list or write any `.env*` file, including through wildcards or `ls -a`. One shell command at a time, short output, each under 60 seconds. Run test files separately.

## Limits
No real pushes, pull requests or live Tirion calls during this build; test with a fake `gh` and a fake SonarQube response. Cover a restart between push, pull request creation and saving its reference: no duplicate branch, commit or pull request. Do not touch runs/ or console/runs/. No commits. Finish with what passed and what failed.
