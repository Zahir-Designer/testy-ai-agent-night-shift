# Tirion task 13: guide, story, history, report and sharing

Continue from task 12, with the same rules and the same design file. Edit only `console/public/`, `README.md`, `console/README.md`, and one route in `console/api.mjs` with its test: `GET /api/shifts/<id>/report.html`, which sends the page from `console/report-page.mjs` with the content policy that module exports, and the same id checks as the other shift routes. The console's own policy stays unchanged.

1. **`#/why`** and the story under the website form: the three parts one below another, each in its own closed box with its number (`[ 01 / 03 ] THE PROBLEM`) inside the box above the title, and beside it its small picture from `pictures.json` (two text layers, the grey one and the accent one; one `role="img"` with its `alt`). Load the pictures once. The three facts at the top come from `overview.latest`; leave the strip out when there is no shift. Keep the study link and the honest note about the sample app.
2. **`#/guide`**: What do you have, the steps for each choice, Connect your tools once, and What your result means. Keep the words in one data file, apart from the drawing code.
3. **`#/history`**: every shift and test, newest first, with a search by name and working filters for type and for the last 7 or 30 days or all. An honest count such as `6 of 11 shown`. Each row opens its result.
4. **`#/report`** opens the newest shift's morning report; `#/shift/<id>/report` opens a given one. The design's summary, before and after bars and proof come first. Everything the present report shows stays, inside `Show the details`: counts, the failing order, the code before and after, SonarQube, pull request, what went wrong. Add Correct, False alarm and Look later, saved through `POST /api/shifts/<id>/answers`, and say they are the person's opinion.
5. **Share** (report and history): copy a short summary; open, save, or print the designed report from task 14 (`GET /api/shifts/<id>/report.html`; its `?answers=1` adds the person's answers); and for history one HTML file and a spreadsheet (CSV). TESTY sends nothing by itself. The report can leave out the person's answers.
   - Escape every value in the saved HTML file. In the CSV, quote every value and put `'` before one that starts with `=`, `+`, `-` or `@`.
   - Leave out folder paths and full web addresses with their query; show the project folder's name and the site's name only.
   - Print the report by opening its page in a new tab and calling `print()` on that window once its fonts are ready. Print the history through a print style.
   - Test the summary, the HTML and the CSV as plain functions, with hostile values.
6. **The star line**: `Found this useful? A star helps other people find TESTY.` with the same link, once, at the end of a finished report and of a finished website or project result. Never a pop-up, and never before a result exists.
7. Remove files and styles that nothing uses now. In `README.md`, turn `Set it up` into **Get started**, directly after the short introduction: what you need, the numbered commands from clone to `npm start`, then the address to open, with a line that Tirion and SonarQube can be connected later for a first look. Put a **Get started** link and a **Star** link just under the title. Fix every link that pointed to the old heading. Then update both README files: the screens, sharing, themes, that a shift from the terminal also counts as busy, and the licences of the fonts (OFL) and of the Phosphor icons (MIT).

Same limits as task 12: no `.env`, one shell command at a time under 60 seconds, touched test files only, no other folders, no commits. Finish with what passed and what failed.

**Also in `README.md`** (task 13): the last section is out of date and contradicts the opening. It still says the pull request step never ran on real GitHub and the gate has not passed. Replace it with what is true, with links as proof: how Tirion built TESTY (each task in `prompts/` and what it delivered), the SonarQube issues found and fixed, the long run's log, and the other AI tools used.
Say which version of the code the long shift ran on (commit `e283f3b`), because small improvements were made afterwards.

**The report route.** `renderShiftReport(entry, { answers })` in `console/report-input.mjs` gives the HTML and `REPORT_CONTENT_POLICY` in `console/report-page.mjs` the policy. Another task is tidying `console/report-*.mjs` now: import them, do not edit them.

**Fix three things seen in the browser**
1. *Connected tools*: the cards are too full. A connected tool shows its name, its one-line role and its state, nothing more. Show the check's own explanation only when a tool needs something, under the card's first line and across its full width. A long word or address must wrap inside the card.
2. *Test a website*: each hint repeats its placeholder. Keep the placeholders, remove those hints from view (keep them for screen readers), and let the text boxes start one line high and grow.
3. In the same form, `Only test a site that is yours...` starts further right than the tick's own label. Line it up under the label, and put the button at the right end of that row, as in the design.

Story boxes, exactly as in the present `design-final.html`: label, a clear gap, an 18 px title, roomy padding, a picture 250 px wide.
