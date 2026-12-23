# Tirion task 11: the data the new interface needs

Edit only `console/*.mjs`, `console/*.test.mjs` and `console/README.md`. Another task is changing `console/public/` at the same time: do not touch it. Start each point with a failing test.

1. **One thing at a time, wherever it started.** A shift started in the terminal is invisible to `ctx.work`. Put the answer in one new module, `console/busy.mjs`, and use it everywhere: `GET /api/overview`, and every place that takes the slot (`startShift`, `createWebsiteTest`, `runWebsiteTest`, `createProjectTest`). While any shift is alive, starting anything answers 409 with a plain sentence.
   `overview.busy` is `null` or `{ kind, id, title, canStop, startedAt, endsAt, progress }`.
   - `canStop` is true only for work this console started.
   - `endsAt` (ISO) is set for a shift only: now + its budget − its working time. Never earlier than now. It is the latest end, because a shift may finish sooner.
   - `progress` is `{ done, total }` for a website or project test that is running, else `null`. Those have no known end, so `endsAt` is `null`.
2. **Facts of the newest shift.** `overview.latest` is `null` or `{ id, status, title, roundsFinished, intervalMs, testRuns, workingMs, budgetMs, repaired, appBugs, pullRequests, tirion: { calls, limit, durationsMs, costUsd, inputTokens } }`.
   - `testRuns` adds up the attempts in the saved findings (`measuresOf` already combines rounds).
   - Cost and tokens come from the last `tirion: completed in …` line saved in each `tirion/*.result.json` (`error` field), such as `116,615 input and 891 output tokens, $0.07`. When any call has no such line, the total is `null`: never guess or add up a part.
   - Work it out only when `shift.json` has changed since the last request, so a page that polls stays light.
3. **History titles.** Each item in `overview.shifts` also gets `title` (`Sample app, quick try`, `Sample app, long shift`, else `Sample app, shift`) and `roundsFinished`. Each item in `overview.jobs` also gets `passed` and `runs` (runs that finished).
4. **The person's answers.** `POST /api/shifts/<id>/answers` with `{ problem, answer }`; `answer` is `correct`, `false-alarm`, `later` or `null` to clear it; `problem` must be a known suspect id. Save them in `runs/<id>/answers.json`, apart from every measured file. Return them as `morning.answers`. An answer is an opinion: it never changes a count, a verdict or the report.
5. **Static files.** Serve `woff2`, `svg`, `png` and `json` from `public/` with the right type, as bytes. Keep the path rule as strict as it is now, and keep every header and the content policy exactly as they are.

The tests use temporary folders and make no live call. Never read, list or write `.env`. One shell command at a time, each under 60 seconds; run only the test files you touch, one at a time. Ports 4180, 4173 and 4190 are in use. Do not touch `runs/`, `console/runs/`, `sample/`, `demo/`, `crew/` or `TESTY_RULES.md`. No commits. Small functions with clear names, no duplicate code, no nested ternaries. Finish with what passed and what failed.
