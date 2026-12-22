# Tirion task 5: pass the gate, fix the interface, make the words match the counts

Read sections 6 and 11 of TESTY_RULES.md first. No shift is running, so crew/ and console/ may both be edited.

## Part 1: SonarQube (the gate on main is failing on reliability)
Fix the cause; do not suppress.
- console/public/poll.js line 29: a promise is neither awaited nor given a rejection handler. A failed poll must show an honest error and keep trying.
- console/shift-view.mjs line 16: a regular expression with super-linear backtracking. Check the other patterns in console/ for the same problem.

## Part 2: the interface, from looking at every screen with real data
1. `npm start` does not load the settings file, so Setup says Tirion and SonarQube are not ready although `npm run check` says they are, and shifts started from the console would fail. Load it the way `npm run shift` does.
2. Opening `http://localhost:4180` shows raw JSON. Redirect a GET for a page from localhost to 127.0.0.1 on the same port. Keep refusing every other host, and keep every protection on the API.
3. After moving between screens, a bright blue focus line is drawn across the whole page above the content and the footer. Keep moving focus for screen readers, but draw no outline on the main area. Keep focus rings on links, buttons and fields.
4. Moving between screens keeps the old scroll position, so Live shift opened halfway down. Start each screen at the top.
5. Setup rows have about 5px of space at the sides. Give them the same padding as other boxes.
6. Morning report: add a short summary at the top from real data, for example "2 tests repaired and proved. 1 app bug needs you. SonarQube passed. Worked alone for 10 min." Include interruptions and failures when there were any. Start every sentence with a capital letter. Do not repeat the same "What needs you" sentence word for word inside each card. Link "review" to the code change on the page instead of naming a patch file.
7. Live shift: the status pills stretch across the stage cards; size them to their text. Write stage results in plain words, not "c0001-shared-claim: verified" or "app-bug: app-bug." Do not show setting names there; Setup explains them.
8. The log on screen: hide the "Omega workflow.step" lines by default, with a clear "Show technical lines" control. Say "round" everywhere on screen, never "patrol".
9. console/investigation.mjs and console/test.mjs are no longer used by the screens. Check that nothing needs them, remove them, and move any test that still protects something useful. Keep existing evidence in console/runs/.
10. Website and project jobs saved as `runs/web-*` and `runs/project-*` must be ignored by Git, because they can hold details of private sites and projects.

## Part 3: crew/plain-words.mjs and the log

In a real trial the shared-data test failed in 18 of 18 whole-file runs and in 0 of 18 runs alone, but the report said it "sometimes fails". Plain words must follow the measured counts:
- shared data that fails in every shared run: it passes alone and fails every time after the other test has run;
- shared data that fails in some shared runs: it sometimes fails, with the count;
- early check: "sometimes" only when it failed in some runs, with the count;
- never say "sometimes" for a test that failed every time.

Also correct the resume line in the log. After a real kill it said "reused 2 finished roles and 0 finished steps" and then listed 6 reused steps. Print the summary with the true number, counted from what is saved, or leave the count out until it is known. The log is shown to judges, so it must not contradict itself.

Start with failing tests. Keep each sentence short and free of code terms.

Working notes: never read, list or write any `.env*` file. One shell command at a time, each under 60 seconds. Do not edit sample/, demo/ or TESTY_RULES.md, and do not touch runs/ or console/runs/. Run test files separately. A console may be running on port 4180: do not stop it; use another port. Update README.md and console/README.md where they changed. No commits. Finish with what passed and what failed.
