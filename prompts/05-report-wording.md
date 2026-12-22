# Tirion task 5: make the plain words match the counts

Read sections 6 and 11 of TESTY_RULES.md, then crew/plain-words.mjs and crew/measures.mjs.

In a real trial the shared-data test failed in 18 of 18 whole-file runs and in 0 of 18 runs alone, but the report said it "sometimes fails". Plain words must follow the measured counts:
- shared data that fails in every shared run: it passes alone and fails every time after the other test has run;
- shared data that fails in some shared runs: it sometimes fails, with the count;
- early check: "sometimes" only when it failed in some runs, with the count;
- never say "sometimes" for a test that failed every time.

Also correct the resume line in the log. After a real kill it said "reused 2 finished roles and 0 finished steps" and then listed 6 reused steps. Print the summary with the true number, counted from what is saved, or leave the count out until it is known. The log is shown to judges, so it must not contradict itself.

Start with failing tests. Keep each sentence short and free of code terms.

Working notes: never read, list or write any `.env*` file. One shell command at a time, each under 60 seconds. Do not edit sample/, demo/, console/ or TESTY_RULES.md, and do not touch runs/. No commits. Finish with what passed and what failed.
