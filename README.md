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

## Try it in four commands (a judge's path)

**The sample tests contain faults that were placed there on purpose**, so that TESTY has something real to find. They are not accidents, and the morning report says so too.

```sh
npm ci                                     # once
npm run check                              # Node, Chrome, Tirion, GitHub and SonarQube: ready, or the one step needed
npm run shift -- --id demo                 # start a shift (add --publish to open draft pull requests, see below)
npm run shift -- --resume demo             # resume it after you stopped it in the middle of a job
```

To stop in the middle of a job, press Ctrl+C, or kill the process (`kill -9` works too). A stopped shift saves every finished step, so nothing finished is repeated after `--resume`.

What to look for afterwards, in `runs/demo/`:

- `night-shift.log`: one timestamped line per event, with the role in brackets. After a resume it holds a line such as `Resumed: reused 1 finished role (p001/investigator) and 0 finished steps; continuing with step p001/fixer/shared-claim`, and the same line is printed on screen. It also shows each Tirion reconnect and each pull request action.
- `morning-report.md`: starts with what needs you. Look at the `Time` section (downtime, finished steps reused, Tirion reconnects), the `Pull requests` section (publishing on or off, and why) and each test's section.

`npm run check` prints no secret. If something is missing it names the one step to take, for example `set TESTY_TIRION_BIN in .env to the full path of the Tirion program`.

## The night crew

`npm run shift` runs an unattended shift that hunts unreliable browser tests in `sample/`, a small Playwright suite for the expense app. It uses the real Playwright runner, installed Chrome, no retries and the JSON reporter. Each attempt starts its own app on an ephemeral loopback port with fresh data.

Three suspects, each genuinely run:

- `shared-claim.spec.mjs`: Approve and Reject share one pending claim made in `beforeAll`. Each passes alone and they interfere together.
- `early-check.spec.mjs`: waits a fixed 250 ms, then checks the status once, while the app saves with variable latency (an optional setting in `demo/server.mjs`, off by default).
- `app-bug.spec.mjs`: a correct test against an app variant where Reject is really broken. The right outcome is an app-bug report, never a test edit.

Five roles, as one Omega workflow per patrol. Each hands its result to the next through files in `runs/<shift-id>/`:

1. **Investigator** runs each suspect alone and together, repeatedly, and classifies from observed evidence only: `shared-data`, `early-check`, `app-bug` or `inconclusive`.
2. **Fixer** acts only on `shared-data` or `early-check`. It hands the test file and evidence to Tirion (`tirion --prompt`, headless, bounded timeout) through Omega's `CommandSubagentRunner`, in an isolated copy of `sample/`. The task includes sections 2 (golden rules) and 5 (what gets a repair rejected) of `TESTY_RULES.md`, read from that file at call time, and tells Tirion to edit only that one file and not to run the tests (the independent Verifier does that, and it makes each call shorter). There is no fallback patch: if Tirion fails, the repair is marked needs-human, and a half-finished edit is never kept. A repair is proposed only when Tirion finishes normally.

   **A dropped connection does not lose a repair.** When Tirion exits because its model connection dropped (`provider stream failed ... tirion --resume <session>`), the Fixer continues that session with `--resume <session> --prompt <continue instruction>`, up to 3 times, with a growing wait (5s, 10s, 20s by default; `--tirion-reconnect-wait`), inside the same total time limit. All of it counts as one Tirion call. The session name is saved the moment it is known, so a shift restarted in the middle of a reconnect continues the same session in the same copy. Every reconnect is a line in the log, and the report counts them. Any other failure behaves as before.
3. **Verifier**, independent of the Fixer, rejects a patch that changes anything but the one suspect file, weakens or removes an expected outcome, adds skip/fixme/retries, swallows errors, or adds or keeps a fixed pause (`waitForTimeout`, `setTimeout`). It then reruns the patched test repeatedly under the same conditions and against a deliberately broken app, where it must still fail.
4. **Publisher** is off unless `TESTY_GITHUB_REPO` is set and the shift was started with `--publish`. It commits only the verified test change to a branch named `testy/<finding-id>`, pushes that branch and opens one draft pull request whose text holds the evidence (see below). It never pushes to main, never merges and never force pushes.
5. **Gatekeeper** reads the SonarQube Cloud quality gate and open issues. Status is `passed`, `failed`, `unknown` (SonarQube returns `NONE` before it has computed a gate) or `not-configured`; anything but `passed` holds the patch. With publishing on, a repair is judged by the result for **its own pull request** (see below), because the gate on `main` says nothing about a new repair. It never merges, pushes or publishes.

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

