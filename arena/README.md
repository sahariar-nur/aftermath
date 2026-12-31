# Track 05 · Restore the request path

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
