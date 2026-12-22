# Tirion task 2c: pass the quality gate, then act on the research

TESTY_RULES.md is the authority. Read all of it, especially sections 5, 6, 11 and 12. Write code to the standard in section 11: small modules that read top to bottom, clear names, early returns.

## Part 1: SonarQube (the gate on main is failing on security)
Fix the cause of each issue. Do not suppress anything.
1. crew/test-support/fake-playwright.mjs line 8, path traversal from command-line arguments: resolve the file and require it to be a `.spec.mjs` directly inside the working directory before reading. Also constrain the report and log paths it writes.
2. crew/workspace.mjs line 52, `git` found through PATH: run git from a fixed, unwritable location with a minimal environment, with a clear error if it is missing. Check every other place that starts a program by bare name.
3. crew/patch-review.mjs line 48 and crew/store.mjs line 67, regular expressions with super-linear backtracking: replace them with simple string handling or a linear pattern. Check the other patterns in crew/ for the same problem.

## Part 2: act on the research
4. Frequency: for each test, alone and together, count attempts over every completed round of the shift. Report the pass rate and a label: `frequent` when it fails in 10% of attempts or more, `occasional` when less, `none seen` when it never failed. A test that always fails is `every time`, not flaky. Always show the number of attempts beside the label. Order "What needs you" with app bugs first, then frequent, then occasional.
5. Clean run chance: the share of whole-file runs in which every test passed, before the repair (from the Investigator) and after it (from the Verifier).
6. Proof runs: verify a repair 20 times by default, with a `--proof-runs` option. Always include every seed on which the Investigator saw a failure, and the rest from its other seeds and then new seeds. One failure still rejects the patch. Keep each run a separate saved step, so a restart repeats none.
7. For shared data, name the test that changed the record and the test that suffered, as separate fields.
8. If a later round reaches a different cause for the same test, record the change and show it in the report.
9. Every finding in the report starts with one short "In plain words" sentence that a person who does not write code would understand. Keep the detailed evidence below it.

Put the new measurements in their own small module with tests. New behavior needs tests, including resume.

Working notes: never read, list or write any `.env*` file, including through wildcards or `ls -a`. One shell command at a time, short output, each under 60 seconds. Run test files separately. A trial shift is running: do not edit sample/, demo/ or TESTY_RULES.md, do not touch runs/ or console/runs/, and do not stop processes you did not start.

Limits: no commits, pushes or live Tirion calls. Finish with what passed and what failed.
