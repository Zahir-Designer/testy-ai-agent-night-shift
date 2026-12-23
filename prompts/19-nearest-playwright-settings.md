# Task 19: use the Playwright settings that belong to the test

"Test my project" runs the picked test from the top folder of the project. When the settings file (`playwright.config.*`) sits lower down, beside the tests, it is ignored. Playwright then uses its own defaults and looks for a browser that may not be installed, so every run ends in "could not finish". TESTY's own repository shows this: `sample/early-check.spec.mjs` has its settings in `sample/playwright.config.mjs`.

1. For the picked test file, look for a Playwright settings file in the test's own folder, then in each folder above it, up to and including the project's top folder. The first one found is used, and is passed to Playwright explicitly. The names Playwright itself accepts: `playwright.config` with `.ts`, `.js`, `.mts`, `.mjs`, `.cts`, `.cjs`.
2. Only a regular file inside the isolated copy counts. A symbolic link that leads outside the copy is ignored. The search never goes above the project's top folder.
3. When none is found, everything stays as it is today, except that the run uses the Chrome that is installed on this computer, if Playwright allows that without editing the project. If it does not, leave that part and say so in your final answer.
4. When a run cannot start because the browser is missing, the result page says so in one plain sentence with the step to take, instead of only "could not finish". Never show a private folder path.
5. One small module with one job for finding the settings file. No function above cognitive complexity 15. No slow regular expressions (S8786).

Tests, first failing and then passing: settings beside the test; settings one folder up; both present (the nearest wins); none; a link that leads outside is ignored; the chosen file reaches the Playwright command; the missing-browser sentence.

Rules for working: never read, list or write `.env`. One shell command at a time, each under 60 seconds. Run the touched test files one at a time. Ports 4180, 4181 and 4190 are in use. Do not touch `runs/`, `sample/`, `demo/`, `TESTY_RULES.md` or `README.md`. No commits. No live calls.
