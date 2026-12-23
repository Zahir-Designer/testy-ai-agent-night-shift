# The pull-the-plug test

On 23 December 2026 at 18:02 IST a short shift was started, and 12 seconds after Tirion's repair arrived the whole process group was killed with `kill -9`, while the Verifier was checking that repair. Twenty seconds later it was started again with `--resume`.

- Reused, not repeated: the Investigator, the Fixer (with Tirion's finished repair) and 11 finished proof runs.
- Tirion was called once in total. Publishing was off.
- [`terminal-output.txt`](terminal-output.txt) is what the terminal printed, with the time of each line. The two lines starting with `***` were written by the small script that pulled the plug.
- [`night-shift.log`](night-shift.log) is TESTY's own log, and [`morning-report.md`](morning-report.md) its report.
