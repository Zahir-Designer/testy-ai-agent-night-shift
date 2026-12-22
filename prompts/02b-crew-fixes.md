# Tirion task 2b: make the crew work live and match the rule book

Read TESTY_RULES.md first; it is the authority. The crew in crew/ is written, but a real run found problems. Fix these, keeping modules small.

1. Live bug: `--grep ^title$` in crew/playwright.mjs matches nothing, because Playwright matches grep against the full title, which includes the file and describe names. Every "alone" attempt failed with "No tests found". Match the exact test title at the end of the full title. Make crew/test-support/fake-playwright.mjs behave like the real one (full title) so the tests would have caught this. Confirm with the real runner that each suspect test in sample/ runs alone and runs exactly one test.
2. crew/shift.test.mjs hangs: its last `--resume locked` continues an hour-long shift. Bound it so the whole file finishes in under a minute, and make sure no child process can outlive a test.
3. Verifier rule: reject a patch that adds or keeps a fixed pause (`waitForTimeout`, `setTimeout` or similar) in the repaired test. Add tests.
4. Context for the Fixer: include sections 2 and 5 of TESTY_RULES.md, read from the file, in the task given to Tirion, instead of a second hand-written list of rules.
5. Findings must answer section 6: record the failing line, start and finish times, the round, app fixture hash, Chrome version, and conditions, and show them in the morning report. Lead the report with what needs the developer. For each repair show the before and after code.
6. Gatekeeper: SonarQube returns status NONE before a gate has been computed. Report it as `unknown`, not `failed`, and still hold the patch.
7. Fix these SonarQube findings: console/investigation.mjs line 98, do not pass `observe` directly to map; console/public/app.js line 17, request URL built from unsanitized input; console/public/app.js lines 84 and 86, unhandled promises; console/public/index.html lines 38 and 40, tabindex on non-interactive elements (keep the scrolling regions keyboard accessible, for example as a labelled region with a real focusable control).
8. Link TESTY_RULES.md from README.md, and remove README statements that are no longer true.

Working notes: never read, list or write any `.env*` file, including through wildcards or `ls -a`; they are already done. One shell command at a time, short output, each under 60 seconds. Run test files separately.

Limits: no commits, pushes or live Tirion calls. Do not touch runs/ or console/runs/. Finish with what passed and what failed.
