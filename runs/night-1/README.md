# The long shift: 23 December 2026

TESTY worked alone from 11:06 a.m. to 5:36 p.m. India Standard Time: **6 hours 30 minutes, in one session, with no stop and no question for anyone.** These are the shift's own files. Nothing in them was edited afterwards; only the temporary `work/` folder was left out, and this page was added.

- [`night-shift.log`](night-shift.log): every step, with its time in UTC (India is 5 h 30 min ahead).
- [`morning-report.md`](morning-report.md): what TESTY found, repaired and proved.
- [`patches/`](patches): the two repairs Tirion wrote.
- `shift.json`, `patrols/`, `steps/`, `tirion/`, `publish/`: the saved progress and results behind the report.

It ran 22 rounds on commit `e283f3b` (now numbered [`d7d94c2`](https://github.com/Zahir-Designer/testy-ai-agent-night-shift/commit/d7d94c2), with the same files), with this command:

```sh
npm run shift -- --id night-1 --publish
```

The sample tests contain faults that were put there on purpose, so TESTY had something real to find. The two draft pull requests were first opened in an earlier trial on the same day; this shift found the same faults, had Tirion write new repairs, and reused those branches instead of opening duplicates.
