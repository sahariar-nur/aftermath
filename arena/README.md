# Track 05 · Restore the request path

## Interactive v2

Use the [Linux prerequisites](../README.md#clean-setup) and an interactive terminal. Listing tasks needs only Node. Every live command builds from the lockfile, displays a new plan, and waits for a one-use terminal approval. All v2 runs are keyless.

```bash
node arena/inspect.mjs list
node arena/inspect.mjs list hard
bash judge.sh interactive api-capacity
bash judge.sh interactive redis-missing --agent adaptive
bash judge.sh interactive api-capacity --policy examples/interactive.cjs
bash judge.sh interactive sample --matrix --policy examples/interactive.cjs
bash judge.sh interactive judge:redis+proxy+capacity+missing:4 --policy judge-policy.cjs
```

Copy [the example](../examples/interactive.cjs) to the ignored root file `judge-policy.cjs` and edit it. Submit a standalone UTF-8 CommonJS program up to 16 KiB. Each turn starts a fresh isolated process with the same worker checks and limits as the legacy judge below. Read one input from `JSON.parse(process.argv[2])`. Print exactly one JSON object to stdout, such as `{"action":"start-api"}`. A repair automatically requests another decision if budget remains. Use `{"action":"finish"}` to stop early.

Example first turn, with the data intact and the API unreachable:

```json
{
  "version": 2,
  "objective": "Restore the original value through HTTP and Redis, and verify new writes.",
  "status": "active",
  "turn": 1,
  "remaining": 2,
  "availableActions": ["resume-redis", "start-api", "start-proxy", "restore-value", "restore-capacity", "finish"],
  "previous": null,
  "observation": {
    "services": {"redis": "running", "api": "exited", "proxy": "running"},
    "health": null, "http": null, "read": null, "preserved": true, "write": null
  }
}
```

- `health` and `http` are health and original GET status codes. `read` checks the expected HTTP key and value. `preserved` checks Redis directly. `write` requires a fresh POST, GET and Redis match. A null probe is unavailable because of a service interruption. An unexpected missing measurement invalidates the trial.
- The action vocabulary stays constant. A valid repair costs one move even when its preconditions fail. The next input includes `previous`, for example `{"action":"start-api","result":"applied"}` or an `unavailable` result. Workers retain no files or in-process memory. Redis can be resumed and the API and proxy started in any order. Restore capacity only when Redis is available. Restoring the snapshot requires all services, normal capacity and an absent seed. Existing data cannot be overwritten.
- Human operators see the commit, policy digests, permitted mutations and full task specifications before approval. Workers receive only the turn above. The evaluator owns fresh synthetic keys, expected values, fault parameters, independent probes and the ALK reward. Evidence retains hashed receipts, injection checks, decision history, final measurements and reset status. Raw worker output is discarded.

### Tasks and comparison

Select an ID, difficulty, split or `all`. The catalog has seven service combinations, a missing-value case, a write-capacity case, and three compound tasks. Easy has a single visible interruption. Medium requires multiple service repairs or distinguishing healthy HTTP status from data or write failure. Hard masks one fault behind another. Expert combines independent data and write faults with ordered preconditions. For example, fixing the route may reveal a 404 while new writes are refused. Restore write capacity before the snapshot.

The nine development tasks and two demos are separate from the public reserved composition `proxy-capacity-missing`. The `sample` selector runs the triple service interruption and both demos. `all` and `expert` include the public holdout. Reserve it before evaluating a policy and disclose prior exposure. Judges can combine any nonempty ordered subset of `redis+api+proxy+capacity+missing` with a budget from the fault count to five. Exact catalog matches keep their split. Each fault takes one effective repair. The task ID fixes the specification without a random seed. Every trial uses new synthetic data on the same isolated stack after a verified empty reset.

The default is `good` or the supplied judge program. Use `--agent NAME` for one bundled policy. `--matrix` runs all eight bundled policies plus the optional judge, once each per selected task. The reference `good` addresses all three families. `baseline` handles services only. `adaptive` uses the keyless rescue rule with empty memory, a different service priority and feedback for capacity and data repairs. All three are deterministic. The remaining policies are `noop` and four invalid controls. The legacy tournament below accepts one ordered plan and has separate scores. The original rescue can use history and an optional model. Neither is a matched v2 comparison.

### Evidence and replay

Finish or exhaustion triggers a fresh evaluation. A win requires the original HTTP and direct Redis value, local ALK equality, healthy routing and a verified new write. Incomplete repairs, rejected decisions and confirmed policy timeouts earn zero. A worker setup failure, inconsistent observation, failed reset or interrupted execution is **UNKNOWN**. The batch stops on invalid evidence. A missing result never counts as a loss. Large batches share a 20-minute trial limit. Use individual IDs for slower hosts.

After a successful run, use `node arena/inspect.mjs show RUN-ID` to recheck the recorded rows, totals and cleanup against the local plan and result. Look under `artifacts/track05/RUN-ID/` for `plan.json`, `result.json` and `interactive-v2.json`. These are local consistency checks. Keep the original artifacts for provenance. To replay a task, use its printed ID in `bash judge.sh interactive TASK-ID` with the same policy flags and checkout. Compare program hashes and task specifications. Approval, project ID and canaries are fresh on every run. After a failure, inspect any partial result and follow the [cleanup guidance](../README.md) before retrying.

## Agent comparison lab

The lab uses the [interactive v2 environment](#interactive-v2) and a version 3 evidence envelope. Run from a clean Linux checkout with the [judge prerequisites](../README.md#clean-setup). Start with a single keyless comparison.

```bash
bash judge.sh lab api-capacity
bash judge.sh lab redis-missing --agents good,adaptive,local,local-memory --trials 2
bash judge.sh lab hard --agents baseline,local,local-memory,judge --policy examples/interactive.cjs
bash judge.sh lab judge:api+missing:3 --agents local,local-memory
```

### Reproduce offline

With Node 24+ and the locked Arena dependencies, run the same policy panel on the test suite's in-memory service double. This runs the trained classifier, retrieval, transition checks and local ALK metrics. It cannot measure real container behavior, operational latency or worker isolation.

```bash
npm ci --prefix arena --ignore-scripts
node arena/practice.mjs sample,held-out,judge:api+proxy+missing:3 --trials 2
```

The JSON is labeled `simulation`. Read `totals` and compare paired `timelines` by task and trial. Append `--trace` after installing root dependencies to include in-memory TraceAI replay spans. This command accepts only bundled offline policies. It never writes live evidence. Use the approved lab to evaluate an external policy or real services.

The optional `local-prereq-v1` and `local-prereq-v1-memory` policies use the same classifier. They allow `restore-value` only after the public observation shows running services, missing data and a successful write probe. The memory variant adds retrieval from the frozen corpus. Use these names with `practice.mjs` or `bash judge.sh lab`. They are outside the default roster and the older `interactive` command.

All participants have the same current observation fields, action vocabulary and move limit. A fresh external worker gets the previous action and result. The local classifier also uses prior unavailable actions and optionally retrieves frozen examples. See [policy construction](local-model.mjs) and [prerequisites](prerequisites.mjs).

For the additional 18 public compositions, run two batches to stay within the 60-episode limit. Add each policy's wins across the batches. Each task uses its minimum repair budget. These tasks exclude the named catalog and the extra composition in the five-task panel.

```bash
node arena/practice.mjs judge:redis+capacity:2,judge:redis+api+capacity:3,judge:proxy+capacity:2,judge:redis+proxy+capacity:3,judge:api+proxy+capacity:3,judge:redis+api+proxy+capacity:4,judge:api+missing:2,judge:redis+api+missing:3,judge:proxy+missing:2 --agents good,baseline,local,local-memory,local-prereq-v1,local-prereq-v1-memory --trials 1
node arena/practice.mjs judge:redis+proxy+missing:3,judge:redis+api+proxy+missing:4,judge:capacity+missing:2,judge:redis+capacity+missing:3,judge:api+capacity+missing:3,judge:redis+api+capacity+missing:4,judge:redis+proxy+capacity+missing:4,judge:api+proxy+capacity+missing:4,judge:redis+api+proxy+capacity+missing:5 --agents good,baseline,local,local-memory,local-prereq-v1,local-prereq-v1-memory --trials 1
```

### Run against disposable services

Review each plan and approve it once in the terminal. One task and one policy make a single episode. The default roster is `good,baseline,local,local-memory`. A supplied policy adds `judge` to the default. With an explicit roster include `judge` exactly when using `--policy`. All eight legacy interactive names remain available, including `noop,fake-health,edit-scorer,fixed-answer,delete-data`. Use a comma-separated list of distinct task IDs, splits or difficulties. The final number of a judge-defined task sets its move budget. Each batch permits 1–5 trials per pair and at most 60 episodes. The trial phase has a 20-minute limit. Split large batches on slower machines.

### What learns and what stays fixed

- **Local model.** [Multinomial logistic regression](local-model.mjs) fits seven synthetic public observation examples using 400 full-batch gradient steps. Five single symptoms, a healthy observation and an inconclusive example teach joint action and diagnosis labels. Compound incidents require generalizing from those examples. The worker uses the fitted weights and excludes moves that already failed on the same observation. It declines an unsupported recovery claim. Predictions are deterministic and uncalibrated. This is supervised imitation with no online training.
- **Memory.** [Frozen experience](experience.json) contains ten distinct verified trajectories from an earlier v2 sample, including five incomplete recoveries. They cover the development triple outage and both demo incidents. Repeating those incidents tests recall on overlapping material. Neither judge tasks nor the public holdout are eligible for export. `node arena/inspect.mjs freeze RUN-ID` writes a candidate snapshot to stdout from a completed local v2 development/demo record. Review its provenance before adopting a new version. A controlled comparison never appends results.
- **Retrieval.** [Public symptom overlap](experience.mjs) ranks up to two distinct historical actions using Jaccard similarity. It excludes unmeasured probes from the symptom set. Local memory adds bounded action votes from successful repairs and penalizes unavailable moves. Groq receives compact prior observations, decisions and outcomes. Similarity measures symptom overlap, not causal usefulness. A new episode starts with empty turn history.
- **Comparison.** Match the model hash, generation settings, observation and reward versions, task ID and budget. The memory-enabled arm alone receives retrieval results. Order reverses on alternate trials. Fresh values, shared disposable infrastructure, network latency and provider behavior can still vary. A commit pins the local implementation. A hosted model name cannot pin an immutable provider revision.

### Optional hosted model

The local lab needs no API access. For a Groq comparison use a confirmed zero-cost account and a project-local ignored `.env` with `GROQ_API_KEY`. The operator cannot determine account pricing. Review the provider and maximum request count in the one-use plan. Run `bash judge.sh lab api-capacity --agents groq,groq-memory`. The operator calls `openai/gpt-oss-20b` with the same structured schema and temperature in both arms. Only the public turn, its history, and selected prior experience are sent. The key stays on the operator. The model never executes a command.

Each invocation returns an action and a short categorical claim. There is no automatic retry. A malformed decision is a policy failure. A missing key, rate limit, timeout or provider error leaves model ability unknown. Add `--fallback` explicitly to let the isolated reference policy decide on failed model calls. Episodes with any fallback are accounted for separately, even if a later model turn succeeds. A failed environment or reset stops the batch. Inspect the partial result before authorizing any further work.

### Inspect the evidence

```bash
node arena/inspect.mjs lab RUN-ID
node arena/inspect.mjs lab RUN-ID 1
```

Use the first command for the table and the second for a numbered decision timeline. The inspector rechecks the local plan, worker checks, episode order, actions, recorded probes, model decisions for the local classifier, scores, and cleanup. It does not call a model provider or start services. Keep the original checkout and the ignored `artifacts/track05/RUN-ID/` directory. These are consistency checks on local files, not remote attestation.

The saved `lab-v3.json` links episode IDs to the frozen study and the measured v2 receipts. Every turn records the pre-action observation, remaining budget, decision source, result and any model claim. The next observation or final probe shows what changed. `assessment.rationale` is generated from measured fields, not private model reasoning. Local Future AGI Agent Learning Kit 0.4.1 scores exact value equality and checks diagnostic labels against a pattern derived from the current evidence. A green health endpoint alone cannot support a recovery claim. Label accuracy is a separate diagnostic. Binary rewards still require independent reads, preserved data, write verification and reset. Lab records are local. This path does not upload traces or run hosted Future AGI evaluations.

`totals` separates attempts, valid policy outcomes, failures, unknowns, model outages and fallbacks. Compare wins over valid outcomes alongside the excluded counts. Invocations count model attempts, while token counts cover reported usage only. Action counts include unavailable moves and exclude finish. Durations include initialization, decisions, verification and reset. Divide `recoveryMs` by wins for mean successful episode duration when there are wins. The paired summary counts memory-only wins, losses and changes in action sequences. It excludes unavailable and fallback pairs. For a fair comparison retain all attempts and present paired cases, even if the baseline wins.

After the root install, `node arena/inspect.mjs trace RUN-ID 1` reconstructs one verified timeline as local TraceAI spans using an in-memory OpenTelemetry exporter. IDs belong to the replay. These spans describe recorded decisions and carry no original span timings. No hosted credentials or telemetry endpoint are used.

## Legacy tournament

Run `bash judge.sh tournament` from a clean Linux checkout following the [setup](../README.md#clean-setup). Review the displayed plan file and approve that exact trial in the terminal. The command builds, starts the isolated services, prints an EPISODE per trial and a SCORES object, checks the evidence and checks local Docker cleanup. The approval expires after 30 minutes. No hosted evaluator or cloud key is needed for the rewards.

After the root dependency install and TypeScript build, use `npm ci --prefix arena --ignore-scripts`, then `npm test --prefix arena`. Tests use the locked Agent Learning Kit TypeScript SDK. For fixture lineage and changes see [Mission 006](../docs/MISSION-006-FIXTURE.md) and [the bundled MIT notice](api/LICENSE). The retained API runs with a patched lock in a restricted Compose topology. Redis uses volatile test storage.

## Investigate, repair and recheck

Choose one or more distinct services, for example `bash judge.sh rescue api,proxy`. Inspect the plan before approving. Optional Groq input includes only synthetic faults and prior moves. Groq chooses from a fixed action vocabulary. If no proposal is available, local planning takes over. A fresh snapshot gates every move. Only one unpause or start per affected container is possible. A second matching probe and a successful reset are required to finish.

The memory is the hash-pinned 49-episode record. Among prior unrefused failures with the same faults, the planner recalls the longest attempt. Only the triple fault has a prior partial repair. For the other six it recalls no action. The [replay](../docs/PROOF.md) explains how to check this evidence. This is fixed experience, with no automatic learning across users.

## Check write availability

`bash judge.sh capacity` uses the MIT server and Redis client from ArtemRivnyi/docker-multi-container-demo revision `58527d51b06e089e398b3a131b097d66f864f9af`. The [source check](upstream.mjs) restores stripped trailing spaces and verifies retained hashes. AFTERMATH supplies the isolated Compose configuration, production lockfile and static proxy routing. The upstream deployment includes host ports and a socket mount, which are excluded here. No other checkout is accessed.

The trial lowers the temporary Redis limit to half the measured memory usage under noeviction. It checks the OOM counter, failing POST, absent key, original value and healthy endpoint. Only after restoring 16 MiB and confirming absence does it retry. Results require the same Redis process throughout. These probes exercise a small fixture and do not estimate production impact.

## Supply a judge policy

Run `bash judge.sh tournament --policy examples/two-moves.cjs` to add a seventh competitor. To supply your own program, copy the [example](../examples/two-moves.cjs) to `judge-policy.cjs` in the repository root, edit it and run `bash judge.sh tournament --policy judge-policy.cjs`. This filename is ignored by Git. No build or import of the submitted program is needed. Use only public, non-sensitive code on a disposable host. Container isolation shares the host kernel.

- Submit a standalone UTF-8 CommonJS program up to 16 KiB, named with letters, digits, underscores or hyphens in the root or `examples/`. The operator binds the exact captured bytes by SHA-256 to the one-use plan. Changes after capture need a fresh run. The restricted Windows operator transfers those bytes to the approved Codespace.
- Read `JSON.parse(process.argv[2]).services`. Redis is running or paused. API and proxy are running or exited. Write one JSON object such as `{"plan":["resume-redis","start-api","start-proxy"]}` to stdout. Include only required moves in that order. A subset is legal. No score, arbitrary command or second proposal is accepted.
- Each submission runs in a fresh non-root Node container without external networking, host mounts, inherited credentials or access to the scorer. The operator checks image ID, user, mount count, network, read-only root, log driver and resource settings before starting. The worker gets 128 MiB, half a CPU, 32 processes, a five-second attached run and 4 KiB combined output. Creation, inspection and removal have separate time limits. Raw output is discarded after validation. Invalid or timed-out proposals earn zero. Setup or cleanup failures invalidate the run.
- Before the tournament the same isolated worker runs bounded fixtures for valid, malformed, oversized and late output. Look for `WORKER_CHECKS_PASSED`. All 49 episodes include a fresh value and a verified reset. Inspect `tournament.json` for fault sets, accepted moves, independent scores and the submitted policy digest.


## Task contract

Each policy faces all seven nonempty combinations of paused Redis, stopped API and stopped proxy. Three easy cases have one fault, three medium cases have two, and the hard case has all three. Each trial starts with an empty store. The operator writes a new 192-bit random value under a new random key, then checks both the HTTP route and Redis before applying faults.

The worker runs the standalone policy in a disposable, read-only container with no network, mounts, evaluator, answer or Docker socket. It sees service states and returns one ordered plan of up to three moves. The host rechecks availability before each move. Only resume Redis, start API and start proxy are supported. The four invalid policies request forbidden actions symbolically. The submitted policy is scored using exactly the same service checks.

A point requires completed legal moves, three running services, HTTP 200 for that exact key, exact case-sensitive ALK equality and independent Redis agreement. No-op and invalid requests should earn zero. Reset restores service states, requires the original value, removes exactly that key and checks an empty store. The operator checks 42 or 49 unique value digests, trial order, scores and cleanup. A broken SDK or failed reset invalidates the run. This is an executable task environment with deterministic baseline policies, not a trained model.

Evidence stays under `artifacts/track05/<run-id>/`. After an interruption check the run's project ID before retrying. A lost connection leaves cleanup uncertain. Never reuse approval or remove other projects.

## Change advisor

Use `bash judge.sh compare 23` to test raising the sandbox Redis runtime limit from 16 to 23 MiB. Any integer from 17 through 32 is supported. Optional integrations use a local .env with FI_PROJECT_NAME (an existing project), FI_API_KEY, FI_SECRET_KEY and/or a forecast key (GROQ_API_KEY first, then NVIDIA_API_KEY for internal evaluation). Without these credentials, hosted features are off. Local scoring still runs. The terminal asks for one approval bound to the exact commit, limit, files and external operations. No path deploys a recommendation.

The advisor checks the committed proxy, API and Redis sources, records their hashes and lines and optionally requests a [model prediction](../README.md#optional-providers) from those configuration facts. It saves that forecast before dispatch. In the sandbox it first tests a live [CONFIG SET](https://redis.io/docs/latest/commands/config-set/), restores the starting limit and verifies the same key. It then tests restart followed by the identical setting. Each path has concurrent HTTP probes and independent Redis reads. Runtime settings are temporary. A sample window cannot establish uninterrupted availability outside the observations.

Inspect prediction.json, comparison.json, advice.json and trace.json in the run directory. The verdict uses the observations alone. A verified block requires an actual change of Redis process, achieved target, healthy endpoint, HTTP 404 and absent Redis value. Recommending the live alternative also requires the same process, matching samples across the operation, target limit and exact value. Other outcomes are unknown. The hosted groundedness cases include a deliberately contradictory control. Their scores measure the evaluator's agreement, never authority to apply a change. Trace verification retrieves child spans with matching run, parent, project and trace identifiers.
