# Tirion task 12: the new look and the main screens

Rebuild `console/public/` to match the approved design. The design is `submission/build/design-final.html`: read it in parts and take its words, sizes, colours and spacing exactly. It is a sketch with sample numbers: copy its look, never its numbers or its way of building HTML from strings. Edit only `console/public/`. Another task is changing `console/*.mjs` at the same time.

**Rules that do not change**
- Build every element with `h()` from `dom.js`. Text from a file, a website or an AI is never put in as HTML.
- The content policy allows only files from this server: no inline `style` attribute, no inline script, no CDN, no `srcdoc`. Set a changing width with `element.style.setProperty`.
- Fonts are `fonts/inter.woff2` and `fonts/geist-mono.woff2` (variable weight; fall back to the system font), Phosphor icons in `icons/<name>.svg` (used as CSS masks; regular everywhere, `<name>-bold.svg` inside the result circles; use no other icon family), logos in `logos/` (`tirion`, `omega`, `sonarqube`, `github`, `chrome` as `.png`; `playwright.svg`), pictures in `pictures.json`. They are already there; do not download anything.
- A number that was not recorded is shown as `not recorded`. Dates are real dates, never "Today". Say "round", never "patrol".
- Every state has an icon in a filled circle, a colour and a word. No moving pictures. Respect reduced motion.

**Shell** (`index.html`, `app.js`, `shell.js`, `theme.js`, `style.css` and small CSS files if clearer)
- Left menu, top bar and page column as in the design. Below 1000 px wide the menu shows icons with accessible names.
- Light and dark themes: follow the computer until the person chooses, then remember it. `theme.js` loads in the head so the page never flashes.
- Bottom left: what is running and since when. Top right: `Next test in 1 h 7 min` from `busy.endsAt`; `Run 3 of 5` from `busy.progress`; otherwise `Busy`; an orange `New test` button when free. One shared poll of `/api/overview` feeds both.
- **Star on GitHub** in the top bar, on every page: a plain link to `https://github.com/Zahir-Designer/testy-ai-agent-night-shift` in a new tab (`rel="noopener noreferrer"`). It makes no request and shows no count. Keep the address in one place.
- Every start button uses the same rule: while TESTY is busy it shows the wait and opens the running work.

**Screens and addresses**
- `#/` Overview: view only. Facts, connected tools with their real state from `/api/setup` (keep **Check again**; show Node there too). Omega and Playwright come with TESTY and have no check, so they say `Included`, never `Connected`, and the five agents from the newest shift.
- `#/website`, `#/project`, `#/sample`: the same forms and API calls as today, with every warning, permission tick and rule kept. Website keeps its plain list of what TESTY does and does not do, below the story.
- `#/running` opens the work in progress, or says that nothing is running and offers a start. `#/shift/<id>` and `#/job/<id>` keep all they do now: stages, log, stop, resume, reading the test before it runs, coverage, every run.
- `#/setup` opens the Overview tools. All old addresses keep working.
- `latest-report.js` and its test describe the old menu. Remove both once the new shell covers the same promise (the newest shift's result is one click away), with a test of its own.
- Small tests for the picture drawing and the countdown words go beside the existing ones.

The API you can count on is in `submission/build/11-interface-data.md`, points 1 to 4. Leave `#/why`, `#/guide`, `#/history`, `#/report` and Share as plain placeholder pages: the next task fills them.

Never read, list or write `.env`. One shell command at a time, each under 60 seconds; run only the test files you touch, one at a time. Ports 4180, 4173 and 4190 are in use. Do not touch `runs/`, `sample/`, `demo/`, `crew/` or `TESTY_RULES.md`. No commits. Small modules, clear names, no duplicate code, no nested ternaries. Finish with what passed and what failed.
