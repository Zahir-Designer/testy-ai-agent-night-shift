# Task 15: last fixes to the TESTY interface

Read `TESTY_RULES.md` sections 2 and 5 first. The screens are built. Fix only what is listed here, in `console/public/`, `console/server.mjs` (item 8) and `console/server.test.mjs` (item 7). Keep the look, the words and the structure. Small, readable changes: no nested ternaries, no function over 30 lines, no duplicate CSS blocks.

Rules for working: never read, list or write `.env`. One shell command at a time, each under 60 seconds. Run touched test files one at a time. Ports 4180, 4173 and 4190 are in use. Do not touch `runs/`, `console/runs/`, `sample/`, `demo/`, `crew/`, `console/report-*.mjs` or `TESTY_RULES.md`. No commits. Do not start a shift or call Tirion, SonarQube or GitHub.

## On every width
1. **History rows.** The date column starts at a different place in each row, because each row is its own grid with automatic columns. Give all rows the same fixed column shares, so names, dates and results line up under each other.
2. **Notices.** `.notice` uses a thick coloured stripe on its left side. Replace it with a full 1px border in a soft tint of the same colour, and a small icon from `icons.js` before the title (check for good, info for neutral, warning for problems). This is used on the overview, sample, project and website screens.
3. **Report cards.** "The app is broken" says twice that a developer needs to repair the app. Say it once. The cards have too much empty space at the bottom: make the bottom padding equal to the top padding.
4. **Website form.** The permission hint touches the bottom edge of the box. Give that row the same padding on all four sides, with the button centred on the row.

## At 390px wide (phone)
5. Cards on Overview, Testing guide, Report and Run the sample app run to or past the right edge of the screen. They must have the same 16px margin on the left and on the right, and nothing inside may be cut (now "Done" is cut to "Don"). Look for a missing `min-width: 0` or a fixed minimum width in the page grid.
6. Website form: the "Should appear" label is wider than its chip, and the "Write my test" button falls out of the box and covers the story card below. On a phone each label sits above its field, and the button sits inside the box, full width, under the permission line. History: the result ("Stopped: can be resumed") covers the name. On a phone put the name on the first line, the date and count on the second, and the result on the third. The report's Before and After bars are only 40px long on a phone: put the count under the bar so that the bar uses the full width.

## Tests and the tab icon
7. `console/server.test.mjs` still expects `<main` in `index.html`. The page now draws its own `<main>` inside `<div id="app">`. Change that one check to look for `<div id="app"`.
8. The browser asks for `/favicon.ico` and gets 404. Add a `<link rel="icon" type="image/svg+xml">` to `index.html` that points at an SVG already in `console/public/icons/` (the moon with stars, in the brand orange; add one small coloured file `icons/tab-icon.svg` if needed).

## Done means
Check at 1360px and 390px, light and dark, by opening your own copy of the server on a free port with Playwright (already installed) and measuring: no element's right edge is past the window width, no two of name, date and result overlap in a history row, and the submit button is inside its form box. Say what you measured. All touched tests pass.
