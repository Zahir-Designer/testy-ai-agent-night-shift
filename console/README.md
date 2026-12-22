# TESTY — the interference notebook

A local functional preview, using the existing root dependencies and bundled `demo/server.mjs` only. Node.js **22.18+**, installed Google Chrome, and the root Omega 1.9.0 / Playwright packages are required. No API key, model service, installation, or external target is needed. This build uses deterministic Omega tool workers, not LLM agents.

From the repository root:

```sh
node console/server.mjs
```

Open **http://127.0.0.1:4180/** (not localhost). The console binds only to IPv4 loopback. It rejects write requests unless Host, Origin and JSON content type match the console. Do not expose it through a proxy. Only the bundled expense fixture is accepted; there is no target URL input.

Choose 1–30 repetitions (default 2) and start an investigation. Chrome runs headlessly through Playwright. Each repetition includes fresh Reject, both shared action orders, both isolated action orders, and broken Reject: ten unchanged status assertions in six trial fixtures. Two pages are opened while Pending for paired trials; actions then run in controlled order. This reproduces first-decision interference, **not a simultaneous randomized race or a statistical failure-rate estimate**. Isolated pages have separate claims and click concurrently; their listed order is launch order, not a claim about completion order. Fixture servers use ephemeral loopback ports and fresh in-memory data per trial. IDs must be interpreted alongside their trial fixture, not globally. Raw evidence stores actual IDs, timestamps, order, expected and observed status.

## Two jobs and durability

1. **Investigator**: fresh Reject and shared claims. Writes `investigator.json` and hands evidence to the next Omega node.
2. **Verifier**: separate claims and `createExpenseServer({brokenReject:true})`. The rejection assertion must fail with Pending in that control. Writes `evidence.json` and the morning report.

`AgentWorkflowRunner` from the installed official `@future-agi/omega-core` executes both nodes. Its synchronous `onCheckpoint` hook atomically saves `checkpoint.json`; `resume()` skips completed nodes. Completed trial JSON artifacts also make node replay idempotent. A trial interrupted before its atomic artifact commits can be repeated; this is at-least-once execution, not an exactly-once browser-action claim. Tool journaling is deliberately disabled because the trial artifact store controls replay. The verifier reads the persisted investigator artifact on recovery.

All evidence lives in **console/runs/<timestamp-and-id>/**: run metadata, fixture SHA-256, Chrome version, trials, job evidence, JSONL log, Omega output/checkpoint, and `report.md`. Missing Chrome or launch/navigation failures are infrastructure errors, never expected test failures. Results are derived only from observed assertions. The UI refreshes saved state every two seconds and retains the selected run in its URL.

Restart the same console process with its disk directory intact to automatically resume the interrupted `running` run. For an infrastructure-error run, fix the prerequisite and click **Resume this run**. A completed run is read-only on resume. Do not run multiple console processes against the same data directory. Disk checkpoints do not protect against hardware loss or multiple writers.

## Offline checks

```sh
node --test console/test.mjs
node --check console/server.mjs
node --check console/investigation.mjs
node --check console/public/app.js
```

The tests exercise real Omega failure/checkpoint/resume without a browser or listener, plus verdict and request-boundary logic. They are not an end-to-end browser run. The local console has also been exercised in Chrome, and a separate interruption test resumed with its completed trial evidence intact. New installations begin with an empty run history.

## Qualification still pending

- Capture a real stop/restart on video and show the evidence that survived.
- Add randomized shared-claim races and broader surrounding-test/patch verification. Current shared comparisons control action order to establish the mechanism; isolated assertions run concurrently.
- Route a proposed test-only edit through Tirion, apply and verify the actual patch, preserve the negative control, and require developer review. The displayed snippet is advice only.
- Add scheduled unattended work and record a real six-consecutive-hour event-window run; this bounded preview is not that run.
- Retrieve the real SonarQube Cloud gate without changing the event gate. No gate status is claimed here.
- Complete repository licensing/disclosures, qualifying recordings, event feedback and submission artifacts. No publication, commits, pushes, deployment or PR creation is implemented.

Only installed local Omega declarations/JS were consulted. Remote cookbooks 39/41/52 were not fetched; scheduling and coding-agent delegation remain future work. No event gate configuration was changed.
