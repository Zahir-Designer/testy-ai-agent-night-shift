# Task 16: fix the four SonarQube issues that block `main`

SonarQube Cloud failed the quality gate on commit `dbe689d` (new reliability rating C). Fix each cause. Never suppress a rule, never change the gate.

1. `javascript:S8786`, `console/latest-shift.mjs` line 14: the regular expression can backtrack with super-linear run time. Use plain string handling or an expression with no overlapping repeats.
2. `javascript:S9383`, `console/public/view-overview.js` line 22: a promise is neither awaited nor given a rejection handler. Handle the failure in a way that the person sees something true, as the other views do. Do not hide it with `void`.
3. `javascript:S8786`, `console/report-safe.mjs` line 28: the same kind of regular expression. It hides private values in the shared report, so it must keep hiding everything it hides now.
4. `javascript:S7773`, `console/report-time.mjs` line 15: use `Number.NaN`.

Then look through the files added since commit `5ae1793` in `console/` for the same three patterns and fix those too.

For 1 and 3 add one short test each: the old good inputs still give the same answer, and a hostile input of 50,000 characters finishes in under 200 ms.

Rules for working: never read, list or write `.env`. One shell command at a time, each under 60 seconds. Run the touched test files one at a time. Do not touch `runs/`, `sample/`, `demo/`, `crew/` or `TESTY_RULES.md`. No commits. No live calls.

Done means: all four are fixed, the touched tests pass, and you name each fix in one line.
