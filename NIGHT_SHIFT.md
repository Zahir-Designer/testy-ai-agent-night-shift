# TESTY at Night Shift

**You are the solo entrant. Your customer is a developer or QA engineer.** At the end of a run, that person wants an answer to one question: “Do I change my test, investigate the app, or collect more evidence?” TESTY starts with a small expense app and a known rule. Once a pending taxi receipt has been approved or rejected, its decision is final.

**Deadline · Wednesday, December 23, 2026, 11:59 p.m. IST (18:29 UTC).** A qualifying run takes six consecutive hours inside the event window. December 23 at **5:59 p.m. IST** is the mathematical latest start and leaves zero time to package or submit. Target an earlier start. [Official schedule](https://www.wemakedevs.org/hackathons/nightshift/schedule)

## 1. The challenge, one step at a time

| Step on the site | What you do for TESTY | What to keep |
|---|---|---|
| Pick a chore | Pick one recurring developer task. Ours is investigating a test that passes alone and sometimes fails beside another test. The nine starter ideas are suggestions. The official flaky-test idea fits. | A real test, an expected outcome and a repo you can use. A video at this step is optional. |
| Build your crew with Tirion | Use Tirion to plan and write the software. Give the investigator the job of gathering evidence and the verifier the job of checking whether the diagnosis holds up. Run those jobs on Omega. | Real build footage, source code, named jobs and a recorded handoff. |
| Clock out | Start the crew on a machine that stays awake. Let it do useful work on its own for six consecutive hours or longer. If it asks for help, answering interrupts that interval. | A timestamped log in `runs/` showing work throughout the interval, including failures. |
| Pull the plug | In a separate demonstration, stop the **worker process** during an unfinished job. Restart with the same run ID and saved state. Show the next unfinished step running once. | Before/after evidence for the same run, visible in the recording. Finalist judges may repeat it. |

**Two tools, two jobs.** Tirion is Sonar’s coding agent. You give it a task and it writes or edits files. Omega is Future AGI’s runtime. The program you built uses Omega to hand work between workers and recover progress. Playwright clicks the buttons and reads the actual page. SonarQube Cloud checks the repository and publishes a quality gate, a pass/fail decision about code quality. A browser assertion and a quality gate answer different questions. [Challenge and examples](https://www.wemakedevs.org/hackathons/nightshift#challenge) · [Official tool resources](https://www.wemakedevs.org/hackathons/nightshift/resources)

### What to submit

| Required item | What a judge should be able to open or do |
|---|---|
| 1. Public GitHub repository | Find a fresh, licensed event project. Read the README to understand the jobs, install the software, run it and reproduce the recovery demo. Disclose any other AI coding tools. |
| 2. SonarQube Cloud project link | Open the analysis for `main` and see the event gate passing on substantive code. Preserve the supplied gate and thresholds. |
| 3. Six-hour run log | Open the actual timestamped file and see six or more consecutive unattended hours of work during the event. Include it in the repo and point directly to it in the submission. |
| 4. Demo video, at most 3 minutes | Watch Tirion build, see Omega execute, see an actual stop/restart and see the evidence of qualification, including the gate and long run. |
| 5. Feedback form | Describe what worked, what broke and what was missing for both Tirion and Omega. Complete it when submitting on the WeMakeDevs project page. |

**Eligibility checklist.** Register each human entrant through the event page. Solo is allowed, or up to four people, with each person on one team. Follow the Code of Conduct. Create the project code, agents, repo and SonarQube project during the event, December 17 at 12:01 a.m. IST through the deadline. Work on your own time and hardware with a personal, permitted open-source or sample repo. Keep employer code, data, secrets and all credentials out of the entry. Fake logs, staged demos and recycled projects disqualify an entry. Tirion must be the main coding tool and the agents must run on Omega. [Rules](https://www.wemakedevs.org/hackathons/nightshift/rules) · [Schedule](https://www.wemakedevs.org/hackathons/nightshift/schedule) · [FAQ](https://www.wemakedevs.org/hackathons/nightshift#faq) · [Code of Conduct](https://www.wemakedevs.org/coc)

## 2. How to win

First, WeMakeDevs checks the submission items and qualifications above, then shortlists entries. Sonar, Future AGI and WeMakeDevs score finalists. For the combined prize, the organizers describe three levels of integration:

1. **Starting level.** Tirion writes the software and Omega runs it.
2. **Stronger.** An Omega worker reads a real SonarQube result and acts on it. For example, it holds a proposed fix while a check fails and records the reason.
3. **Strongest.** Omega sends each code change to Tirion. A real passing SonarQube result is a condition for merging. For TESTY, a developer reviews the patch and the team’s deployment process remains a separate step. A draft PR can exist while checks are pending. A PR count is not an entry requirement.

**Prizes.** Combined use earns $1,500. Best Tirion and best Omega each earn $1,000. A team can win one cash prize. For the separate morning-report prize, show a brief, honest handover in the demo, including failures and anything that needs a person. The prize is AirPods 5 for each team member. For the keyboard prize, publish on **both** X and LinkedIn before the deadline, mention Night Shift, tag Sonar, Future AGI and WeMakeDevs on both, and submit both links. For the Apple HomeView draw, register and star Omega on GitHub before submissions close. [Official prizes, tags and judging](https://www.wemakedevs.org/hackathons/nightshift#prizes)

## 3. Get started in the organizers’ order

1. **Install Tirion and choose a model.** Use its desktop app or CLI. Choose ChatGPT sign-in, GitHub Copilot, a supported API key or a local model. Tirion is free in beta. Model costs depend on your provider. This Mac already has a signed-in CLI. [Tirion install](https://www.tirioncode.com/docs/) · [Model setup](https://www.tirioncode.com/docs/providers/)
2. **Install Omega.** Use Node.js 22.18 or newer. The event’s fresh-machine flow below installs the CLI, selects a model, scaffolds one project, and installs the three project libraries. Use `@future-agi` packages. Omega’s model configuration is separate from Tirion’s. [Omega quickstart](https://github.com/future-agi/omega/blob/main/docs/public-docs/get-started/quickstart.md)
3. **Connect GitHub and SonarQube Cloud.** Create the public repo, import it into SonarQube Cloud with GitHub, configure analysis for the repo, make a real push and check `main`. The public-project offering is free. [GitHub onboarding](https://docs.sonarsource.com/sonarqube-cloud/getting-started/github/)
4. **Plan and build in Tirion.** The event offers a one-prompt starter in an empty folder. For this repo, `console/` started empty so we could keep the existing sample app and use one repo. The prompt covers the crew, disk recovery, logs, README and `.env.example`. Commit progress during the event. The recommended Omega recipes cover crash recovery (39), scheduled runs (41) and a supervised coding worker (52). [Our copyable prompt](TIRION_PROMPT.md) · [Official prompt and cookbook links](https://www.wemakedevs.org/hackathons/nightshift/resources) · [Event starter prompt](https://www.wemakedevs.org/hackathons/nightshift#challenge)
5. **Start the real night shift.** Use a dedicated run ID. Keep logs in `runs/`. Plan useful work over the interval, such as real test batches at intervals against the same known build. A quick local experiment proves the workflow only. Record actual elapsed time and actual results.
6. **Record recovery.** Use a different run ID so the filmed interruption leaves the long run undisturbed. Record the last finished unit, interrupt the next one, restart, then compare the evidence IDs.
7. **Submit before the deadline.** Open the event project page and provide all five items above. Add social links only if entering that bonus. Use the event Discord if the feedback or submission form is unavailable in your account. [Get started](https://www.wemakedevs.org/hackathons/nightshift) · [Help channels](https://www.wemakedevs.org/hackathons/nightshift/resources)

On a fresh machine using the **Omega CLI starter**:

```sh
npm install -g @future-agi/omega
omega setup
omega init my-night-shift
cd my-night-shift
npm install @future-agi/omega-core @future-agi/omega-sdk @future-agi/omega-memory
```

For **this existing checkout**, the starter has already been created. From the repository root, `npm ci` restores its locked dependencies. For a portable Tirion install, use the official install page. Keep credentials out of the repo. [Installer and resources](https://www.wemakedevs.org/hackathons/nightshift/resources)

## 4. Scorecard and demo

| Points | Judge | What earns the points for this project |
|---:|---|---|
| 25 | Sonar | Show Tirion implementing real code, a real issue addressed where available, and a passing SonarQube result on `main`. |
| 25 | Future AGI | Distinct worker roles, evidence passed between them, durable progress, successful recovery and a readable long-run log. |
| 20 | Both sponsors | Show Omega asking Tirion for a change and using SonarQube results to decide whether that change is ready. Higher integration score breaks a tie. |
| 20 | WeMakeDevs | Show why a real developer would trust the run. Keep the original expectation, show the evidence and catch a deliberately broken Reject action. Report inconclusive cases. |
| 10 | WeMakeDevs | A clear working demo under the three-minute limit. Show both tools and recovery. |

“Would a real team leave this running?” is a question about **trust**. A solo entrant can demonstrate it by showing the developer exactly what was observed and leaving the merge decision with them. The shortlist and finalist replay happen after entry. Winners are scheduled for early January 2027. [Official scorecard](https://www.wemakedevs.org/hackathons/nightshift#judging) · [Schedule](https://www.wemakedevs.org/hackathons/nightshift/schedule)

**Suggested recording, once the features exist.** Capture actual Tirion build footage while building, then assemble the final video later. Use 0:00–0:25 for the receipt problem and Tirion editing code. Use 0:25–0:55 for the two Omega jobs. Use 0:55–1:35 to stop and resume the same unfinished run, showing which evidence survived. Use 1:35–2:10 for the genuine six-hour log and the real gate on `main`. Use 2:10–2:50 for the morning report, proposed change, broken-case check and human decision. Leave ten seconds of margin.

## 5. Five agent interfaces worth opening

These are ranked by relevance to TESTY’s developer decision. The linked first-party pages show the actual product workflows.

| Rank | Agent or product | Where to look | What TESTY can learn |
|---:|---|---|---|
| 1 | Datadog Bits Code | In Flaky Tests, select a failure, inspect its latest failed run and use Generate fix. [Flaky management walkthrough](https://docs.datadoghq.com/cicd/features/flaky_management/) | Put the proposed repair beside the evidence that justified it. This is a direct competitor. |
| 2 | TestSprite | Open one run, follow its live counts, then read the report grouped by cause. [Report screen](https://docs.testsprite.com/web-portal/results/test-report) | Keep one run page from start through handover so a developer can revisit it. |
| 3 | QA Wolf AI | Follow its example of an investigation that ends in a repaired test or a bug report. [Investigation walkthrough](https://www.qawolf.com/blog/how-qa-wolf-ai-investigates-a-failing-suite) | Give a different next action when the app itself appears broken. |
| 4 | Playwright Test Agents | The Planner, Generator and Healer work with plans and test files. The separate Trace Viewer lets you select an action and inspect the page before and after it. [Agent workflow](https://playwright.dev/docs/test-agents) · [Trace Viewer](https://playwright.dev/docs/trace-viewer) | Show the exact action, receipt and resulting status behind a failure. |
| 5 | mabl agent | Its dashboard chat accepts a test goal and lets you follow a running session. [Browser agent walkthrough](https://docs.mabl.com/create-tests/browser-tests/agentic-test-authoring-for-web-apps/) | Ask for the action and expected outcome before attempting to judge a website. |

**How many exist?** I found no live agent-entry count on the public Night Shift pages. For market scale, Microsoft reported on November 17, 2026 that organizations had registered over **50 million agents** in its Agent 365 registry since May. That is a registration count across use cases. A worldwide total, a count of QA products and a count of Night Shift competitors would each require different data. [Microsoft’s dated registry figure](https://techcommunity.microsoft.com/blog/agent-365-blog/whats-new-in-microsoft-agent-365-ignite-2026/4571753) · [Event overview](https://www.wemakedevs.org/hackathons/nightshift)

## 6. Reading TESTY’s advice

Imagine two browser tabs display the same pending $25 taxi receipt. In one tab Approve succeeds. In the other tab Reject then sees Approved. Both tabs used the same receipt number. Repeat with two fresh receipts and check whether both actions now work. Finally, deliberately break Reject in the sample app and verify that the test still catches the broken behavior.

| What the evidence says | What the developer should do |
|---|---|
| Both actions work on fresh receipts. Sharing one causes the second action to fail. The broken-case test catches a real failure. | Change the **test setup** to create one pending receipt per test. Preserve the checks for Approved and Rejected. Review and rerun the actual patch before merging. |
| Reject fails even on a fresh receipt in the normal app. | Inspect the app’s Reject handler and its response. Keep the test that revealed the failure. |
| The browser could not start, there are too few observations, or the failure did not recur. | Resolve the setup problem or collect more evidence. Leave the code unchanged for now. |

The local console is aimed at this bundled browser fixture. A later integration for another app needs an authorized test environment, a known flow and expected result, and repo access for code edits. Pasting an arbitrary URL cannot tell TESTY what a correct order, approval or rejection means. Native phone apps would need their own runner and tests.
