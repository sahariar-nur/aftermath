# AFTERMATH

**See it break before it breaks.** A service can report healthy while its users wait for a request that never returns. AFTERMATH investigates proposed changes by tracing dependencies, testing a forecast in an isolated sandbox and comparing the result with a safer alternative.

## SoloForge · Future AGI Hacks · Problem 02 · Track 05

**Should the on-call engineer restart Redis to raise its memory limit?** In our disposable Compose stack, both methods reached 27 MiB. After restart the health endpoint returned 200 and the synthetic key returned 404. Changing the limit in place kept the value in all three sampled reads. Groq predicted **UNSAFE** in both completed comparisons. The older Mission 005 forecast remains **MISSED**.

[108-second demo](docs/track05/demo.mp4) · [Trace and evaluations](docs/track05/08-trace-evals.png) · [Evidence](docs/track05/runs.json) · [Submission draft and limits](docs/TRACK-05.md) · [Environment contract](arena/README.md)

![A blocked restart and an alternative with verified reads](docs/track05/04-decision.png)

```mermaid
flowchart LR
  J[Judge selects 17 to 32 MiB] --> H[One-use terminal approval]
  H --> A[Read route and service configuration]
  A --> F[Optional Groq forecast]
  F --> C[Disposable Compose comparison]
  C --> V[Check HTTP, Redis and ALK equality]
  V --> R[Block, recommend or report unknown]
  R --> T[Optional Future AGI trace and groundedness scores]
  P[Isolated recovery policy] --> M[Allowlisted repairs]
  M --> V
```

## Clean setup

Use a fresh Git checkout with HEAD and its complete tree. A source ZIP lacks the Git objects needed to verify the plan. While this repository is private, an authorized copy is required. Once copied, the Linux workflow needs no GitHub login, remote, SSH key or paid account.

Use an interactive **Linux** terminal with Git, Bash, GNU coreutils, Node.js 24 or newer, npm and a local Docker Engine with **system-wide** Compose and Buildx plugins. Use the default context and local `/var/run/docker.sock` with Docker access. Use a disposable development machine you control. Docker access is privileged. Leave `DOCKER_HOST` unset. Allow access to npm and container registries. The optional [devcontainer](.devcontainer/devcontainer.json) is a development recipe. The direct Linux host is the judge path.

From the repository root, leave `.env` absent and run one command:

```bash
bash judge.sh
```

1. Wait for installation from the lockfiles, build and the address **http://127.0.0.1:4185/**. Use that exact loopback address on the same machine. Groq and hosted Future AGI should both show **off**. Local Agent Learning Kit (ALK) scoring stays on.
2. Pick 17–32 MiB and select **Test change**. Review the displayed commit, target and plan in the terminal. Enter the exact one-use approval there within 30 minutes to run the disposable project. Decline by entering anything else. The browser cannot approve.
3. Wait for cleanup, then open **See evidence**. Compare the requested limit, process change, HTTP samples and direct Redis reads. **Reset** clears the display. The next run gets a fresh random key, value, ID and approval. Stop the idle server with Ctrl+C.

The live server reads only the current run. A restart that reaches the target but loses the key should be blocked. A recommendation needs matching samples across the in-place change. Incomplete observations mean unknown or a failed check. Neither path changes production. No claim extends beyond the sampled interval or the temporary Redis configuration.

### Terminal alternatives

Each command below also works from a fresh checkout. Review and approve its own plan.

```bash
bash judge.sh compare 26
bash judge.sh tournament
```

The first runs the same comparison without a browser. The second runs six policies across easy, medium and hard recovery tasks. Look for 18 EPISODE rows, SCORES, RESIDUAL 0, COMPLETE and TOURNAMENT VERIFIED. The [task contract](arena/README.md) explains the isolated policies, random challenges, external scorer and reset. The repair policy should score three points and the five controls zero. A broken environment invalidates a run.

To drive the browser workflow from another terminal on a headless host, use these requests in order. Read the first state, start one run, approve in the original terminal, then repeat the state request until complete or failed before resetting.

```bash
url=http://127.0.0.1:4185
curl -fsS "$url/state"
curl -fsS -H "Origin: $url" -H 'Content-Type: application/json' -d '{"mib":26}' "$url/run"
curl -fsS "$url/state"
curl -fsS -H "Origin: $url" -H 'Content-Type: application/json' -d '{}' "$url/reset"
```

### Optional providers

Only put your own settings in the checkout's ignored `.env` before starting. Restart after changing settings.

- `GROQ_API_KEY` enables a forecast from configuration facts. Without it, prediction is UNKNOWN and Groq is OFF.
- `FI_PROJECT_NAME`, `FI_API_KEY` and `FI_SECRET_KEY` together enable TraceAI and hosted Future AGI evaluations of run metadata and synthetic claims. Without the full group, hosted output is OFF with no scores or trace. Provider calls may be billable. An unavailable service cannot produce a verified receipt.
- The [local ALK evaluator](arena/reward.test.mjs) checks genuine responses in either mode. Credentials stay out of the worker and service containers.

### Verify and recover

After setup run all three suites from the checkout:

```bash
npm test
npm test --prefix arena
node --test scripts/track05-*.test.mjs
```

If startup fails, check Node, the Docker socket, system-wide plugins, free disk, registry access and the working tree. Keep port 4185 free. A failed or interrupted run is inconclusive. Inspect `artifacts/track05/<run-id>/plan.json` and `result.json` if present. Check the exact Compose project `af-<run-id>`, its temporary API image and staging directory before retrying. Never prune other projects. Use a new plan after resolving any leftovers. No automatic retry of a mutation occurs.

## Run the presentation

`npm run present` after setup starts the older offline **replay** at the printed URL. The video, screenshots and checked-in records are historical evidence. For fresh measurements use `bash judge.sh`.

[Submission notes and prior work](docs/TRACK-05.md) · [History and release limits](docs/RELEASE-REVIEW.md)
