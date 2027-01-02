# AFTERMATH

**The service recovered. Did the customer?**

A restart passed its health check with **HTTP 200**. The customer's key returned **404**. AFTERMATH is a recovery environment for testing whether an agent can restore the customer's operation and prove it worked.

![Recorded restart with health 200, key 404 and a missing value in Redis](docs/track05/explorer.png)

**SoloForge · Future AGI Hacks · Problem 02 · Best RL Environment**

| Time to start | What to do |
| --- | --- |
| Open a recording | Clone this repository and open [docs/track05/index.html](docs/track05/index.html) in a browser. GitHub displays the HTML source. No server or credentials needed. [Mobile preview](docs/track05/explorer-mobile.png) |
| Compare six policies | Run the [offline simulation](#run-a-matched-comparison) with Node.js 24+ and npm. Inspect which action used up the final move. |
| Test your own agent | On a [disposable Linux host](#clean-setup), run `bash judge.sh interactive sample --matrix --policy examples/interactive.cjs`. Replace the [sample program](examples/interactive.cjs) with your policy. |
| Start the live operator | Run `bash judge.sh` on that Linux host. Open http://127.0.0.1:4185/ and choose **Test change** or **Try recovery**. Inspect and approve each plan once at the terminal. |

## What counts as recovery?

```text
Agent ◄── current observation ── Operator ── bounded repair ─┐
  └──────── one action ──────────► │                         ▼
                                  └── seed fault ──► Proxy → API → Redis
                                                       ▲             ▲
Independent evaluator ──── read and write over HTTP ─────┘             │
  ├────────────────────────── direct value check ─────────────────────┘
  └──► ALK score + verified reset
```

In each [interactive episode](arena/README.md#interactive-v2) the operator seeds synthetic data, introduces a fault and gives the agent a limited number of turns. The agent sees current symptoms and the last action result. The evaluator checks the expected value and a new write separately. A missing measurement can invalidate a run. The policy cannot set its reward.

**Three recorded Docker incidents** illustrate why those checks matter.

| Incident | Observation | Decision |
| --- | --- | --- |
| [Lost value](docs/track05/browser-29.json) | Redis reached 29 MiB. Health passed, but a direct read also found the key missing. | Block the restart. The temporary in-place alternative kept the value in 3/3 sampled reads. |
| [Silent write failure](docs/track05/capacity.json) | An existing key was readable while a new POST returned 500. | Restore capacity. The retry succeeded and both values were verified. |
| [Compound outage](docs/track05/browser-recovery.json) | Redis held the value after resuming. The API was still down. | Start the API and verify the route. ALK scored 0 → 0 → 0 → 1. An invalid model reply triggered local planning. |

## Run a matched comparison

From the repository root, run the real decision functions against **simulated services** with local Future AGI Agent Learning Kit (ALK) scoring.

```bash
npm ci --prefix arena --ignore-scripts
node arena/practice.mjs sample,held-out,judge:api+proxy+missing:3 --agents good,baseline,local,local-memory,local-prereq-v1,local-prereq-v1-memory --trials 2
```

| Policy | Five configurations × two trials | 18 additional configurations × one trial |
| --- | ---: | ---: |
| Rule-based reference | 10/10 | 18/18 |
| Service rules | 2/10 | 0/18 |
| Supervised local classifier | 8/10 | 11/18 |
| Classifier + frozen memory | 8/10 | 11/18 |
| Classifier + prerequisite filter v1 | 8/10 | 11/18 |
| Classifier + filter v1 + frozen memory | 10/10 | 18/18 |

**Why the order matters.** On `proxy-capacity-missing`, restoring a value before capacity was available wasted a move. The filter waits for a working write path before allowing restoration. Memory alone changed two action sequences and added zero wins. With the filter, memory added two wins on **one repeated task**. The combined policy matched the reference.

Read `totals`, `paired` and `timelines`. The public tasks are deterministic. These are exploratory results after inspecting failures on a single topology. They establish neither blind generalization nor live Docker performance. The local classifier uses supervised learning. AFTERMATH evaluates policies and does not train a reinforcement learning agent.

Run `node arena/study-prerequisites.mjs` for the original four-way ablation. [Reproduce the extended sweep](arena/README.md#reproduce-offline) for the two controls as well. To rebuild the explorer, save the six-policy command's JSON and pipe it to `node docs/track05/build-replay.cjs` from the repository root.

## Future AGI and reproducibility

- **ALK** scores value equality and checks diagnostic claims. Run `node arena/metric-check.mjs` after the Arena install. The incorrect option produced `METRIC_CONFIG_INVALID` on identical values. Using `expected` restored the score to 1.
- **TraceAI** can reconstruct local spans with `--trace` after the root install. The separate [recorded hosted trace](docs/track05/trace-29.png) shows eight stages and groundedness scores of 1, 0 and 1 for the block recommendation, false control and alternative. [Inspect the record](docs/track05/trace-29.json) · [Evaluation guide](docs/PROOF.md)
- **External policies** can follow the [v2 contract](arena/README.md#interactive-v2). The earlier [49-episode tournament](docs/track05/tournament-49.json) used a single plan. The reference achieved 7/7, a two-move example 6/7 and five controls 0/35 combined. Those scores belong to the older contract.

[Architecture](docs/ARCHITECTURE.md) · [Agent contract](arena/README.md) · [Prior work and evidence scope](docs/TRACK-05.md)

## Clean setup

Use a fresh Git checkout with HEAD and its complete tree. A source ZIP lacks the Git objects needed to verify the plan. Clone the [public repository](https://github.com/sahariar-nur/aftermath). After checkout, the Linux workflow needs no GitHub login, remote, SSH key or paid account.

Use an interactive **Linux** terminal with Git, Bash, GNU coreutils, Node.js 24 or newer, npm and a local Docker Engine with **system-wide** Compose and Buildx plugins. Use the default context and local `/var/run/docker.sock` with Docker access. Use a disposable development machine you control. Docker access is privileged. Leave `DOCKER_HOST` unset. Allow access to npm and container registries. The optional [devcontainer](.devcontainer/devcontainer.json) is a development recipe. The direct Linux host is the judge path.

From the repository root, leave `.env` absent and start the live comparison. The sandbox installs the scoring SDK after approval.

```bash
bash judge.sh
```

1. Wait for installation from the lockfiles, build and the address **http://127.0.0.1:4185/**. Use that exact loopback address on the same machine. Models and hosted Future AGI should both show **off**. Local Agent Learning Kit (ALK) scoring stays on.
2. Select **Try recovery**, choose the faults and select **Run recovery**. For the comparison instead, pick 17–32 MiB and select **Test change**. Review the displayed commit, target and plan in the terminal. Enter the exact one-use approval there within 30 minutes to run the disposable project. Decline by entering anything else. The browser cannot approve.
3. Wait for cleanup, then open **See evidence**. For recovery, inspect the recalled episode, each move, HTTP and Redis digests and ALK scores. For the comparison, inspect the limit, process change and HTTP samples. **Reset** clears the display. The next run gets a fresh random key, value, ID and approval. Stop the idle server with Ctrl+C.

The live results come from the current run. Recovery also reads the pinned tournament for prior failures. A restart that reaches the target but loses the key should be blocked. A recommendation needs matching samples across the in-place change. Incomplete observations mean unknown or a failed check. Neither path changes production. No claim extends beyond the sampled interval or the temporary Redis configuration.

### Terminal alternatives

Each command below also works from a fresh checkout. Review and approve its own plan.

```bash
bash judge.sh compare 26
bash judge.sh tournament
bash judge.sh tournament --policy examples/two-moves.cjs
```

The first runs the comparison in the terminal. The second runs six bundled policies through all seven nonempty fault combinations (42 episodes). The third adds a [judge-supplied policy](arena/README.md#supply-a-judge-policy) for 49 episodes. The example can take only two actions. It should recover six cases and leave one service down in the hardest case. The bundled repair policy should earn seven points and the five controls zero. Look for SCORES, RESIDUAL 0, COMPLETE and TOURNAMENT VERIFIED. A broken environment invalidates a run.

To drive the browser workflow from another terminal on a headless host, use these requests in order. Read the first state, start one run, approve in the original terminal, then repeat the state request until complete or failed before resetting.

```bash
url=http://127.0.0.1:4185
curl -fsS "$url/state"
curl -fsS -H "Origin: $url" -H 'Content-Type: application/json' -d '{"mib":26}' "$url/run"
curl -fsS "$url/state"
curl -fsS -H "Origin: $url" -H 'Content-Type: application/json' -d '{}' "$url/reset"
```

[Verified 49-episode tournament](docs/track05/tournament-49.json) · [Judge policy contract](arena/README.md#supply-a-judge-policy) · [Two-move example](examples/two-moves.cjs)

Install the local replay dependencies with `npm ci --prefix arena --ignore-scripts`. Run `node arena/metric-check.mjs` to reproduce the Agent Learning Kit configuration error and correction. The same input scores 0 with `METRIC_CONFIG_INVALID` and 1 with `EQUAL` after correcting the option.

### Optional providers

Only put your own settings in the checkout's ignored `.env` before starting. Restart after changing settings.

- Recovery can use `GROQ_API_KEY` for one suggestion and uses local ALK without hosted tracing. For comparisons, `GROQ_API_KEY` enables Groq (`openai/gpt-oss-20b`). `NVIDIA_API_KEY` enables NVIDIA (`nvidia/nemotron-3.5-lightning-30b-a3b` at `https://integrate.api.nvidia.com/v1`). The advisor tries configured services in that order. It sends only the synthetic scenario and configuration facts. The interface, saved prediction and optional trace identify the answering service and model.
- Both must return one complete answer with a matching model ID and exactly `SAFE`, `UNSAFE` or `UNKNOWN` after trimming. An explicit `UNKNOWN` is a valid abstention. A 404 or invalid reply moves on immediately. A timeout (20 seconds per call), 408 or 429 allows one retry per provider. A requested wait over two seconds skips the retry. With no valid reply the forecast is `UNKNOWN`. A configured outage leaves the run incomplete. With neither key, forecasting is off and the keyless comparison can still complete.
- Use NVIDIA trial access only for internal testing and evaluation. Keep trial output out of shared demos and public artifacts. Do not send personal or confidential data. Leave the key unset for judging unless separate rights cover that use. See [NVIDIA trial terms, sections 1.4, 2.6 and 4.2](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf).
- `FI_PROJECT_NAME` must name an existing project. Together with `FI_API_KEY` and `FI_SECRET_KEY`, it enables hosted trace receipts and groundedness evaluations of synthetic claims. Without the full group, hosting is off on Linux. The restricted Windows comparison requires both a model and a hosted project. Provider calls may incur charges.
- The [local ALK evaluator](arena/reward.test.mjs) checks genuine responses in either mode. Credentials stay out of the worker and service containers.

After installation and build, run `node scripts/provider-check.mjs` to check each configured model independently and verify Future AGI project access. Gemini is a standalone diagnostic only. Run `node scripts/futureagi-trace.mjs` to create and retrieve a single synthetic forecast span. Neither command runs Docker. Both load only this checkout’s ignored `.env`. A project lookup alone cannot establish trace ingestion or evaluation access.

### Verify and recover

The public Linux comparison was reproduced at `723e5cb` from a clean checkout with Node 24.22.2 and Docker 29.9.2. pnpm warned that the evaluation package lacks the optional `fi` CLI file. This workflow uses the SDK directly. A failed installation or build still stops the run.

After the operator build, install test dependencies and run all three suites from the checkout.

```bash
npm ci --prefix arena --ignore-scripts --no-audit --no-fund
npm test
npm test --prefix arena
node --test scripts/track05-*.test.mjs
```

If startup fails, check Node, the Docker socket, system-wide plugins, free disk, registry access and the working tree. Keep port 4185 free. A failed or interrupted run is inconclusive. Inspect `artifacts/track05/<run-id>/plan.json` and `result.json` if present. Check the exact Compose project `af-<run-id>`, its temporary API image and staging directory before retrying. Never prune other projects. Use a new plan after resolving any leftovers. No automatic retry of a mutation occurs.

## Credits and reuse

SoloForge built the environment, agent comparison and explorer with AI coding assistance for implementation, tests, documentation and visual review. Model calls at runtime are optional. [Prior work and third-party attribution](docs/TRACK-05.md#prior-work-and-attribution) covers the [MIT API fixture](arena/api/LICENSE), its [source notice](scripts/mission6-fixture/LICENSE) and [Space Grotesk](web/SPACE-GROTESK-LICENSE.txt). No repository-wide license is declared for original code.
