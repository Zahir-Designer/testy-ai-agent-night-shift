# TESTY AI agent - Night Shift

TESTY helps a developer decide what to change when a browser test passes alone and fails beside another test. In the bundled expense app, Approve and Reject can both open the same pending $25 taxi receipt. Only the first decision sticks. TESTY checks whether assigning a fresh receipt to each test removes that interference and whether the original check still catches a genuinely broken Reject button.

## Open the local console

Install Node.js 22.18 or later and Google Chrome. From this folder run:

```sh
npm ci
npm start
```

Open [TESTY in your browser](http://127.0.0.1:4180/). Start an investigation on the bundled expense app, then open its evidence, advice and log. One repetition is enough to see the two possible click orders. Increase repetitions for more observations. A short run uses the installed Omega and Playwright libraries and a local headless Chrome. It needs no model API key. The console starts its own disposable expense fixtures.

The investigator and verifier run as two Omega workflow steps. They record actual Chrome results on disk. Both click orders are exercised deliberately, so the measured counts describe this experiment. They do not estimate how frequently a real team’s CI will hit that order. A successful negative control means the check correctly failed when Reject was deliberately broken.

## Explore the expense app by hand

In a separate terminal, `npm run demo` starts the sample expense app on port 4173. Create a pending receipt:

```sh
curl -X POST http://127.0.0.1:4173/claims
```

Open `/claims/` followed by the returned ID on that server in two tabs. Approve in the first, then reject in the second. Both show Approved. Give each tab a separate pending receipt and the second tab can reject its own. `TESTY_DEMO_BROKEN_REJECT=1 npm run demo` starts a demo in which Reject leaves the claim Pending.

## Night Shift

- [Read the event guide and scorecard](NIGHT_SHIFT.md).
- [Open the prompt used for the console build](TIRION_PROMPT.md).
- [Read the full project brief](BUILD_BRIEF.md).

Tirion built the local investigation and console. Codex assisted with planning, the sample fixture, integration, documentation and verification. Claude Code assisted with planning, task briefs, review and testing. The two workflow steps currently perform controlled browser experiments and derive advice from the observed results. Runtime AI repair, validation of its actual code patch, public GitHub and SonarQube integration, and a qualifying six-hour run remain competition work. Code advice in this version is for developer review.
