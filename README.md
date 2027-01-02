# AFTERMATH

**The service recovered. Did the customer?**

A Redis restart passed its health check with **HTTP 200**. The customer's key returned **404**. In a second incident, reads still worked while a new write returned **500**.

AFTERMATH lets you put a recovery policy on call in a disposable Proxy → API → Redis stack. Each turn, the policy sees the symptoms, picks a repair and observes the consequences. A separate evaluator checks what the customer can actually read and write.

| Start here | What you can verify |
| --- | --- |
| [Open the evidence explorer](docs/track05/index.html) | Open `docs/track05/index.html` in your browser from the checkout. GitHub shows the source. Review recorded outcomes without a key or Docker. |
| [Compare four policies](arena/README.md#reproduce-offline) | Run the local classifier with and without frozen memory against two rule-based policies on simulated services. |
| [Bring your own policy](examples/interactive.cjs) | Give an agent the same observations and repair budget as the reference policy in a fresh Docker environment. |

**[29 MiB test](docs/track05/browser-29.json)** · Restart reached the target and returned healthy, but the test key was gone. Changing the limit in place kept the value in **3/3 sampled reads**. The recommendation covers that temporary setting only.

**Try it without keys** in a clean Linux checkout with Node 24+, npm and Docker Compose. [Full prerequisites](#clean-setup)

```bash
bash judge.sh
```

Open **http://127.0.0.1:4185/**. Choose **Try recovery** to interrupt any combination of Redis, API and proxy, or **Test change** to compare a 17–32 MiB limit. Approve one exact plan in the terminal. **See evidence** shows each check. Nothing is deployed.

**Evaluate a policy turn by turn.** [Interactive v2](arena/README.md#interactive-v2) gives bundled and external policies the same observations, actions and budget. Start with `node arena/inspect.mjs list` or run `bash judge.sh interactive api-capacity --policy examples/interactive.cjs` on Linux.

**Compare agents.** Run `bash judge.sh lab api-capacity` for a keyless comparison of two deterministic rules and a small supervised policy with and without frozen memory. [Inspect decisions, claims and outcomes](arena/README.md#agent-comparison-lab).

**No Docker handy?** [See the trace, three scores and fix](docs/track05/trace-29.png) or open [review.html](docs/track05/review.html) in a browser after cloning. This offline record requires no install. [Replay the checks with ALK](docs/PROOF.md) · [Earlier 108-second demo](docs/track05/demo.mp4)

## SoloForge · Future AGI Hacks · Problem 02 · Track 05

| Try another case | What to look for |
|---|---|
| `bash judge.sh rescue redis,api,proxy` | [A missed proxy](docs/track05/rescue.json) changed the next repair. The [browser run](docs/track05/browser-recovery.json) rejected an invalid model reply and recovered using local planning. ALK scored **0 → 0 → 0 → 1**. |
| `bash judge.sh capacity` | [The original MIT API](docs/track05/capacity.json) returned health 200 while a write failed with 500. Restoring capacity made the retry succeed. |
| `bash judge.sh tournament --policy examples/two-moves.cjs` | [Supply a policy](arena/README.md#supply-a-judge-policy). The capable policy scored 7/7, the example 6/7 and the five controls 0/35. |

Both browser and terminal support the comparison and recovery tasks. The recovery agent handles any nonempty subset of `redis,api,proxy`. It investigates the committed route, recalls a matching verified failure, proposes one repair and checks the outcome before selecting another. Groq can suggest the first move. Without a key, local rules use the evidence. Only the sandbox can verify recovery. Only the legacy tournament gives a judge policy a single planning turn. For feedback after each repair, use interactive or lab.

[Trace and evaluation guide](docs/PROOF.md) · [Full 29 MiB trace record](docs/track05/trace-29.json) · [Prior work and limits](docs/TRACK-05.md) · [Environment contract](arena/README.md)

![A blocked restart and an alternative with verified reads](docs/track05/04-decision.png)

## Run a matched comparison

With Node 24+ and npm, try five configurations, four policies and two trials per pairing. This **simulation** uses a service test double, the real local classifier and Future AGI Agent Learning Kit (ALK). It measures decisions. It cannot establish container behavior or production reliability.

```bash
npm ci --prefix arena --ignore-scripts
node arena/practice.mjs sample,held-out,judge:api+proxy+missing:3 --trials 2
```

Read `totals`, then compare `timelines` for the same task and trial. When a value is missing and writes fail, why might restoring the value first spend a move without recovering any data? Use the paired summary to distinguish a changed action sequence from a changed outcome. The holdout is public, and repeated deterministic trials cover the same five configurations.

For a fresh Docker comparison, use the setup below and run `bash judge.sh lab api-capacity`. The evaluator checks the original value over HTTP and directly in Redis, verifies a new write, and checks reset. A broken environment yields **UNKNOWN**. ALK checks value equality and diagnostic claims. A local TraceAI replay reconstructs spans from a recorded timeline. Hosted results have [separate provenance](docs/PROOF.md).

### Can the agent write before it tries to restore a value?

Run `node arena/study-prerequisites.mjs` after the Arena install. This separate offline experiment keeps the original classifier fixed. A candidate policy waits for running services, confirmed missing data and a working write path before offering the classifier a restore action. It sees the same public observations as the original.

On the 18 minimum-budget compositions outside the 12 named tasks and the extra task above, the original classifier, memory alone and the prerequisite alone each recovered **11/18**. The combined policy recovered **18/18**. Each policy ran once per composition on simulated services. This exploratory sweep followed a known failure. It does not establish performance on blind tasks or in Docker. The default live policies are unchanged.

To refresh the browser snapshot, pipe the five-task practice JSON into `node build-replay.cjs` from `docs/track05/`. Keep the accompanying recorded Docker files in that directory.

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

## Run the presentation

`npm run present` after setup starts the older offline **replay** at the printed URL. The video, screenshots and checked-in records are historical evidence. For fresh measurements use `bash judge.sh`.

[Submission notes and prior work](docs/TRACK-05.md) · [History and release limits](docs/RELEASE-REVIEW.md)