Options: `--id`, `--duration` (default 6.5h), `--interval` (default 15m), `--repetitions` (default 6 per suspect and setup per patrol), `--patrols`, `--proof-runs` (default 20: how many times a repair is run again, always including every seed on which a failure was seen), `--max-tirion-calls` (default 6), `--tirion-timeout` (default 15m). `--tirion-reconnect-wait` (default 5s, doubled each time), `--publish` (open draft pull requests, see below), `--sonar-wait` (default 5m: how long the Gatekeeper waits for SonarQube to analyse a pull request) and `--sonar-poll` (default 15s). The shift never asks for input.

### Pull requests (off by default)

```sh
npm run shift -- --id night-1 --publish     # with TESTY_GITHUB_REPO=owner/name in .env and gh signed in (gh auth login)
```

Without `TESTY_GITHUB_REPO` and `--publish` nothing is pushed or opened, and the report says so plainly (`Publishing is off: ...`). With both:

1. The Publisher builds one commit that changes only the repaired test file, on top of `origin/main`, **without touching your working folder or your checked-out branch**. It names the branch `testy/<finding-id>`, where the finding ID is the test's name plus a short fingerprint of its file, so it is the same after a restart.
2. It pushes only that branch (a plain push, never `main`, never forced) and opens **one draft pull request** with `gh`. Before each step it looks at what already exists (the local branch, the remote branch, the open pull requests), and each finished step is saved in `runs/<shift>/publish/`. A restart between the commit, the push, opening the pull request and saving its reference therefore makes no second branch, commit or pull request.
3. The pull request text is plain English, in this order: what failed and how often, why, what changed, the proof (repeated runs and the broken-app result), the SonarQube result, and what the developer should do. It says the sample faults are on purpose.
4. The Gatekeeper then reads SonarQube's result **for that pull request** (`SONAR_PROJECT_KEY`, and `SONAR_TOKEN` for a private project), waits a bounded time for the analysis to appear and accepts it only when it is for the commit that was pushed. A missing, old or unfinished result is `unknown` and stays on hold; later rounds check again. Only `passed` becomes `ready-for-review`.
5. If SonarQube **fails** the pull request, its open issues are saved and handed to Tirion as a new repair attempt (within `--max-tirion-calls`, starting from the patch already published). The new patch must pass the Verifier again before the same branch gets a second commit.

Optional settings: `TESTY_GITHUB_BASE` (default `main`), `TESTY_GH_BIN` (full path of `gh`; otherwise it is looked up in `/opt/homebrew/bin`, `/usr/local/bin` and `/usr/bin`), `TESTY_GITHUB_REMOTE` (default `https://github.com/<repo>.git`). TESTY never reads or logs the `gh` token: `gh` finds its own saved sign-in.

Evidence lands in `runs/<shift-id>/`: `night-shift.log` (timestamped, one role per line), JSON evidence under `steps/`, `patrols/` and `tirion/`, proposed patches under `patches/` as unified diffs, and `morning-report.md`, which is rewritten after every patrol. The report leads with what needs the developer. For each test it gives the failing line, start and finish times, the round, the app fixture hash, the Chrome version and the run conditions, and for each repair the code before and after. Secrets and home directory paths are redacted before anything is written.

### Resume and the pull-the-plug test

```sh
npm run shift -- --id plug --duration 1h --interval 30s   # start, then kill -9 the node process
npm run shift -- --resume plug                            # continues from the last saved step
```

Every finished step and every finished Tirion repair is a file written atomically, and Omega's per-patrol checkpoint skips roles that finished. After a SIGKILL the lock file is left behind; `--resume` sees that its process is gone and takes it over. A second process for a running shift is refused. The report lists the interruption and the downtime, and downtime is never counted as unattended work.

### Tests

`npm test` runs the console tests and the crew tests (classification, patch rejection rules, resume after a SIGKILLed child process, lock handling, gate states, Tirion failure and reconnects, publishing, the pull request gate). The crew tests use a small fake Tirion, a fake Playwright CLI, a fake `gh`, a fake SonarQube web server and a throwaway Git repository with a bare repository as its "remote", which exist only under `crew/test-support/`; no real push, pull request or Tirion call is made; the fake matches `--grep` against the full test title like the real runner. The sample suite itself needs Chrome.

## Night Shift

- [Read the event guide and scorecard](NIGHT_SHIFT.md).
- [Open the prompt used for the console build](TIRION_PROMPT.md).
- [Read the full project brief](BUILD_BRIEF.md).

Tirion is the main coding tool for this project. Codex and Claude Code helped with planning, review and testing.

Tirion built the local investigation and console. Codex assisted with planning, the sample fixture, integration, documentation and verification. Claude Code assisted with planning, task briefs, review and testing. The console's two workflow steps perform controlled browser experiments and derive advice from the observed results. The night crew in `crew/` asks Tirion for a test-only repair and verifies the patch, including against a deliberately broken app. The draft pull request step is built and tested only against a fake `gh`, a fake SonarQube and a local bare repository: it has not yet been run against real GitHub. A passing SonarQube quality gate on `main` and a qualifying six-hour run are not done yet. Patches and advice are for developer review; TESTY never merges.
