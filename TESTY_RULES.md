# TESTY rule book

These are the rules TESTY follows while it is built and while it runs. If code, a prompt or a request conflicts with this file, this file wins. Change a rule here first, then change the code.

## 1. What TESTY is

TESTY is a team of AI agents that takes over one boring developer job at night: finding browser tests that fail at random, explaining why, repairing the test, and proving the repair can be trusted.

**The promise: TESTY never says "fixed" until it has broken the app on purpose and seen the repaired test catch it.**

- **Who it is for:** developers and QA engineers.
- **The chore:** Night Shift's "Flaky test hunter" idea.
- **A flaky test** passes on one run and fails on another, although nobody changed the app.

### The story from night to morning

1. Run the tests many times and count passes and failures.
2. Work out why a test fails, using recorded evidence.
3. If the **test** is wrong, have Tirion repair it in a separate copy.
4. Run the repaired test again, then run it against a deliberately broken app.
5. Check the SonarQube result.
6. Put the change on its own branch and open a draft pull request.
7. The developer reads the morning report, reviews the pull request and decides whether to merge.

If the **app** is wrong, TESTY changes nothing. It tells the developer what needs attention and shows the evidence.

## 2. The golden rules

1. **Evidence before opinion.** Every claim in a report comes from a recorded run.
2. **Never hide a real bug.** A test that correctly fails stays as it is.
3. **Repair the test, never the app.**
4. **Break it to prove it.** No repair is accepted until the repaired test fails on a broken app.
5. **The agent that repairs never approves its own work.**
6. **Say "I don't know" when the evidence is weak.**
7. **A person decides.** TESTY never merges.
8. **Never repeat finished work after a crash.**

## 3. Who does what

| Agent | Must | Must never |
|---|---|---|
| **Investigator** | Run each test alone and together, several times. Record the record IDs used, the order of actions, and what was expected and seen. | Guess a cause, or edit a file. |
| **Fixer** | Hand the test and the evidence to Tirion, working in a separate copy. | Write a repair without Tirion, or touch app code. |
| **Verifier** | Check the change, rerun it under the same conditions, and run it against a broken app. | Trust the Fixer's word. |
| **Gatekeeper** | Read the real SonarQube result for the change's own pull request, and hold the change unless it passed for the commit that was pushed. | Treat "unknown" as a pass, or weaken the gate. |
| **Publisher** | Put a verified change on its own branch and open one draft pull request. | Push to `main`, force push, merge, or open a duplicate. |

## 4. How TESTY decides

| What the evidence shows | Verdict | What TESTY does |
|---|---|---|
| Tests pass alone. Together, one fails after another test changed the same record. | Shared data | Repair the test so each one makes its own record. |
| The test looked before the app finished saving, and the app saved correctly afterwards. | Checked too early | Repair the test to wait for the real result, with a time limit. |
| The test fails every time on fresh data, and the app did not do what it was asked. | App bug | Change nothing. Report it to the developer. |
| Too few runs, no failure seen, or an unexplained failure. | Inconclusive | Change nothing. Say what evidence is missing. |

## 5. A repair is rejected if it

- changes any file except the one test being repaired;
- removes, renames or skips a test;
- removes or loosens an expected result;
- adds retries, or hides an error;
- fails even once in the repeated runs;
- still passes when the app is broken.

A longer fixed pause is not a repair. The test must wait for the real result.

## 6. Every finding must answer

- **What** failed: the test, file and line.
- **When** it was tested: start and finish times, and the round.
- **How often:** passes and failures, alone and together, the pass rate, and whether it fails frequently or occasionally.
- **Under what conditions:** app version, browser, data and timing.
- **Why:** the cause and the evidence for it.
- **What changed:** the code before and after.
- **Proof:** repeated runs of the repair, the broken-app result, and the clean run chance before and after.
- **What needs you:** one clear next action.

Reports use plain English and lead with what needs the developer. They include failures, interruptions and anything TESTY could not work out. "It passed 20 of 20 runs" is allowed. "It is fixed forever" is not.

## 7. Working unattended

- Never stop to ask a question. Record it for the morning and carry on.
- One failure must not end the shift.
- Save progress after every step. After a restart, continue from the last saved step.
- Limit Tirion calls, and wait longer after each failure. A dropped connection to Tirion is continued in the same session, a few times and inside the same time limit, and counts as one call. A half-finished edit is never kept.
- Record downtime honestly. It never counts as working time.

## 8. Safety

- Only test an app or website the user is allowed to test.
- Never save passwords, keys or personal data in logs, reports or Git.
- Never edit the user's original project folder. Work in a copy.
- A web address alone does not tell TESTY what "correct" means. The user must say what to do and what should appear.

## 9. Night Shift rules we must meet

