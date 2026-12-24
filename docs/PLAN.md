# Mission plan M2–M8

| Mission | Scope | Acceptance tests |
|---|---|---|
| M2 | Dependency engine + tracing | Pinned fixture baseline; graph nodes/edges have stable file:line refs; local trace IDs emitted. |
| M3 | Agent planning | Structured JSON output; every claim cites evidence; invalid schema rejected. |
| M4 | Hallucination guard + approval | Uncited/stale evidence rejected; mutation cannot occur without approval token. |
| M5 | Sandbox + evals | Baseline, changed, and alternative runs capture stdout, stderr, exit code, hashes; comparator labels confirmed/missed/false-positive. |
| M6 | Core audit | Regression fixture set, refusal cases, local eval scores, and resource-limit tests pass. |
| M7 | Premium UI | Real CLI/demo flow with reset, failure states, and evidence bundle; no 3D before core works. |
| M8 | Submission | Clean install, full tests, real user flow, trace/eval evidence, README/demo, and known-fault list. |

Primary fixture: `awesome-compose/nginx-nodejs-redis`. Demo request: “stop Redis”; predict failures from cited lines, run a fresh sandbox, compare actual output, then verify an approved safe alternative. If Docker is absent, the demo must show refusal with the real preflight error.
