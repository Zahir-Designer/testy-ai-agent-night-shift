# TESTY console

A local web page for one person on this computer. Node.js **22.18+**, Google Chrome and the root dependencies are needed. From the repository root:

```sh
npm start        # same as: node --env-file-if-exists=.env console/server.mjs
```

`npm start` loads the settings file `.env` the way `npm run shift` and `npm run check` do, so Setup shows what a shift will see. From this folder, `npm start` loads `../.env`.

Open **http://127.0.0.1:4180/**. A page requested as `localhost:4180` gets a `302` redirect to `http://127.0.0.1:4180/` (a fixed address from the socket's own port, with nothing taken from the request) when it asks for `/` or `/index.html`; any other path is refused. The server binds only to IPv4 loopback and refuses every other request whose `Host` is not the loopback address, including every API call and write made through `localhost`. A write (`POST`) is accepted only with a matching `Origin`, `Content-Type: application/json` and, when sent, `Sec-Fetch-Site: same-origin`. Bodies are small JSON objects and unknown fields are refused. Do not expose it through a proxy.

## Screens (`public/`)

Overview (`#/`, with Setup at `#/setup`), Why TESTY, Testing guide, Test a website, Test my project, Run the sample app, Running now, History, Report, and the live shift, job and morning report screens. The page is plain ES modules with no build step and no framework. Text is always added as text, never as HTML. Each `view-*.js` draws one screen; `app.js` is the router (`#/...` addresses; every screen opens at the top and focus moves to the main area without a ring); `dom.js`, `format.js`, `poll.js` and `api.js` are shared helpers. A failed poll draws the real error and tries again; the screens say "round", never "patrol".

- **Words and drawing are apart.** `guide-words.js`, `story-words.js` and `why-words.js` hold the words of the guide and the stories; `view-guide.js`, `story.js` and `view-why.js` only draw them. The story pictures come from `pictures.json`, loaded once.
- **History** (`history-rows.js`, `view-history.js`): every shift and test as rows, newest first, filtered by name, type and period, with an honest count (`6 of 11 shown`).
- **Report** (`view-morning.js`, `report-findings.js`, `report-details.js`, `answers-control.js`): the summary, bars and proof first; everything the report knows is under *Show the details*. The answers Correct, False alarm and Look later go to `POST /api/shifts/<id>/answers` and are labelled as the person's opinion. `#/report` opens the newest shift.
- **Sharing** (`share-dialog.js`, `share-report.js`, `share-history.js`, `share-text.js`, `share-clean.js`, `send-out.js`): a short summary, the designed report page (open, save, print), and for the history one HTML file and a CSV. The summary, the HTML and the CSV are plain functions with tests that use hostile values. Nothing is sent: a click copies, saves or prints. Folder paths and full web addresses are never put in a shared file. The report is printed by opening `report.html` in a new tab and calling `print()` once its fonts are ready; the history prints through a print style.
- **The star line** (`star-line.js`): one line at the end of a finished report and of a finished website or project result, never a pop-up and never before a result exists.
- **Themes** follow the computer until the person chooses one; `theme.js` loads in the head so the page never flashes.
- **Licences.** The fonts (Inter, Geist Mono) are under the SIL Open Font License (OFL) and the Phosphor icons under the MIT licence; the texts sit beside them in `public/fonts/` and `public/icons/`.

## Server modules

