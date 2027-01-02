# Historical HTTP forecast miss

The [recorded investigation](../web/investigation.json) preserves run `0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0` in trace project `aftermath-mission-002`. Groq predicted HTTP **200** for the proposed change. The probe timed out with exit code 28 and no HTTP response. The forecast remains **MISSED**.

The original forecast used a source snippet showing the application reply inside the Redis callback. An error listener could keep the process alive without ever completing the request. The capture cannot isolate the time spent in the proxy and the callback. A successful process-level prediction provides no evidence for a particular HTTP status.

| Phase | Before | After | Curl exit |
| --- | ---: | --- | ---: |
| Baseline | 200 | 502 | 0 |
| Proposed change | 200 | No HTTP response | 28 |
| Alternative with Redis running | 200 | 200 | 0 |

Only the proposed phase received this model forecast. Subsequent offline checks found that explicit no-response predictions against completed requests were incorrectly classed as unresolved. The corrected comparator classed both contradictions as misses. This tested the comparator on the same observations. Model accuracy on a new run remains unmeasured.

The [regression test](../test/mission8-data.test.js) verifies the published projection. The raw capture remains private. This fixture used Nginx and differs from the [Traefik outage replay](MISSION-006-DEMOS.md).
