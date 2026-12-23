# Task 17: show the friendly name of a shift

The shift page's heading says "Shift shift-20261223T125013-f67f". That is a folder name, not a name for people. The history list and the top bar already say "Sample app, quick try" and "Sample app, long shift".

1. The heading of a shift page, and of its report page inside the console, uses the same friendly name as the history list, from the same single place in the code. Do not write the naming rule twice.
2. The folder name stays visible once, small and in the mono font, on the line that says when the shift started, so a developer can find the files.
3. Nothing else changes.

Rules for working: never read, list or write `.env`. One shell command at a time, each under 60 seconds. Run the touched test files one at a time. Ports 4180, 4181 and 4190 are in use. Do not touch `runs/`, `sample/`, `demo/`, `crew/` or `TESTY_RULES.md`. No commits. No live calls.

Done means: the heading reads "Sample app, long shift" for `night-1`, a test covers it, and the touched tests pass.
