# TESTY console

A local web page for one person on this computer. Node.js **22.18+**, Google Chrome and the root dependencies are needed. From the repository root:

```sh
npm start        # same as: node console/server.mjs
```

Open **http://127.0.0.1:4180/** (not localhost). The server binds only to IPv4 loopback and refuses any request whose `Host` is not the loopback address. A write (`POST`) is accepted only with a matching `Origin`, `Content-Type: application/json` and, when sent, `Sec-Fetch-Site: same-origin`. Bodies are small JSON objects and unknown fields are refused. Do not expose it through a proxy.

## Screens (`public/`)

Start, Try the sample app, Test a website, Test my project, Live shift, Morning report and Setup. The page is plain ES modules with no build step and no framework. Text is always added as text, never as HTML. Each `view-*.js` draws one screen; `app.js` is the router (`#/...` addresses); `dom.js`, `format.js`, `poll.js` and `api.js` are shared helpers.

## Server modules

| Module | Job |
|---|---|
| `server.mjs` | HTTP server, static files, routing through the protections |
| `guard.mjs` | Host, Origin and content type checks, headers, body limits |
| `api.mjs` | The JSON routes, as a list |
| `shifts.mjs`, `shift-view.mjs` | Starting, resuming and reading crew shifts in `runs/<id>/`; the live screen's data |
| `morning.mjs`, `report-sections.mjs` | The morning report as data, read from the crew's own files |
| `website-input.mjs`, `website-spec.mjs`, `website-test.mjs` | Test a website: input checks, the task for Tirion, the guard on the test it writes, the two-step flow |
| `project-scan.mjs`, `git-worktree.mjs`, `project-test.mjs` | Test my project: list tests, isolated Git worktree, repeat one file |
| `repeat.mjs`, `spec-runner.mjs` | Repeating a test file and the plain verdict; one real Playwright run in a clean environment |
| `jobs.mjs` | Saved jobs and the single work slot |

The crew's readiness check (`crew/check.mjs`), plain words, measures and report readers are reused, not copied.

## Rules the console keeps

- A shift starts only from a click (`confirmed: true`) and never with `--publish`.
- A website test runs only after the person has read the test Tirion wrote, confirmed that they may test the site and chosen 3 to 20 repetitions.
- A website test is refused when it opens another site, loads other code, uses a fixed pause, skip, retries or hides errors. Chrome is also held to the one site named.
- A project test runs in a Git worktree outside the project; the original folder is not edited. It runs that project's code on this computer, and the screen says so before the click.
- Nothing is invented: a missing value is shown as missing.

## Tests

```sh
node --test console/*.test.mjs console/test.mjs
```

The tests use a real console on an ephemeral port with a fake Tirion, a fake Playwright runner and a throwaway Git project. They make no network request. `console/test.mjs` and `investigation.mjs` belong to the earlier two-step expense experiment, which is kept and still tested but is no longer started from the screen.
