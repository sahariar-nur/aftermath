# Track 05 · Restore the request path

Run `bash judge.sh tournament` from a clean Linux checkout following the [setup](../README.md#clean-setup). Review the displayed plan file and approve that exact trial in the terminal. The command builds, starts the isolated services, prints an EPISODE per trial and a SCORES object, checks the evidence and checks local Docker cleanup. The approval expires after 30 minutes. No hosted evaluator or cloud key is needed for the rewards.

For unit tests alone use `npm ci --prefix arena --ignore-scripts`, then `npm test --prefix arena`. Tests use the locked Agent Learning Kit TypeScript SDK. For fixture lineage and changes see [Mission 006](../docs/MISSION-006-FIXTURE.md) and [the bundled MIT notice](api/LICENSE). The retained API runs with a patched lock in a restricted Compose topology. Redis uses volatile test storage.

## Task contract

Easy, medium and hard sample one, two and three faults without replacement from paused Redis, stopped API and stopped proxy. One draw per level keeps faults identical for every policy. Each trial starts with an empty store. The operator writes a new 192-bit random value under a new random key, then checks both the HTTP route and Redis before applying faults.

The worker runs the standalone policy in a disposable, read-only container with no network, mounts, evaluator, answer or Docker socket. It sees service states and returns one ordered plan of up to three moves. The host rechecks availability before each move. Only resume Redis, start API and start proxy are supported. The four invalid policies request forbidden actions symbolically. No arbitrary code submission, file modification or destructive data access is involved.

A point requires completed legal moves, three running services, HTTP 200 for that exact key, exact case-sensitive ALK equality and independent Redis agreement. No-op and invalid requests should earn zero. Reset restores service states, requires the original value, removes exactly that key and checks an empty store. The operator checks 18 unique value digests, trial order, scores and cleanup. A broken SDK or failed reset invalidates the run. This is an executable task environment with deterministic baseline policies, not a trained model.

Evidence stays under `artifacts/track05/<run-id>/`. After an interruption check the run's project ID before retrying. A lost connection leaves cleanup uncertain. Never reuse approval or remove other projects.

## Change advisor

Use `bash judge.sh compare 23` to test raising the sandbox Redis runtime limit from 16 to 23 MiB. Any integer from 17 through 32 is supported. Optional integrations use a local .env with FI_PROJECT_NAME (an existing project), FI_API_KEY, FI_SECRET_KEY and/or a forecast key (GROQ_API_KEY first, then NVIDIA_API_KEY for internal evaluation). Without these credentials, hosted features are off. Local scoring still runs. The terminal asks for one approval bound to the exact commit, limit, files and external operations. No path deploys a recommendation.

The advisor checks the committed proxy, API and Redis sources, records their hashes and lines and optionally requests a [model prediction](../README.md#optional-providers) from those configuration facts. It saves that forecast before dispatch. In the sandbox it first tests a live [CONFIG SET](https://redis.io/docs/latest/commands/config-set/), restores the starting limit and verifies the same key. It then tests restart followed by the identical setting. Each path has concurrent HTTP probes and independent Redis reads. Runtime settings are temporary. A sample window cannot establish uninterrupted availability outside the observations.

Inspect prediction.json, comparison.json, advice.json and trace.json in the run directory. The verdict uses the observations alone. A verified block requires an actual change of Redis process, achieved target, healthy endpoint, HTTP 404 and absent Redis value. Recommending the live alternative also requires the same process, matching samples across the operation, target limit and exact value. Other outcomes are unknown. The hosted groundedness cases include a deliberately contradictory control. Their scores measure the evaluator's agreement, never authority to apply a change. Trace verification retrieves child spans with matching run, parent, project and trace identifiers.
