# Mission 006 — replay of the Mission 005 HTTP miss

## Historical record

All relative evidence paths here use the private local directory
`evidence/mission5/gate/0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0/`.
The plan names commit `a99426cadb0d9420b1f19a110c272d40a2975cb1` and snapshot
`2fee7d3e736cd8a6576bdbc8ac8b85508b5f5959`. At that commit,
`scripts/mission5-run.mjs` lines 251–259 requested `web/server.js` lines 1–25.
Only the first 1,200 characters of the retrieved snippet went into the model prompt.
The entire archived snippet fits this limit. The prompt described a stopped Redis
and a diagnostic listener. It required either a status or `NO_HTTP_RESPONSE`,
without an abstention option, reasoning, or alternatives.

Groq `openai/gpt-oss-20b` returned `200` between 2026-12-25T15:07:49.284Z
and 15:07:50.278Z (`model-prediction.json` lines 4–10). The proposed phase began
at 15:09:39.100Z. The separate service prediction concerned Redis exit and
process restarts. Its `CONFIRMED` classification and confidence 0.7 do not
measure HTTP prediction accuracy. The HTTP result remains **MISSED**
(`comparison.json` lines 16–21).

## Why the forecast failed

- **Source and assumptions.** In the archived `tool-results.json` snippet,
  `res.send` at line 16 is inside the Redis GET callback at line 11. The
  fallback count only runs after that callback starts. The listener in
  `plan.json` logs errors without sending a reply. A surviving web process
  therefore cannot guarantee a completed request. The snippet omitted
  client retry behavior, proxy timing and the probe deadline.
- **Runtime evidence.** In `proposed-change/remote-output.json`, Redis exited
  at 15:09:58.777Z and both web clients subsequently logged ENOTFOUND.
  Nginx's logged GET 200 appears in a log snapshot taken before the final
  curl probe. The post-probe headers are empty. Curl recorded 000, exit 28,
  and zero bytes after 10,002 ms. This supports a request waiting on Redis,
  but the capture does not trace callback execution or isolate proxy delay.
- **Model and evaluation.** A completed 200 was unsupported by the available
  evidence. The model's internal reasoning is unknown. The comparator correctly
  treated 000 as an unavailable transport. The enclosing phase exited zero
  because it successfully captured the experiment. Baseline restart evidence
  has a separate reconciliation described in `docs/MISSION-005.md` lines 86–94.
  The replay uses the raw HTTP evidence independently of those restart flags.

## Offline experiments

From the project root run `npm run build` then `node scripts/mission6-replay.mjs`.
This local investigation requires the original private evidence. A fresh clone
alone cannot reproduce it. The runner verifies six pinned file hashes and both
captured streams in each phase. It applies candidate tokens to the same original
observations. Only the proposed phase's 200 was an actual model prediction.

| Phase | Before | After | Curl exit | 200 | NO_HTTP_RESPONSE | UNRESOLVED |
|---|---:|---:|---:|---|---|---|
| Baseline | 200 | 502 | 0 | MISSED | MISSED | UNRESOLVED |
| Proposed | 200 | unavailable | 28 | MISSED | CONFIRMED | UNRESOLVED |
| Safe alternative, Redis running | 200 | 200 | 0 | CONFIRMED | MISSED | UNRESOLVED |

Pre-fix replay `198dabef-6cdb-48be-9e5a-46e40eaf8a47` at
2026-12-28T16:00:35.780Z found that explicit no-response forecasts against
both completed responses were classified UNRESOLVED. Both are contradictions.
The corrected comparator marked 2/2 of these contradictions MISSED, up from
0/2. Three independent Node processes returned the table above on 2026-12-28.

| UTC | Replay ID |
|---|---|
| 16:02:02.754 | `e88c2716-e109-4038-9f23-1cd4a8ce95c3` |
| 16:02:03.233 | `b1bd96f1-5f97-4df5-90d9-1288096b39c7` |
| 16:02:03.727 | `fccfa1cc-3431-4a43-a68c-61180520658e` |

The current prompt permits abstention. No fresh hosted forecast or Compose
execution occurred in these experiments. The earlier hosted evaluation
`m6-hosted-20261225192319-dd822f5b` classified a different fixture and target.
Model accuracy improvement on the original Redis scenario remains unmeasured.
