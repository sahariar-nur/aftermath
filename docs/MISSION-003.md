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
