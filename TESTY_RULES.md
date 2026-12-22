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
| **Gatekeeper** | Read the real SonarQube result and hold the change unless it passed. | Treat "unknown" as a pass, or weaken the gate. |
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
- **How often:** passes and failures, alone and together.
- **Under what conditions:** app version, browser, data and timing.
- **Why:** the cause and the evidence for it.
- **What changed:** the code before and after.
- **Proof:** repeated runs of the repair, and the broken-app result.
- **What needs you:** one clear next action.

Reports use plain English and lead with what needs the developer. They include failures, interruptions and anything TESTY could not work out. "It passed 20 of 20 runs" is allowed. "It is fixed forever" is not.

## 7. Working unattended

- Never stop to ask a question. Record it for the morning and carry on.
- One failure must not end the shift.
- Save progress after every step. After a restart, continue from the last saved step.
- Limit Tirion calls, and wait longer after each failure.
- Record downtime honestly. It never counts as working time.

## 8. Safety

- Only test an app or website the user is allowed to test.
- Never save passwords, keys or personal data in logs, reports or Git.
- Never edit the user's original project folder. Work in a copy.
- A web address alone does not tell TESTY what "correct" means. The user must say what to do and what should appear.

## 9. Night Shift rules we must meet

- [ ] Tirion is the main coding tool. Other AI tools are listed in the README.
- [ ] The agents run on Omega.
- [ ] The repository is public, with a licence, a README and no secrets.
- [ ] SonarQube's quality gate passes on `main`, and the gate is unchanged.
- [ ] The agents work alone for at least 6 hours in a row, with a real log.
- [ ] Stopping and restarting continues the same job without repeating finished work.
- [ ] The video is 3 minutes or less and shows Tirion, the agents and the restart.
- [ ] The feedback form is complete.
- [ ] Everything is submitted by 23 December 2026, 11:59 p.m. IST.

Faked logs, staged demos or recycled projects mean disqualification.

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

Never claim TESTY is the first or the only tool of its kind.

## 11. Not in this version

Phone apps, app code repairs, automatic merging, and deployment.
