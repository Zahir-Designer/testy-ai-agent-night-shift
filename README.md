# TESTY AI agent - Night Shift

The rules TESTY follows, and that this code is checked against, are in [TESTY_RULES.md](TESTY_RULES.md). If code or a prompt conflicts with that file, the file wins.

TESTY helps a developer decide what to change when a browser test passes alone and fails beside another test. In the bundled expense app, Approve and Reject can both open the same pending $25 taxi receipt. Only the first decision sticks. TESTY checks whether assigning a fresh receipt to each test removes that interference and whether the original check still catches a genuinely broken Reject button.

## Open the local console

Install Node.js 22.18 or later and Google Chrome. From this folder run:

```sh
npm ci
npm start
```

`npm start` reads the settings file `.env` the same way `npm run shift` and `npm run check` do, so Setup and the shifts started from the console see the same tools.

Open [TESTY in your browser](http://127.0.0.1:4180/). If you type `localhost:4180`, the page is sent on to `127.0.0.1:4180`; the console answers no other host name, and its API is not reachable through `localhost`. The console is a small web page that runs only on this computer. It has three ways to begin and four screens:

- **Try the sample app** starts a night shift on the bundled expense app, either a *Quick try* (one round, about 15 minutes at most) or the *Overnight shift* (6.5 hours). A shift starts only after you click Start. The console never turns publishing on: to open draft pull requests, start the shift in the terminal with `--publish`.
- **Test a website** asks for the address, what to do in plain words, and what should appear when it works. An address alone cannot say what "correct" means, so you must say it. Tirion writes a Playwright test, and it must check every separate thing you expect, each with its own `expect` and a comment before it that quotes your words, in the form `// Checks: "..."`. TESTY refuses a test where such a comment is missing, quotes words you did not write, or is not followed by an `expect`; Tirion gets one automatic second attempt that names the problem, and then TESTY stops with a clear message. The console shows the test, with your expected result beside a plain list of what it checks and the question "Does this cover everything you expect?". TESTY cannot judge that by itself: you decide. Nothing runs until you have read it and clicked Run, which repeats it 3 to 20 times with a pause between runs and reports *steady pass*, *steady failure*, *flaky* or *not sure*, always with the counts. You must confirm that you may test the site. Only `http` and `https` addresses are accepted, the browser is held to the one site you named, and passwords are refused, never stored. Tirion is an AI model: it receives the address and the words you write.
- **Test my project** takes the full path of a local Git folder that holds Playwright tests, lists them, and repeats the one you pick. **This runs your project's own code on this computer.** The original folder is never edited: the run happens in an isolated Git worktree (a copy of the last commit) that is removed afterwards. Git keeps a short record of that copy inside your `.git` folder while it exists. Install the project's dependencies first (`npm install` in that folder). This version measures how steady a project test is; it does not repair a project's tests.
- **Live shift** shows the five agents (Investigator, Fixer, Verifier, Publisher, Gatekeeper) as stages, what each stage found in plain words, what is happening now, how long the shift has worked unattended, and the readable log. The log hides the workflow engine's own lines by default; *Show technical lines* brings them back. The screens say *round* everywhere. A shift whose process was cut off is shown as *cut off*, with a Resume button.
- **Morning report** opens with a short summary counted from the saved results (for example: *2 tests repaired and proved. 1 app bug needs you. SonarQube passed. Worked alone for 10 min 00 s.*; interruptions and failures are added when there were any), then *What needs you*, where *Review the code change* links to the change on the page. For each test it shows the file and line, what happened with real counts, why, the code before and after, the broken-app proof, the clean run chance before and after, the SonarQube result and the pull request link. Failures and inconclusive results are shown as plainly as successes. It reads the crew's own `runs/<shift>/` files and shows a missing piece as missing.
- **Setup** runs the same check as `npm run check` for Node, Chrome, Tirion, GitHub and SonarQube: each is ready, or shows the exact step needed. No secret is shown. For Tirion this includes one tiny real call (see "Tirion's model sign-in" below). The answer is remembered for 10 minutes, so refreshing the page does not repeat the call; **Check again** asks again at once.

The sample tests contain faults that were placed there on purpose, and the screens say so. The console keeps the loopback, `Host`, `Origin` and JSON content-type protections on every write, and does one job at a time.

The console's website and project jobs are saved in `runs/web-*` and `runs/project-*`. Shifts are the folders the crew writes in `runs/`. Git ignores `runs/web-*` and `runs/project-*`, because they can hold details of private sites and projects.

The evidence of the earlier two-step expense experiment stays in `console/runs/`; the code that produced it is no longer part of the console.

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
npm run check                              # Node, Chrome, Tirion (found, signed in and answering), GitHub and SonarQube: ready, or the one step needed
npm run shift -- --id demo                 # start a shift (add --publish to open draft pull requests, see below)
npm run shift -- --resume demo             # resume it after you stopped it in the middle of a job
```

To stop in the middle of a job, press Ctrl+C, or kill the process (`kill -9` works too). A stopped shift saves every finished step, so nothing finished is repeated after `--resume`.

What to look for afterwards, in `runs/demo/`:

- `night-shift.log`: one timestamped line per event, with the role in brackets. After a resume it holds a line such as `Resumed: reused 1 finished role (p001/investigator); continuing with step p001/fixer/shared-claim`, which gives no step count because finished steps are still being reused as the roles run. When the session ends, one closing line gives the true count (`Resumed: reused 1 finished role (p001/investigator) and 6 finished steps (...); continued at step p001/fixer/shared-claim`). Both lines are also printed on screen. It also shows each Tirion reconnect and each pull request action.
- `morning-report.md`: starts with what needs you. Look at the `Time` section (downtime, finished steps reused, Tirion reconnects), the `Pull requests` section (publishing on or off, and why) and each test's section.

`npm run check` prints no secret. If something is missing it names the one step to take, for example `set TESTY_TIRION_BIN in .env to the full path of the Tirion program`.

### Tirion's model sign-in

Finding the Tirion program does not show that its model sign-in still works, so `npm run check` and the console's Setup also make one tiny real Tirion call (the same `runTirion` code the Fixer uses): in an empty temporary folder that is removed afterwards, with a time limit of 60 seconds, no reconnecting, and a question that asks for no tool and no file change. It reports `signed in and answering`, or the exact step to take: sign in again, add `USER` to `TESTY_TIRION_PASS_ENV`, check the connection, or run Tirion by hand to see its error. The text is fixed: a session name, token or account name that Tirion prints is never repeated. This call costs one small model request each time it is made, so a real `npm run check` is not free.

In a shift:

- **At the start of each session** the shift makes the same check once and logs the result. If the sign-in is the problem, the log says so plainly and that repairs are waiting for it; the investigation carries on. Any other failure of the check is logged and the repairs still try, as before.
- **When a repair call fails because of the sign-in** (Tirion's own error output says it is not signed in), the log and the report give the plain reason and the step to take instead of "Tirion failed (exit 1). Marked needs-human". That call does **not** use up `--max-tirion-calls` and starts no backoff. The repair is tried again in the next round; after a round has met the problem, its other repairs wait instead of failing the same way. Every other failure keeps the behavior described below.
- **The morning report** lists the problem first under "What needs you" for as long as it lasts. After Tirion answers again (the next start check or a repair that finishes), the problem moves to "What went wrong" with the times it began and was solved. The record is `tirion/sign-in.json` in the shift's folder.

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

Options: `--id`, `--duration` (default 6.5h), `--interval` (default 15m), `--repetitions` (default 6 per suspect and setup per patrol), `--patrols`, `--proof-runs` (default 20: how many times a repair is run again, always including every seed on which a failure was seen), `--max-tirion-calls` (default 6; a whole number, 0 means no Tirion call; a value that is not a whole number is refused), `--tirion-timeout` (default 15m). `--tirion-reconnect-wait` (default 5s, doubled each time), `--publish` (open draft pull requests, see below), `--sonar-wait` (default 5m: how long the Gatekeeper waits for SonarQube to analyse a pull request) and `--sonar-poll` (default 15s). The shift never asks for input.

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

`npm test` runs the console tests (HTTP protections, input checks, repetition verdicts, the website and project flows with a fake Tirion and fake runner, shift start and resume, the morning report data) and the crew tests (classification, patch rejection rules, resume after a SIGKILLed child process, lock handling, gate states, Tirion failure and reconnects, publishing, the pull request gate). The crew tests use a small fake Tirion, a fake Playwright CLI, a fake `gh`, a fake SonarQube web server and a throwaway Git repository with a bare repository as its "remote", which exist only under `crew/test-support/`; no real push, pull request or Tirion call is made; the fake matches `--grep` against the full test title like the real runner. The sample suite itself needs Chrome.

## Night Shift

- [Read the event guide and scorecard](NIGHT_SHIFT.md).
- [Open the prompt used for the console build](TIRION_PROMPT.md).
- [Read the full project brief](BUILD_BRIEF.md).

Tirion is the main coding tool for this project. Codex and Claude Code helped with planning, review and testing.

Tirion built the local investigation and console. Codex assisted with planning, the sample fixture, integration, documentation and verification. Claude Code assisted with planning, task briefs, review and testing. The night crew in `crew/` asks Tirion for a test-only repair and verifies the patch, including against a deliberately broken app. The draft pull request step is built and tested only against a fake `gh`, a fake SonarQube and a local bare repository: it has not yet been run against real GitHub. A passing SonarQube quality gate on `main` and a qualifying six-hour run are not done yet. Patches and advice are for developer review; TESTY never merges.