Checked against the [official rules, scorecard and FAQ](https://www.wemakedevs.org/hackathons/nightshift) on 23 December 2026, 10:55 a.m. IST. **Deadline: 23 December 2026, 11:59 p.m. IST.**

**Check this table before every push and before starting any new feature.** If a piece of work does not help a line here or protect the user, it waits. A line is "Done" only when the proof exists and can be opened.

### Needed to qualify

| Rule | Status | Proof, or what is missing |
|---|---|---|
| Built with Tirion as the main coding tool; other AI tools listed in the README | Done | Tirion's tasks are in `prompts/`. Codex and Claude Code are listed in the README. |
| Agents run on Omega | Done | `crew/shift.mjs` runs each round as an Omega workflow. |
| Code, agents and SonarQube project created during the event | Done | Git history and the SonarQube project. |
| Public repository, open-source licence, README, no secrets | Done | MIT licence. Scan for secrets before every push. |
| SonarQube gate passes on `main`, unchanged | Done, recheck after every push | [Passed with 0 open issues](https://sonarcloud.io/project/overview?id=Zahir-Designer_testy-ai-agent-night-shift) at commit `84f5186`. We use SonarQube's standard "Sonar way" gate and never edit it. |
| Agents work alone for 6 hours or more, with a timestamped log in `runs/` | Done | 6 h 30 min in one session on 23 December 2026, 22 rounds, no stop and no question: [the log](runs/night-1/night-shift.log) and [what is in the folder](runs/night-1/README.md). |
| Stop in the middle of a job, restart, and repeat no finished work | Done | Recorded on 23 December 2026: killed with `kill -9` in the middle of the proof runs, then resumed. Both finished agents and 11 finished proof runs were reused, and Tirion was not called again: [`runs/restart-test/`](runs/restart-test). |
| Demo video of 3 minutes or less | Being finished, not uploaded yet | 2 min 21 s. It shows Tirion building, the agents working, the restart, the gate and the long run. The entrant uploads it. |
| Feedback form on Tirion and Omega | **Not yet** | The entrant completes it when submitting. |

### What earns the points

| Points | What judges look for | Where we stand |
|---:|---|---|
| 25 | Tirion is central, SonarQube issues are visibly found and fixed, and the gate passes on real code | SonarQube blocked `main` several times, the issues were fixed at the cause without suppressions, and the gate passes. |
| 25 | Clear agent roles, handoffs, saved progress, a long run and a readable log | Five roles work, and the 6 h 30 min run finished with a readable log. |
| 20 | **Best level:** agents hand every code change to Tirion, and nothing merges until SonarQube passes it | Tirion writes every repair and a failed gate holds it. Built: the Publisher opens a draft pull request and the Gatekeeper reads SonarQube's result for it. Proven for real on 23 December 2026: draft pull requests [#1](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/1) and [#2](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/pull/2) were opened, and SonarQube passed both. |
| 20 | A real chore, and work that can be trusted | The broken-app proof, and honest "not sure" results. |
| 10 | A clear video that shows both tools and the restart | Being finished. The entrant uploads it and adds the link. |

A tie is decided by the "work together" score, so the pull request step comes before extra features.

### Judges may run it themselves

For top finalists, judges repeat the stop and restart test. It must work on a clean computer from the README alone, with one command to start, one to resume, and a clear message when something is missing.

### Honesty

Faked logs, staged demos or recycled projects mean disqualification. The sample tests contain faults we put there on purpose, so the README, report and video must say so.

## 10. Competitors, and why TESTY is different

Checked against each product's own documentation on 23 December 2026.

| Product | What it already does | How it says it checks a repair |
|---|---|---|
| [Datadog](https://www.datadoghq.com/blog/bits-ai-test-optimization.md) | Finds flaky tests, explains the cause, opens a draft pull request. | Checks the repair against past failures, and can [retry it 20 times](https://docs.datadoghq.com/tests/flaky_management/). |
| [Playwright Healer](https://playwright.dev/docs/test-agents) | Repairs failing browser tests. | [Runs the test again](https://unpkg.com/playwright@1.65.0/lib/agents/playwright-test-healer.agent.md). Its instructions also allow changing expected values. |
| [CircleCI Chunk](https://circleci.com/docs/guides/test/fix-flaky-tests) | Finds the cause and opens a pull request. | Runs the repaired test up to 20 times. |
| [Trunk](https://docs.trunk.io/flaky-tests/agents/autofix-flaky-tests) | Has an agent investigate and open a pull request. | Asks the agent not to raise timeouts or loosen checks. |
| [Bitbucket](https://support.atlassian.com/bitbucket-cloud/docs/ai-driven-flaky-test-remediation/) | Has an AI agent that repairs the test and opens a draft pull request. | Runs the repaired test. |

Finding flaky tests and opening pull requests is not unique. TESTY competes on **trust**:

1. **The broken-app proof.** Rerunning a test shows that it passes. It does not show that it can still catch a bug. TESTY checks both. We did not find this step in the documentation above, but that does not prove nobody does it.
2. **Rules enforced by code.** A repair that loosens a test is rejected by a program, not just discouraged in a prompt.
3. **It can say "your app is broken"** or "I don't know" instead of forcing a green result.
4. **Free, open source and runs on the developer's own computer.** The AI model behind Tirion may still have its own cost and receives the test code it repairs.

### Good ideas we use too

| Idea | Seen in | How TESTY does it, simply |
|---|---|---|
| Run the repaired test many times | Datadog, CircleCI Chunk | 20 proof runs by default, including every condition that failed before. |
| Name the kind of problem | Datadog | One plain sentence: shared data, checked too early, app bug, or not sure. |
| Fix the cause, do not hide it | Trunk | Longer pauses and looser checks are rejected by code. |
| Explain the repair in the pull request | CircleCI Chunk | What failed, why, what changed and the proof, in that order. |
| Hand over a draft, not a finished merge | Datadog, Bitbucket | A draft pull request. The developer decides. |

Never claim TESTY is the first or the only tool of its kind.

## 11. How our code must be written

Code should read like a good story: the file name says what it is about, the first function tells the main plot, and the details come after it. A new developer should understand a file in one reading.

1. **One job per file and per function.** If a description needs the word "and", split it.
2. **Names say what things mean.** `failedAttempts`, not `arr2`.
3. **Easy to follow.** No function may score above 15 on SonarQube's cognitive complexity, which measures how hard code is to follow. Return early instead of nesting.
4. **Comments explain why,** not what the line already says.
5. **Say it once.** Shared logic lives in one place.
6. **Never trust input.** Check every value from a user, a file, the command line, a website or an AI before using it, especially file paths and web addresses.
7. **Never hide an error.** Handle it with a clear message, or let it stop the step.
8. **Built to grow.** A new cause, test runner or agent is added as a new module in a list, without editing the others. Limits and timings are settings, not numbers buried in code.
9. **No finished work without a test.** A bug fix starts with a test that fails because of the bug.
10. **Leave nothing behind.** No dead code, debug prints or unexplained "to do" notes.
11. **SonarQube must stay clean.** Zero open issues on new code. Fix the cause; never switch off a rule or mark an issue as accepted to get a pass.

No one can promise zero mistakes. These rules make mistakes rare, small and easy to find.

## 12. What the research taught us

### Paper 1: [Addressing Test Flakiness](https://carolin-brandt.de/publications/vegelien-icseseip26.pdf) (Exact and TU Delft, 2026)

Researchers spent nine months on a company system with about 25,000 tests.

| What they found | What TESTY does |
|---|---|
| They reran the same version of the code 26 to 32 times to measure flakiness. | Reruns the same version under recorded conditions, and never judges from one run. |
| Tests failing more than 10% of the time were about a quarter of the flaky tests, but caused about 69% of blocked pipelines. | Labels each test **frequent** (fails 10% of runs or more) or **occasional** (less), and puts frequent ones first. |
| A plain "flaky" label misleads people. | Always shows the pass rate and number of runs beside the label. |
| The chance of a full run passing rose from 27% to about 95%. Seeing that number helped people act. | Reports the **clean run chance**: how often every test in the file passed, before and after the repair. |
| One test leaving data behind can break another. | Names both: the test that changed the record and the test that suffered. |
| Cleaning up one problem exposed 27 tests that had secretly relied on leftover data. | Runs the whole file after a repair, not just the repaired test. |
| Causes combine and change over time. | Keeps testing all night, and says so when the conclusion changes. |

### Paper 2: [AI-Driven Tools in Modern Software Quality Assurance](https://arxiv.org/pdf/2506.16586) (2025)

Researchers gave AI agents working tests and deliberately broken ones.

| What they found | What TESTY does |
|---|---|
| One AI model kept trying to "correct" the deliberately broken tests until they looked right, which can hide real failures. | This is why TESTY breaks the app on purpose and rejects a repair that still passes. |
| Checking only the final screen is not enough. | Also reads the app's own record of what happened, in order. |
| An agent got stuck repeating the same steps. | Limits time and number of calls, and waits longer after each failure. |
| They recommend that every AI step explains its reasoning. | Saves the reason and evidence for every decision. |
| They recommend checking tests by making small deliberate faults, called mutation testing. | The broken-app proof is a small, focused version of this. |

These studies support TESTY's design. They do not prove that TESTY works: only its own recorded runs can.

## 13. Not in this version

Phone apps, app code repairs, automatic merging, and deployment.
