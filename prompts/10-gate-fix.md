# Tirion task 10: pass the gate again

SonarQube fails main on two points. Fix the cause; do not suppress.
1. console/port.mjs line 11 (S7773): use `Number.NaN`. Also make sure an empty `TESTY_PORT=` line, as in `.env.example`, means the default port, with a test.
2. console/public/latest-report.js line 30 (S9383): a promise is neither awaited nor given a rejection handler. A failed refresh must leave the link as it was and be tried again. Check the other files in console/public/ for the same slip.

Then one small fault: "Test my project" lists test files that Git ignores or that were never committed, but the run uses a copy of the last commit, so those cannot run. List only files that are in the last commit (`git ls-tree -r --name-only -z HEAD`, through the same trusted Git lookup the project already uses). Start with a failing test.

Never read, list or write `.env`. One shell command at a time, each under 60 seconds; run only the test files you touch, one at a time. Ports 4180 and 4173 are in use. Edit only console/ and README.md. No commits. Finish with what passed and what failed.
