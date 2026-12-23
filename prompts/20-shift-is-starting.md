# Task 20: say "starting" instead of an error in the first seconds of a shift

After a click on Start, the page opens `#/shift/<id>` at once. The shift program needs a few seconds before it writes its first file. Until then `GET /api/shifts/<id>` answers 404, and the page shows "TESTY could not load this screen. There is no such shift."

1. When the shift has no saved state yet and its id is the one this console has just started (`ctx.work.current` is a shift with that id), `GET /api/shifts/<id>` answers 200 with `{ starting: true, live: null, morning: null }`. Any other unknown id still answers 404 with the same sentence.
2. The live page then shows a calm screen: the heading "The shift is starting", one sentence, "This takes a few seconds. The five agents appear here by themselves.", and the usual "Stop the shift" button when this console may stop it. It keeps asking until the shift appears, then draws the normal screen by itself.
3. The morning report page for a shift that is starting shows the same heading and sentence, not an error.
4. If the shift program ends before it writes anything, the id is unknown again and today's error is shown. That is right: do not hide it.
5. Keep the change small and in the files that own these jobs (`console/api.mjs`, `console/public/view-live.js`, `console/public/view-morning.js`). No function above cognitive complexity 15.

Tests, first failing and then passing: the starting shift; an unknown id while another shift is starting still gives 404; the live page keeps asking while starting and then draws the shift; the report page while starting.

Rules for working: never read, list or write `.env`. One shell command at a time, each under 60 seconds. Run the touched test files one at a time. Ports 4180, 4181 and 4190 are in use. Do not touch `runs/`, `sample/`, `demo/`, `TESTY_RULES.md` or `README.md`. No commits. No live calls.
