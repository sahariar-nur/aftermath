# Two zeros with different causes

Open [the offline record](track05/review.html) after cloning or inspect the [trace and scores](track05/trace-29.png). Both views use the same saved observations.

## Replay the evidence

From the repository root with Git, npm and Node 24+, run the following in a clean checkout. The install uses the arena lockfile and the replay uses the local Future AGI Agent Learning Kit (ALK). No cloud credentials or Docker are needed.

```bash
npm ci --prefix arena --ignore-scripts --no-audit --no-fund
node arena/proof.mjs
```

The [replay](../arena/proof.mjs) reads the committed records at HEAD. It checks the supplied policy hash, recomputes the tournament and checks that the recovery agent used the matching failed episode. The original runs evaluated random values inside Docker. The replay evaluates the retained SHA-256 digests, checks the missing response case and verifies the capacity record separately. It cannot authenticate the original host or a private cloud account. [Expected output](track05/proof.json)

## The policy stopped too soon

[Episode 49](track05/tournament-49.json) paused Redis and stopped the API and proxy. The [two-move policy](../examples/two-moves.cjs) restored Redis and the API. The original value still existed in Redis. The proxy remained down, so there was no HTTP read and ALK awarded **0**. A Redis-only check would have missed this failure.

The [adaptive run](track05/rescue.json) started from the same three faults with a fresh key. Groq proposed resuming Redis. The agent used the earlier failure to prioritize the proxy after that first check failed. The next probe still showed the API down. Starting it restored the route, and the final read matched through HTTP and Redis. Probe scores were **0 → 0 → 0 → 1**. The judge example and its score are unchanged. The adaptive controller has a third move, so this comparison cannot isolate the effect of memory alone.

### When the model has no valid move

In the [browser recovery run](track05/browser-recovery.json), Groq was enabled but its reply failed validation. No model action was used. Local planning recalled the missed proxy and started it first. Redis was still paused and the API was still down. The next two checks led to resuming Redis and starting the API. The original, HTTP and direct Redis digests matched. The [result screen](track05/browser-recovery.png) shows the four probe scores. The earlier adaptive run and this browser run used different keys and different move orders.

## The evaluator was misconfigured

The [original measured result](track05/metric.json) exposed an integration mistake with Future AGI ALK 0.4.1. The Python-style option produced an ordinary-looking zero even in strict mode. Run the replay above to repeat the check using the successful recovery digest for both inputs.

| TypeScript equals option | Output | SDK reason | Interpretation |
|---|---:|---|---|
| `expected_output` | 0 | `METRIC_CONFIG_INVALID` | Reject the trial |
| `expected` | 1 | `EQUAL` | Count the matching read |

The [scorer](../arena/reward.mjs) uses the TypeScript option and checks the reason, score, metric identity, errors and execution location. Its [regression test](../arena/reward.test.mjs) also rejects a bad configuration when a genuine mismatch would score zero. This integration fix predates the adaptive run.

## Separate hosted evidence

[29 MiB browser run](track05/browser-29.json) · Future AGI trace `cb19e5b080704ab3bffe38fc861dbc72`. The operator retrieved and verified eight child spans from approval through evaluation. The [redacted record](track05/trace-29.json) includes span IDs, start and end times, and the three scored claims with evaluation IDs. To regenerate the offline page, run `node scripts/track05-review.mjs` from the root. It uses Node built-ins and makes no network requests. The three groundedness scores were **1** for restart loss, **0** for the deliberately contradictory control and **1** for preservation in place. The control was a test assertion. Groq actually forecast UNSAFE. This hosted trace covers the comparison only. The policy failure and configuration error above came from local Future AGI ALK evaluations.
