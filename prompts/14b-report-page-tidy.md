# Tirion task 14b: tidy the morning report page

`console/report-page.mjs` and its helpers work and look right. Make the code easy to read, and fix the points below. Edit only `console/report-*.mjs` (not `report-sections.mjs`). Another task is changing `console/public/` now: do not touch it.

**Structure.** `buildReportPage` is one function of about 190 lines, and `shiftMoments` one long chain. SonarQube blocks code like that, and nobody can read it.
- One small module for each part of the page (what needs you, what TESTY found, how the shift went, good to know, for developers, the top), each a pure function from facts to HTML. `buildReportPage` only gathers the facts once and puts the parts in order.
- In `shiftMoments`, one small function for each role's messages, chosen from a table by role.
- No function over about 30 lines, cognitive complexity of 15 at most, **no nested ternaries** (use early returns or a table), no nested template literals, no regular expression that can backtrack badly.
- Keep every present test passing without weakening it.

**Fix**
1. The moon icon beside `TESTY` does not show: its path was typed by hand and is broken. Load `icons/moon-stars.svg` like the other icons and delete the constant.
2. The four numbers at the top must be the approved ones: `Worked alone`, `Tests run`, `Repaired and proved`, `Merged without you`. `Tests run` adds up the attempts in every row of `problem.counts`, so it matches the console (1,188 for `night-1`). TESTY never merges, so the last is `0`. The rounds stay in the sentence under the headline.
3. Show the note about the order of the proof runs only when some of them failed. When all passed, the order says nothing.
4. In `Why it failed`, when the sentence starts with the name of a measured test, put that name in quotation marks.

Add a small test for each fix. Then build the page from `runs/night-1/` (read only) and check the numbers again.

Never read, list or write `.env`. One shell command at a time, each under 60 seconds; run only `console/report-page.test.mjs` and any new report test. Do not touch `runs/`, `sample/`, `demo/`, `crew/` or `TESTY_RULES.md`. No commits. Finish with what passed and what failed.
