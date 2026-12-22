# Tirion task 2: the TESTY night crew

Plan first, then build. This is a Night Shift hackathon entry: an Omega agent team that does a boring developer chore overnight. The chore is hunting unreliable browser tests. Tirion is the only component that writes repairs. Read BUILD_BRIEF.md, NIGHT_SHIFT.md, console/investigation.mjs and demo/server.mjs first. Use the installed @future-agi/omega-core 1.9.0 types in node_modules as the API reference. Never install anything from the @omega scope. Reference recipes in github.com/future-agi/omega: examples/cookbook/39-crash-safe-workflow, 41-nightly-scheduled-agent, 52-supervise-cli-subagents.

## What is missing today
console/ scripts clicks by itself. There is no real test file under investigation, no agent that repairs one, and no unattended shift.

## Build

1. `sample/`: a small realistic Playwright suite for the bundled expense app, run with the real Playwright test runner, installed Chrome channel, retries 0 and JSON reporter. Three suspects, each genuinely run:
   - `shared-claim.spec.mjs`: Approve and Reject tests accidentally use one shared pending claim. Each passes alone, and they interfere together. The cause must be a real test setup mistake, never Math.random or a forced failure.
   - `early-check.spec.mjs`: a test uses a fixed short wait then checks the status once, while the app saves a decision with realistic variable latency. Add an optional latency setting to demo/server.mjs, default off, so existing behavior is unchanged.
   - `app-bug.spec.mjs`: a correct test against an app variant where Reject is really broken. The right outcome is to report an app bug and never edit the test.
   Each attempt starts its own fixture on an ephemeral loopback port with fresh data. Record claim IDs and action order as evidence.

2. `crew/`: the Omega workflow, with four clearly separated roles and durable handoffs:
   - Investigator: runs each suspect alone and together, repeated, and classifies from observed evidence only: shared-data, early-check, app-bug or inconclusive.
   - Fixer: for shared-data or early-check only, delegates the edit to Tirion through Omega's CommandSubagentRunner (`tirion --prompt`, headless, bounded timeout), in an isolated copy of `sample/`, handing over the test file and evidence. No fallback canned patch: if Tirion fails, record it and mark needs-human. Tirion path and home come from TESTY_TIRION_BIN and TIRION_HOME, never hardcoded.
   - Verifier: independent of the Fixer. Rejects a patch that changes anything besides the one suspect test file, or that removes or weakens an expected outcome, adds skip/fixme/retries, or swallows errors. Then runs the patched test repeatedly under the same conditions, and also against a deliberately broken app, where it must still fail.
   - Gatekeeper: reads the real SonarQube Cloud quality gate and open issues over its web API using SONAR_PROJECT_KEY and optional SONAR_TOKEN. Status is passed, failed, or not-configured. Anything except passed holds the patch. It never merges, pushes or publishes.
   Save the proposed patch as a unified diff.

3. A shift runner, `npm run shift`, with options for shift id, duration (default 6.5 hours), interval between patrols and repetitions. Each patrol does real new test batches: re-measure original suspects and re-verify existing patches. Reuse a verified patch and do not call Tirion again for it. Bound Tirion calls per shift and back off after failures. Continue after an individual failure. Never ask for input. Use Omega's scheduling support if it suits this; otherwise a simple durable loop.

4. Durability: `npm run shift -- --resume <id>` continues the same shift from its last saved step after SIGKILL at any point. Finished steps and finished Tirion repairs are not repeated. Write atomically, and prevent two processes from running one shift. Record interruptions and downtime honestly; never count downtime as unattended work.

5. Evidence under `runs/<shift-id>/`: a readable timestamped `night-shift.log` with role names, structured JSON evidence, patches and `morning-report.md`. The report is short, plain English, honest and pleasant to read: what each test did with real counts, cause, what Tirion changed, whether the broken app is still caught, gate status, what went wrong, elapsed time, and exactly what needs the developer. Update it after every patrol. No secrets or home directory paths in any of it.

6. Node test-runner tests under `crew/`, covering classification, patch rejection rules, resume without repeated work after a SIGKILLed child process, lock handling, gate states and Tirion failure, using a small fake Tirion executable only in tests. Add `npm test` for all tests. Keep console/ working and its tests passing.

7. Update README.md: the four roles, setup, run, resume and the pull-the-plug test, and disclosure that Tirion is the main coding tool while Codex and Claude Code helped with planning, review and testing. Extend .env.example. Add an MIT LICENSE, copyright 2026 TESTY contributors.

## Working notes
Never read, list or write any `.env*` file through a shell command, including through a wildcard such as `console/*` or `ls -a`: the sandbox interrupts the session. Create or edit .env.example only with the file-writing tool, as the last step. Run one shell command at a time and keep its output short.

## Limits
Clean, small modules that would pass SonarQube: low complexity, no duplicated blocks, no unused code. No git commits, pushes, publishing or deployment. Do not start a long shift. Do not invoke live Tirion from inside this session; the reviewer will run that live. Do not stop processes on ports 4173 or 4180, and do not touch console/runs. Run the tests and one short local patrol with the fake Tirion, then finish with what passed, what failed, and exact commands.