| Module | Job |
|---|---|
| `server.mjs` | HTTP server, static files (html, css, js, json, svg, png, woff2; fonts and pictures as bytes), routing through the protections |
| `guard.mjs` | Host, Origin and content type checks, headers, body limits |
| `api.mjs` | The JSON routes, as a list. `GET /api/shifts/<id>/report.html` (same id checks as the other shift routes; `?answers=1` adds the person's answers) sends the page of `report-page.mjs` with its own content policy, `REPORT_CONTENT_POLICY`; the console's policy for everything else is unchanged |
| `setup-checks.mjs` | The Setup check. Tirion's sign-in is a real call, so its answer is remembered for 10 minutes; `POST /api/setup/recheck` (the **Check again** button) asks again |
| `busy.mjs` | The one answer to "is TESTY busy?": a live shift counts wherever it started (the terminal too). Used by `GET /api/overview` and by every place that takes the work slot; while a shift is alive, starting anything answers 409. `overview.busy` is `null` or `{ kind, id, title, canStop, startedAt, endsAt, progress }` |
| `latest-shift.mjs`, `shift-state.mjs` | `overview.latest`: the facts of the newest shift (test runs, repairs, Tirion calls, cost and tokens from each call's last `tirion: completed in …` line, `null` if any call lacks one). Reworked only when `shift.json` changed. `shift-state.mjs` reads shifts and their status |
| `answers.mjs` | `POST /api/shifts/<id>/answers` with `{ problem, answer }` (`correct`, `false-alarm`, `later` or `null`). Saved in `runs/<id>/answers.json`, returned as `morning.answers`; an opinion that never changes a count, verdict or report |
| `shifts.mjs`, `shift-view.mjs`, `stage-results.mjs` | Starting, resuming and reading crew shifts in `runs/<id>/`; the live screen's data, with each stage's result in plain words and the log's technical lines marked |
| `morning.mjs`, `morning-summary.mjs`, `report-sections.mjs` | The morning report as data, read from the crew's own files; the summary sentences at its top, counted from saved results |
| `website-input.mjs`, `website-spec.mjs`, `website-checks.mjs`, `website-test.mjs` | Test a website: input checks, the task for Tirion (never built without the address, the goal and the expected result), the guard on the test it writes, the `// Checks: "..."` comments that say what each `expect` covers, the two-step flow |
| `project-scan.mjs`, `git-worktree.mjs`, `project-test.mjs` | Test my project: list tests, isolated Git worktree, repeat one file |
| `repeat.mjs`, `spec-runner.mjs` | Repeating a test file and the plain verdict; one real Playwright run in a clean environment |
| `jobs.mjs` | Saved jobs and the single work slot |

The crew's readiness check (`crew/check.mjs`), plain words, measures and report readers are reused, not copied.

## Rules the console keeps

- A shift starts only from a click (`confirmed: true`) and never with `--publish`.
- A website test runs only after the person has read the test Tirion wrote, confirmed that they may test the site and chosen 3 to 20 repetitions.
- A website test is refused when it opens another site, loads other code, uses a fixed pause, skip, retries or hides errors. Chrome is also held to the one site named.
- A website test is also refused when a `// Checks: "..."` comment is missing, quotes words the person did not write, or is not followed by an `expect`, or when an `expect` has no such comment. Tirion gets one automatic second attempt that names the problem; after that the job stops with a message and nothing runs.
- The review screen shows the expected result beside the list of what the test checks, taken from those comments, and says plainly that TESTY cannot judge whether the list covers everything. The person decides.
- A project test runs in a Git worktree outside the project; the original folder is not edited. It runs that project's code on this computer, and the screen says so before the click.
- Nothing is invented: a missing value is shown as missing.

## Tests

```sh
npm test         # from the repository root; or one file at a time: node --test console/shifts.test.mjs
```

The tests use a real console on an ephemeral port (never 4180) with a fake Tirion, a fake Playwright runner and a throwaway Git project. They make no network request. The earlier two-step expense experiment (`investigation.mjs`, `test.mjs`) was removed because no screen uses it; its evidence stays in `console/runs/`, its write-boundary test is now `guard.test.mjs`, and its check of Omega's checkpoint resume is now `crew/omega-resume.test.mjs`.

Browser-side helpers that need no page (`public/poll.js`, `public/format.js`) have tests beside them in `public/`.

The jobs this console saves as `runs/web-*` and `runs/project-*` are ignored by Git; `job-privacy.test.mjs` checks it.
