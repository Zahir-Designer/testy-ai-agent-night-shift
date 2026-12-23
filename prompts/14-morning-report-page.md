# Tirion task 14: the morning report people receive

Build the page a person shares after a shift. The approved look is `submission/build/report-design.html` (its fonts are left out to keep it short): copy its layout, words, sizes, colours and print rules. It must read well for someone who does not write code, and print on A4 with no finding split across pages.

**Where.** New files only: `console/report-page.mjs` (a pure function: data in, one complete HTML text out), small helpers beside it when a part has its own job, and tests. Do not edit `console/api.mjs`, `console/server.mjs` or `console/public/`: two other tasks are changing them now, and task 13 adds the route. Export the page's content policy from the same module so the route can use it. The fonts, icons and `sunrise.json` are already in `console/public/`.

**The page.** One file that opens without TESTY and asks the internet for nothing: styles inside, `fonts/inter.woff2` and `fonts/geist-mono.woff2` as data, icons as inline SVG, the picture from `sunrise.json` (two text layers, `grey` and `accent`). No script. The policy to export, for this page only: `default-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`.

**The five parts, always in this order**
1. *What needs you*: app bugs first, then repairs to review, then tests TESTY is not sure about. When nothing is left, say so plainly.
2. *What TESTY found*: one block for each problem: a status in words with its icon, a short title, one sentence, the bars, then the facts (why it failed, what changed, time to repair, proof, what next).
3. *How the shift went*: the important moments with their time, read from `night-shift.log`: start, each cause found, each repair, each SonarQube result, each stop and restart, the last finished round.
4. *Good to know*: everything from `What went wrong`, stops, dropped connections, the sample note when the sample was tested, and what the proof means.
5. *For developers*: the exact code changes, added and removed lines marked with `+` and `-` as well as colour.

**The bars.** One bar for each real run of the test that failed, in the order they happened, from the log. A failure is tall and orange, a pass is short and green, so the picture also works without colour. Before and after use the same scale. Give each its count in text and an `aria-label`. With more than 240 runs, group neighbours and say how many runs one bar stands for.

**The words come from the results, never from this night.** Start from `buildMorningReport` and add only what it lacks.
- The headline is made from the counts, such as `Two tests repaired. One bug needs you.`, `Nothing failed tonight.` or `One test repaired. Nothing else needs you.` Cover zero, one and many. Say "repaired" only for a verified repair.
- Keep the title and sentences for each cause in one table. An unknown cause falls back to `plainWords`.
- When TESTY was stopped, say how often and for how long, and never call the shift uninterrupted. While it still runs, say `still running`.
- A missing number is `not recorded`. Never guess one.
- Show times in the time zone of the computer and name that zone.

**Safety.** Escape every value. Links only for real `https` addresses. No folder paths outside the project, no `.env` value. `?answers=1` adds the person's saved answers as `Reviewer says: Correct`; without it they are left out.

**Tests** (`console/report-page.test.mjs`): the three headlines above; an app bug that is not called repaired; a shift with a restart; a shift still running; no findings; hostile text in every value; no `<script`, no outside address loaded; the bars match the log's order and counts. Also build the page once from the real shift in `runs/night-1/` (read only) and check that it says 6 h 30 min, 22 rounds and the counts in its `morning-report.md`.

Same limits as task 12: no `.env`, one shell command at a time under 60 seconds, touched test files only, never touch `runs/`, `console/runs/`, `sample/`, `demo/` or `TESTY_RULES.md`, no commits. Finish with what passed and what failed.
