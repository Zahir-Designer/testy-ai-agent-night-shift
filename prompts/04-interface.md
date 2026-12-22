# Tirion task 4: the TESTY interface

Read README.md, prompts/02-night-crew.md, crew/ and console/ first. Plan, then build. The user is new to testing, so every screen uses short, plain English.

## The story the interface tells
1. A test sometimes fails. 2. TESTY finds out why. 3. TESTY has Tirion repair the test on a separate branch. 4. TESTY proves the repair and opens a draft pull request. 5. The developer reviews it in the morning and decides whether to merge.

## Screens, in console/
- **Start:** three choices. "Try the sample app"; "Test a website"; "Test my project".
  - Test a website asks for the address, what to do in plain words, and what should appear when it works. Explain that an address alone cannot tell TESTY what correct means. Tirion writes a Playwright test from it, TESTY shows the test, then repeats it a chosen number of times and reports steady pass, steady failure or flaky. Require confirmation that the user may test the site. Allow http and https only, limit repetitions and rate, and never store passwords.
  - Test my project takes a local folder containing Playwright tests, lists them and lets the user pick. Say clearly that this runs that project's code on this computer. Never edit the original folder; work in an isolated git worktree.
- **Live shift:** the five agents (Investigator, Fixer, Verifier, Publisher, Gatekeeper) as clear stages, current activity, elapsed unattended time and a readable log.
- **Morning report:** lead with "What needs you". For each problem: the file and line, what happened with real counts, why, the before and after code, proof that a broken app is still caught, the SonarQube result and the pull request link. Show failures and inconclusive results plainly.
- **Setup:** checks Node, Chrome, Tirion, GitHub and SonarQube, each with ready or the exact step needed.

Redesign for clarity and polish: strong hierarchy, generous spacing, readable type, responsive layout, keyboard access, reduced-motion support, and honest empty, loading and error states. Keep the loopback, Host, Origin and content type protections. Never display invented data.

## Design faults to remove from the current screen
A design check flagged these in console/public/. The redesign must not carry them over:
- thick accent borders on rounded cards;
- the oversized italic serif headline, and the tiny uppercase label directly above it; use an upright headline that says what TESTY does;
- text too close to the edge of its container; keep at least 12px of space inside bordered or coloured boxes;
- small label lines placed directly above headings, such as "Finding"; let the heading speak for itself;
- the cream page background; choose a deliberate palette that suits a developer tool.

Read TESTY_RULES.md first. It is the authority for behavior and wording.

## Reuse, do not rebuild
crew/ already has the readiness check (`crew/check.mjs`), plain-words sentences, measurements, pull request state and the morning report data. Read them from there and from `runs/<shift-id>/`. Show the pass rate with the number of runs, the frequency label and the clean run chance before and after. Say on screen that the sample faults were placed there on purpose. The interface may start a shift only after a clear click, and never turns on publishing by itself.

Working notes: never read, list or write any `.env*` file, including through wildcards or `ls -a`. One shell command at a time, short output, each under 60 seconds. Run test files separately. A trial shift is running: do not edit crew/, sample/, demo/ or TESTY_RULES.md, do not touch existing files in runs/ or console/runs/, and do not stop processes you did not start. If crew/ needs a change, list it at the end. No commits.

## Limits
Do not push, publish or open a pull request during this build; test with fakes. Do not contact external websites. Small modules that pass SonarQube, with tests for new behavior. Update README.md with installation and use. Finish with what passed, what failed and exact commands.
