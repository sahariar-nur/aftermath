# Mission 003 — Agent Planner, Tools, Memory

## Implementation

`src/mission3.ts` provides the additive Mission 003 core:

- `makePlan` separates user intent and planned read-only operations.
- `ReadOnlyTools` exposes graph, evidence, and impact lookups only; arguments are allowlisted and repository text is returned as `untrusted` data.
- `parseAndValidateResponse` rejects malformed JSON, unknown fields, missing citations, invented evidence IDs, and claims without `prediction`/`observation` status.
- `MemoryStore` persists JSONL records bound to repository and commit; stale records are separated and require fresh evidence through `revalidate`.
- `callProviders` uses injected fetch for Gemini/Groq, timeout classification, rate-limit classification, and fallback based only on actual responses.
- `AgentTrace` records run ID, sequence, kind, status, timestamps, and metadata without provider credentials.

## Verification

`npm test` passes 13/13, including deterministic Gemini/Groq success, Groq fallback, both provider timeouts, rate limits, malformed responses, citation/schema failures, prompt-injection text, stale memory, unauthorized tool arguments, and operational trace checks.

## Real controlled agent run

Docker, Podman, nerdctl, and host Redis were absent. WSL Ubuntu was available but had no Redis or Node runtime. Official Ubuntu Redis packages were downloaded and extracted under `D:\AFTERMATH\tools\redis-wsl` without system installation. Redis 8.0.5 returned `PONG` on isolated port 6389.

The agent lifecycle called graph, file-evidence, and impact tools, persisted a prediction, stopped only the isolated Redis process, retrieved observations through read-only tools, and validated the observation response against its HTTP evidence ID. Redis shutdown produced connection refusal and the proxy returned HTTP 503 while web1/web2/nginx processes remained running.

Evidence: `evidence/mission3-real-agent/{agent-plan.jsonl,agent-observation.json,final-agent-observation.json,agent-trace.jsonl,prediction-comparison.json,redis-ping-running.txt,redis-ping-after-stop.txt,after-stop-http-final.txt,service-state-after-stop.txt}`.

## Final proof gate — official fixture and correlated Future AGI receipt

The official Awesome Compose `nginx-nodejs-redis` fixture was executed in the authorized Codespace `literate-space-pancake-4qrxr74wxwq5hqrr9` from the locally verified provenance commit `2fee7d3e736cd8a6576bdbc8ac8b85508b5f5959`. Root run `79a07991-e67b-4545-85e0-242b090fe28d` created one trace context. Graph, file-evidence, and impact tools ran as child spans, followed by two genuine Groq calls using model `openai/gpt-oss-20b` (response IDs present). Future AGI's documented trace retrieval endpoint independently returned HTTP 200 and the complete eight-span tree under trace `8b3facd0609f47da9effe64ca384e3ee`.

The baseline was HTTP 200 with all services running and restart count 0. After the isolated Redis service was stopped, Redis exited 0, web1 and web2 were captured in restarting state, nginx remained running, and the post-stop curl timed out with exit 28. Logs recorded `getaddrinfo ENOTFOUND redis` and unhandled Redis client errors. The final response passed strict evidence-ID validation. Cleanup exited 0 with no listeners on the fixture ports, and the Codespace was verified `Shutdown`.

Final evidence: `evidence/mission3-final-proof/correlated-2026-12-25T09-36-07-080Z-4f551965/{run-meta.json,span-capture.json,futureagi-receipt.json,pre-fixture-state.txt,redis-stop.txt,post-fixture-state.txt,validated-response.json,cleanup.txt,agent-trace.jsonl}`.

**Mission 003 proof gate: PASS. Mission 004: not started.**
