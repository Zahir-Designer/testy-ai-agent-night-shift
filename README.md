# TESTY AI agent - Night Shift

The rules TESTY follows, and that this code is checked against, are in [TESTY_RULES.md](TESTY_RULES.md). If code or a prompt conflicts with that file, the file wins.

TESTY helps a developer decide what to change when a browser test passes alone and fails beside another test. In the bundled expense app, Approve and Reject can both open the same pending $25 taxi receipt. Only the first decision sticks. TESTY checks whether assigning a fresh receipt to each test removes that interference and whether the original check still catches a genuinely broken Reject button.

## Open the local console

Install Node.js 22.18 or later and Google Chrome. From this folder run:

```sh
npm ci
npm start
```

Open [TESTY in your browser](http://127.0.0.1:4180/). Start an investigation on the bundled expense app, then open its evidence, advice and log. One repetition is enough to see the two possible click orders. Increase repetitions for more observations. A short run uses the installed Omega and Playwright libraries and a local headless Chrome. It needs no model API key. The console starts its own disposable expense fixtures.

The investigator and verifier run as two Omega workflow steps. They record actual Chrome results on disk. Both click orders are exercised deliberately, so the measured counts describe this experiment. They do not estimate how frequently a real team’s CI will hit that order. A successful negative control means the check correctly failed when Reject was deliberately broken.

## Explore the expense app by hand

In a separate terminal, `npm run demo` starts the sample expense app on port 4173. Create a pending receipt:

```sh
curl -X POST http://127.0.0.1:4173/claims
```

Open `/claims/` followed by the returned ID on that server in two tabs. Approve in the first, then reject in the second. Both show Approved. Give each tab a separate pending receipt and the second tab can reject its own. `TESTY_DEMO_BROKEN_REJECT=1 npm run demo` starts a demo in which Reject leaves the claim Pending.

## The night crew

`npm run shift` runs an unattended shift that hunts unreliable browser tests in `sample/`, a small Playwright suite for the expense app. It uses the real Playwright runner, installed Chrome, no retries and the JSON reporter. Each attempt starts its own app on an ephemeral loopback port with fresh data.

Three suspects, each genuinely run:

- `shared-claim.spec.mjs`: Approve and Reject share one pending claim made in `beforeAll`. Each passes alone and they interfere together.
- `early-check.spec.mjs`: waits a fixed 250 ms, then checks the status once, while the app saves with variable latency (an optional setting in `demo/server.mjs`, off by default).
- `app-bug.spec.mjs`: a correct test against an app variant where Reject is really broken. The right outcome is an app-bug report, never a test edit.

Four roles, as one Omega workflow per patrol. Each hands its result to the next through files in `runs/<shift-id>/`:

1. **Investigator** runs each suspect alone and together, repeatedly, and classifies from observed evidence only: `shared-data`, `early-check`, `app-bug` or `inconclusive`.
2. **Fixer** acts only on `shared-data` or `early-check`. It hands the test file and evidence to Tirion (`tirion --prompt`, headless, bounded timeout) through Omega's `CommandSubagentRunner`, in an isolated copy of `sample/`. The task includes sections 2 (golden rules) and 5 (what gets a repair rejected) of `TESTY_RULES.md`, read from that file at call time. There is no fallback patch: if Tirion fails, the repair is marked needs-human.
3. **Verifier**, independent of the Fixer, rejects a patch that changes anything but the one suspect file, weakens or removes an expected outcome, adds skip/fixme/retries, swallows errors, or adds or keeps a fixed pause (`waitForTimeout`, `setTimeout`). It then reruns the patched test repeatedly under the same conditions and against a deliberately broken app, where it must still fail.
4. **Gatekeeper** reads the SonarQube Cloud quality gate and open issues. Status is `passed`, `failed`, `unknown` (SonarQube returns `NONE` before it has computed a gate) or `not-configured`; anything but `passed` holds the patch. It never merges, pushes or publishes.

A verified patch is reused on later patrols, and Tirion is not called again for it. Tirion calls are bounded per shift and back off after failures.

### Setup

```sh
npm ci
```

Copy `.env.example` to `.env` and set `TESTY_TIRION_BIN` (the Tirion executable) and `TIRION_HOME`. Set `SONAR_PROJECT_KEY` (and `SONAR_TOKEN` for a private project) to read the quality gate. Nothing is hardcoded.

### Run

```sh
npm run shift -- --id night-1                          # 6.5 hours by default
npm run shift -- --id try --duration 10m --interval 1m --repetitions 3 --patrols 2
```

Options: `--id`, `--duration` (default 6.5h), `--interval` (default 15m), `--repetitions` (default 6 per suspect and setup per patrol), `--patrols`, `--proof-runs` (default 20: how many times a repair is run again, always including every seed on which a failure was seen), `--max-tirion-calls` (default 6), `--tirion-timeout` (default 15m). The shift never asks for input.

Evidence lands in `runs/<shift-id>/`: `night-shift.log` (timestamped, one role per line), JSON evidence under `steps/`, `patrols/` and `tirion/`, proposed patches under `patches/` as unified diffs, and `morning-report.md`, which is rewritten after every patrol. The report leads with what needs the developer. For each test it gives the failing line, start and finish times, the round, the app fixture hash, the Chrome version and the run conditions, and for each repair the code before and after. Secrets and home directory paths are redacted before anything is written.

### Resume and the pull-the-plug test

```sh
npm run shift -- --id plug --duration 1h --interval 30s   # start, then kill -9 the node process
npm run shift -- --resume plug                            # continues from the last saved step
```

Every finished step and every finished Tirion repair is a file written atomically, and Omega's per-patrol checkpoint skips roles that finished. After a SIGKILL the lock file is left behind; `--resume` sees that its process is gone and takes it over. A second process for a running shift is refused. The report lists the interruption and the downtime, and downtime is never counted as unattended work.

### Tests

`npm test` runs the console tests and the crew tests (classification, patch rejection rules, resume after a SIGKILLed child process, lock handling, gate states, Tirion failure). The crew tests use a small fake Tirion and a fake Playwright CLI, which exist only under `crew/test-support/`; the fake matches `--grep` against the full test title like the real runner. The sample suite itself needs Chrome.

## Night Shift

- [Read the event guide and scorecard](NIGHT_SHIFT.md).
- [Open the prompt used for the console build](TIRION_PROMPT.md).
- [Read the full project brief](BUILD_BRIEF.md).

Tirion is the main coding tool for this project. Codex and Claude Code helped with planning, review and testing.

Tirion built the local investigation and console. Codex assisted with planning, the sample fixture, integration, documentation and verification. Claude Code assisted with planning, task briefs, review and testing. The console's two workflow steps perform controlled browser experiments and derive advice from the observed results. The night crew in `crew/` asks Tirion for a test-only repair and verifies the patch, including against a deliberately broken app. Opening a draft pull request, a passing SonarQube quality gate on `main`, and a qualifying six-hour run are not done yet. Patches and advice are for developer review; TESTY never merges.
