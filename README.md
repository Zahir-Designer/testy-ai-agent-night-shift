<picture>
  <source media="(prefers-color-scheme: dark)" srcset="console/public/logos/testy-on-dark.svg">
  <img src="console/public/logos/testy-on-light.svg" alt="TESTY" width="260">
</picture>

# TESTY AI agent - Night Shift

[Watch the 2-minute video](https://youtu.be/w3gLO-czfdg) · [Get started](#get-started) · [Star TESTY on GitHub](https://github.com/Zahir-Designer/testy-ai-agent-night-shift)

[![Quality gate](https://sonarcloud.io/api/project_badges/measure?project=Zahir-Designer_testy-ai-agent-night-shift&metric=alert_status)](https://sonarcloud.io/project/overview?id=Zahir-Designer_testy-ai-agent-night-shift)

**TESTY repairs flaky browser tests overnight, and proves each repair works.**

A flaky test passes on one run and fails on the next, although nobody changed the app. Teams learn to press "run again" and stop trusting their tests. TESTY takes that chore over while you sleep:

1. It runs each test many times and finds out **why** it fails.
2. If the test is at fault, it hands the repair to **Tirion**, in a separate copy.
3. It proves the repair: the test must pass 20 repeated runs, and must still **fail when the app is broken on purpose**.
4. It opens a **draft pull request** and holds it until **SonarQube** passes it.
5. It leaves a short morning report. **You decide what gets merged. TESTY never merges.**

If the app is at fault, TESTY says so and leaves the test alone. If it is not sure, it says that too.

**See real results:** the [morning report](https://zahir-designer.github.io/testy-ai-agent-night-shift/) of a shift that worked alone for 6 hours 30 minutes, and draft pull requests [#1](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/1) and [#2](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/2), opened by TESTY itself. The sample tests in this repository contain faults that were placed there on purpose, so that TESTY has something real to find.

**How the tools work together:** [Tirion](https://github.com/tirioncode/tirion) built this project and writes every repair. [Omega](https://github.com/future-agi/omega) runs the five agents and saves their progress, so a stopped shift continues where it was. SonarQube Cloud checks this code and every repair.

## Get started

**You need** macOS or Linux, Node.js 22.18 or later, and Google Chrome.

1. Get TESTY: `git clone https://github.com/Zahir-Designer/testy-ai-agent-night-shift.git`
2. Go into the folder: `cd testy-ai-agent-night-shift`
3. Install what it uses: `npm ci`
4. Start the console: `npm start`

**Then open** [http://127.0.0.1:4180/](http://127.0.0.1:4180/) in your browser. For a first look, nothing else is needed: the Overview, the guide, the history and the sample app screens all open. Tirion and SonarQube can be connected later, when you want TESTY to write and check repairs (see below).

### Connect Tirion and SonarQube later

1. Install Tirion, open it once and connect a model: `curl -fsSL https://raw.githubusercontent.com/tirioncode/tirion/main/install.sh | sh`
2. Copy `.env.example` to `.env` and fill in:
   - `TESTY_TIRION_BIN`: the full path that `which tirion` prints.
   - `TESTY_TIRION_PASS_ENV=USER`, if Tirion uses your Claude Code sign-in.
   - `SONAR_PROJECT_KEY=Zahir-Designer_testy-ai-agent-night-shift`. This project is public, so no token is needed.
3. Run `npm run check`. It says what is ready, and names the one step to take for anything that is not.

Then follow [Try it in four commands](#try-it-in-four-commands-a-judges-path), or open the console below. The rules TESTY follows are in [TESTY_RULES.md](TESTY_RULES.md). If code or a prompt conflicts with that file, the file wins.

## Open the local console

Once you have followed Get started, run:

```sh
npm start
```

`npm start` reads the settings file `.env` the same way `npm run shift` and `npm run check` do, so Setup and the shifts started from the console see the same tools.

Open [TESTY in your browser](http://127.0.0.1:4180/). If you type `localhost:4180`, the page is sent on to `127.0.0.1:4180`; the console answers no other host name, and its API is not reachable through `localhost`. If port 4180 is already in use, `npm start` stops with one sentence that says so. Choose another port with `TESTY_PORT` (a whole number from 1024 to 65535), for example `TESTY_PORT=4181 npm start`; the `Host` and `Origin` protections then follow that port, and so do the addresses above. The console is a small web page that runs only on this computer. Its menu has these screens, and every older address (`#/setup`, `#/shift/<id>`, `#/job/<id>`) still works:

- **Overview** shows the facts of the newest shift, the connected tools and the five agents. It starts nothing.
- **Why TESTY** tells the story in three parts, with the three facts of the newest shift (left out when no shift has run). **Testing guide** says, for each thing you may have (a website link, a project folder, nothing at all), the steps to follow, how to connect your tools once, and what a result means. Its words are in `guide-words.js`.
- **History** lists every shift and test, newest first, with a search by name and filters for the type and for the last 7 or 30 days. It says plainly how many are shown (for example `6 of 11 shown`), and each row opens its result.

- **Try the sample app** starts a night shift on the bundled expense app, either a *Quick try* (one round, about 15 minutes at most) or the *Overnight shift* (6.5 hours). A shift starts only after you click Start. The console never turns publishing on: to open draft pull requests, start the shift in the terminal with `--publish`.
- **Test a website** asks for the address, what to do in plain words, and what should appear when it works. An address alone cannot say what "correct" means, so you must say it. Tirion writes a Playwright test, and it must check every separate thing you expect, each with its own `expect` and a comment before it that quotes your words, in the form `// Checks: "..."`. TESTY refuses a test where such a comment is missing, quotes words you did not write, or is not followed by an `expect`; Tirion gets one automatic second attempt that names the problem, and then TESTY stops with a clear message. The console shows the test, with your expected result beside a plain list of what it checks and the question "Does this cover everything you expect?". TESTY cannot judge that by itself: you decide. Nothing runs until you have read it and clicked Run, which repeats it 3 to 20 times with a pause between runs and reports *steady pass*, *steady failure*, *flaky* or *not sure*, always with the counts. You must confirm that you may test the site. Only `http` and `https` addresses are accepted, the browser is held to the one site you named, and passwords are refused, never stored. Tirion is an AI model: it receives the address and the words you write.
- **Test my project** takes the full path of a local Git folder that holds Playwright tests, lists them, and repeats the one you pick. A file is listed as a Playwright test only when a real `import` statement in it leads to `@playwright/test`, directly or through relative imports inside the folder (a helper such as `./support/app.mjs` counts; the chain is followed a few steps deep, never in a loop and never outside the folder). A mention of `@playwright/test` in a string or a comment does not count, and files that import `node:test` are not listed. Only files that are in the last commit are listed, because the run uses a copy of that commit (a file Git ignores, or that was never committed, is not in the copy). **This runs your project's own code on this computer.** The original folder is never edited: the run happens in an isolated Git worktree (a copy of the last commit) that is removed afterwards. Git keeps a short record of that copy inside your `.git` folder while it exists. Install the project's dependencies first (`npm install` in that folder). This version measures how steady a project test is; it does not repair a project's tests.
- **Live shift** shows the five agents (Investigator, Fixer, Verifier, Publisher, Gatekeeper) as stages, what each stage found in plain words, what is happening now, how long the shift has worked unattended, and the readable log. While the shift rests between rounds it says when the next one starts, in your local time (for example *Resting. Round 2 starts at about 11:25.*), never a count of seconds. The log hides the workflow engine's own lines by default; *Show technical lines* brings them back. The screens say *round* everywhere. A shift whose process was cut off is shown as *cut off*, with a Resume button.
- **Running now** opens the work in progress. TESTY does one job at a time, and a shift started from the terminal counts as busy too: every start button then shows the wait and opens the running work.
- **Report** (`#/report`) opens the newest shift's morning report; `#/shift/<id>/report` opens a given one.
- **Morning report** opens with one short friendly line chosen by fixed rules from the shift's real results (a clean shift, a shift that was cut off or stopped, a real app bug, things that went wrong), then a short summary counted from the saved results (for example: *2 tests repaired and proved. 1 app bug needs you. SonarQube passed. Worked alone for 10 min 00 s.*; interruptions and failures are added when there were any), then *What needs you*, where *Review the code change* links to the change on the page. For each test it shows the file and line, what happened with real counts, why, the code before and after, the broken-app proof, the clean run chance before and after, the SonarQube result and the pull request link. Failures and inconclusive results are shown as plainly as successes. It reads the crew's own `runs/<shift>/` files and shows a missing piece as missing. The page opens with the summary, the counts, and for each problem the bars before and after the repair and the proof. Everything else (the counts, the failing order, the code before and after, SonarQube, the pull request, what went wrong) is under **Show the details**. **Correct**, **False alarm** and **Look later** are saved with the shift and are the person's opinion: they change no count and no verdict. At the end of a finished report, and of a finished website or project result, one line asks for a star on GitHub. It is never a pop-up and never comes before a result exists.
- **Setup** (the *Connected tools* on the Overview, also at `#/setup`) runs the same check as `npm run check` for Node, Chrome, Tirion, GitHub and SonarQube: each is ready, or shows the exact step needed. No secret is shown. For Tirion this includes one tiny real call (see "Tirion's model sign-in" below). The answer is remembered for 10 minutes, so refreshing the page does not repeat the call; **Check again** asks again at once.

**Sharing.** The report and the history have a **Share** button. You can copy a short summary, open, save or print the designed report page (`GET /api/shifts/<id>/report.html`; adding `?answers=1` includes your answers, which you can leave out), and for the history save one HTML file or a spreadsheet (CSV). TESTY sends nothing by itself: you choose who gets it. Shared files show the project folder's name and the site's name only, never folder paths or web addresses with their query. Every value in the HTML file is escaped, and every value in the CSV is quoted, with a `'` in front of one that starts with `=`, `+`, `-` or `@`.

**Themes.** The page follows the light or dark setting of your computer until you choose one with the theme button; TESTY then remembers your choice.

**Licences of what is bundled.** The fonts Inter and Geist Mono are under the SIL Open Font License (OFL), and the Phosphor icons are under the MIT licence. Their licence texts are in `console/public/fonts/` and `console/public/icons/`.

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
npm run shift -- --id my-night                         # 6.5 hours by default
npm run shift -- --id try --duration 10m --interval 1m --repetitions 3 --patrols 2
```

Options: `--id`, `--duration` (default 6.5h), `--interval` (default 15m), `--repetitions` (default 6 per suspect and setup per patrol), `--patrols`, `--proof-runs` (default 20: how many times a repair is run again, always including every seed on which a failure was seen), `--max-tirion-calls` (default 6; a whole number, 0 means no Tirion call; a value that is not a whole number is refused), `--tirion-timeout` (default 15m). `--tirion-reconnect-wait` (default 5s, doubled each time), `--publish` (open draft pull requests, see below), `--sonar-wait` (default 5m: how long the Gatekeeper waits for SonarQube to analyse a pull request) and `--sonar-poll` (default 15s). The shift never asks for input.

### Pull requests (off by default)

```sh
npm run shift -- --id my-night --publish     # with TESTY_GITHUB_REPO=owner/name in .env and gh signed in (gh auth login)
```

Without `TESTY_GITHUB_REPO` and `--publish` nothing is pushed or opened, and the report says so plainly (`Publishing is off: ...`). With both:

1. The Publisher builds one commit that changes only the repaired test file, on top of `origin/main`, **without touching your working folder or your checked-out branch**. It names the branch `testy/<finding-id>`, where the finding ID is the test's name plus a short fingerprint of its file, so it is the same after a restart.
2. It pushes only that branch (a plain push, never `main`, never forced) and opens **one draft pull request** with `gh`. Before each step it looks at what already exists (the local branch, the remote branch, the open pull requests), and each finished step is saved in `runs/<shift>/publish/`. A restart between the commit, the push, opening the pull request and saving its reference therefore makes no second branch, commit or pull request.
3. The pull request text is plain English, in this order: what failed and how often, why, what changed, the proof (repeated runs and the broken-app result), the SonarQube result, and what the developer should do. It says the sample faults are on purpose. When the Gatekeeper gets a finished SonarQube result (`passed` or `failed`) for the pushed commit, it updates that text in the same round, so it never keeps saying SonarQube has not analysed the pull request. The text is edited only when it differs from what was sent last (kept in `runs/<shift>/publish/`, so a restart repeats nothing), and a failed edit is logged and tried again next round without failing the round.
4. The Gatekeeper then reads SonarQube's result **for that pull request** (`SONAR_PROJECT_KEY`, and `SONAR_TOKEN` for a private project), waits a bounded time for the analysis to appear and accepts it only when it is for the commit that was pushed. A missing, old or unfinished result is `unknown` and stays on hold; later rounds check again. Only `passed` becomes `ready-for-review`.
5. If SonarQube **fails** the pull request, its open issues are saved and handed to Tirion as a new repair attempt (within `--max-tirion-calls`, starting from the patch already published). The new patch must pass the Verifier again before the same branch gets a second commit.

Optional settings: `TESTY_GITHUB_BASE` (default `main`), `TESTY_GH_BIN` (full path of `gh`; otherwise it is looked up in `/opt/homebrew/bin`, `/usr/local/bin` and `/usr/bin`), `TESTY_GITHUB_REMOTE` (default `https://github.com/<repo>.git`). TESTY never reads or logs the `gh` token: `gh` finds its own saved sign-in.

Evidence lands in `runs/<shift-id>/`: `night-shift.log` (timestamped, one role per line), JSON evidence under `steps/`, `patrols/` and `tirion/`, proposed patches under `patches/` as unified diffs, and `morning-report.md`, which is rewritten after every patrol. The report starts with one short friendly line that is true for the shift, then the numbers, then what needs the developer. For each test it gives the failing line, start and finish times, the round, the app fixture hash, the Chrome version and the run conditions, and for each repair the code before and after. Secrets and home directory paths are redacted before anything is written.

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

### How Tirion built TESTY

Tirion wrote the code, one task at a time. Each task is a file in [`prompts/`](prompts), and the commit that delivered it says "Built with Tirion".

| Task | What it delivered |
|---|---|
| [Console build prompt](TIRION_PROMPT.md) | The local investigation and the first console |
| [2](prompts/02-night-crew.md), [2b](prompts/02b-crew-fixes.md) | The night crew of five agents on Omega, the sample suite, and the live fixes that matched it to the rule book |
| [2c](prompts/02c-research-and-code-quality.md) | The first SonarQube findings fixed, and the research-based measurements (failure frequency, clean run chance, 20 proof runs) |
| [3](prompts/03-pull-request-step.md) | The draft pull request step, Tirion reconnection and the readiness check |
| [4](prompts/04-interface.md), [5](prompts/05-polish.md) | The first interface, then SonarQube reliability fixes and words that match the counts |
| [6](prompts/06-redirect-fix.md), [7](prompts/07-website-test-goal.md) | The safe `localhost` redirect, and a website test that must check what the person asked for |
| [8](prompts/08-sign-in-check.md), [9](prompts/09-real-try-fixes.md) | An expired Tirion sign-in noticed early, and the faults found by using TESTY for real |
| [10](prompts/10-gate-fix.md) | The two SonarQube issues that failed `main`, fixed at their cause |
| [11](prompts/11-interface-data.md), [12](prompts/12-interface-screens.md), [13](prompts/13-interface-stories.md) | The data for the new interface, its shell and main screens, then the stories, guide, history, report and sharing |
| [14](prompts/14-morning-report-page.md), [14b](prompts/14b-report-page-tidy.md) | The morning report page that people share, and its tidying |
| [15](prompts/15-interface-last-fixes.md) | The last interface fixes: phone layout, aligned history rows, calmer notices and the tab icon |
| [16](prompts/16-gate-fix.md) | The cause of four SonarQube issues that had turned the gate red |
| [17](prompts/17-friendly-shift-name.md) | A friendly name at the top of a shift instead of a folder name |
| [18](prompts/18-exact-changes-stay-exact.md) | The report shows code changes exactly, and still hides private folders |
| [19](prompts/19-nearest-playwright-settings.md) | "Test my project" uses the Playwright settings nearest to the test, and explains a missing browser |
| [20](prompts/20-shift-is-starting.md) | The first seconds of a shift say "The shift is starting" instead of an error |

### SonarQube issues found and fixed

SonarQube Cloud checks this code and every repair. By the evening of 23 December 2026 it had found 19 issues. All 19 were fixed at their cause; none was suppressed or marked as accepted. Twice that day the gate on `main` turned red, and the fix turned it green again:

- Security findings (trusted program lookup, checked test paths, linear text handling): [`125c848`](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/commit/125c848).
- Reliability issues (honest polling errors, linear log parsing): [`5e1a05a`](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/commit/5e1a05a).
- `S7773` (use `Number.NaN`) and `S9383` (a promise that was neither awaited nor given a rejection handler): [`69abc34`](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/commit/69abc34), from [task 10](prompts/10-gate-fix.md). Red at 11:41, green at 11:46.
- Two slow regular expressions (`S8786`), one more `S7773` and one more `S9383`: [`cd77dcb`](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/commit/cd77dcb), from [task 16](prompts/16-gate-fix.md). Red at 18:18, green at 18:27.

The badge at the top of this page shows the quality gate as it is now.

### The long run

TESTY worked alone for **6 hours 30 minutes in one session, 22 rounds, with no stop and no question for anyone**, started with `npm run shift -- --id night-1 --publish`. It ran on commit [`d7d94c2`](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/commit/d7d94c2); small improvements were made afterwards, so today's code is not exactly the code of that shift. The shift's own files are in [`runs/night-1/`](runs/night-1): the [log](runs/night-1/night-shift.log), the [morning report](runs/night-1/morning-report.md) (also as a [web page](https://zahir-designer.github.io/testy-ai-agent-night-shift/)), the two [repairs Tirion wrote](runs/night-1/patches) and a [short note](runs/night-1/README.md). The two draft pull requests it holds, [#1](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/1) and [#2](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/2), were opened on real GitHub, and the one app bug it found was reported and its test left alone.

On the evening of 23 December 2026 a co-author line was removed from the commit messages. No file, date or author changed, but every commit got a new number. The saved logs and task files keep the numbers they were written with: `e283f3b` is now `d7d94c2`, `9a7e0cc` (pull request 1) is now `abb6948` and `ee651c0` (pull request 2) is now `0bf306f`.

### The pull-the-plug test

A shift was killed with `kill -9` while the Verifier was checking a repair, and then resumed. It reused both finished agents and 11 finished proof runs, did not call Tirion again, and finished the job. The terminal output, the log and the report are in [`runs/restart-test/`](runs/restart-test).

### The other AI tools used

Tirion is the main coding tool for this project, and Omega runs the agents. The tasks Tirion worked from are in [`prompts/`](prompts). Codex assisted with planning, the sample fixture, integration, documentation and verification. Claude Code assisted with planning, task briefs, reviewing and testing Tirion's work and saving the commits, and placed the logo in the app, the report and this page. It also made the demo video in code, from real screens and real output; the voice in the video is made with Sarvam AI.

Patches and advice are for developer review; TESTY never merges.
