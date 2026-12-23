# Task 18: the report must show the exact code change

The morning report has a section "For developers: the exact changes". Its lines go through the privacy cleaner in `console/report-safe.mjs`, and the cleaner damages ordinary code:

- the comment `// One pending claim is created for the whole file and both tests use it.` is shown as `a folder outside the project One pending claim is created...`
- `await page.goto('/')` is shown as `await page.goto(a folder outside the project)`

A page that says "the exact changes" must show them exactly. It must also still never show a private folder, a secret or a value read from `.env`.

1. A code comment (`//`, `///`, `/*`, `*/`), a lone `/`, a web route such as `'/'` or `'/claims/1'`, a regular expression and a web address in the diff stay exactly as they are.
2. A path that starts at a computer's own folders is still hidden, in a diff and in prose: under `/Users`, `/home`, `/root`, `/private`, `/tmp`, `/var`, `/etc`, `/opt`, `/Volumes`, `/mnt`, `~/`, `../` that leaves the project, and `C:\`. Everything in `hide` is still hidden.
3. Prose keeps today's stricter rule. Use the narrower rule for diff lines only, and give the two rules clear names. Every regular expression runs in linear time (SonarQube rule S8786).

Tests: the two damaged lines above come out unchanged; a diff line with each kind of private path is hidden; a hidden value inside a diff line is hidden; and the built report of `runs/night-1` does not contain "a folder outside the project" in its changes section.

Rules for working: never read, list or write `.env`. One shell command at a time, each under 60 seconds. Run the touched test files one at a time. Ports 4180, 4181 and 4190 are in use. Do not touch `runs/`, `sample/`, `demo/`, `crew/` or `TESTY_RULES.md`. No commits. No live calls.
