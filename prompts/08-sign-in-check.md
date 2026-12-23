# Tirion task 8: notice an expired sign-in early, and say so plainly

Read sections 7, 8 and 11 of TESTY_RULES.md. A real shift found this. Tirion's model sign-in had expired. `npm run check` still said "Tirion ready", and the shift only wrote "Tirion failed (exit 1). Marked needs-human". The real reason ("isn't signed in") was hidden in a saved file.

1. `npm run check` and the console's Setup screen: besides finding the program, make one tiny real Tirion call with a short time limit, in an empty temporary folder, and report "signed in and answering" or the exact step to take. Use the shared runTirion code. Never print a session, token or account name. In Setup, do not repeat this call on every refresh.
2. At the start of a shift, make the same check once and log the result. If it fails, keep going with the investigation and say clearly that repairs are waiting for the sign-in.
3. When a Tirion call fails because of the sign-in, log and report the plain reason and the step to take. That call must not use up the shift's limit of Tirion calls, and the repair must be tried again in the next round. Other failures keep today's behavior.
4. The morning report lists the problem under "What needs you" while it lasts, and says when it was solved.

Start with failing tests and use the existing fakes. Working notes: never read, list or write any `.env*` file. One shell command at a time, each under 60 seconds. Run test files separately. Do not touch runs/, console/runs/, sample/, demo/ or TESTY_RULES.md. No live Tirion calls and no commits. Update the README. Finish with what passed and what failed.
