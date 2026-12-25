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

`npm test` passes 13/13, including deterministic provider mocks, citation/schema failures, stale memory, unauthorized tool arguments, and operational trace checks.

The required real Mission 003 Redis agent run is **BLOCKED**: local Docker is unavailable and the only authorized Codespace is shut down; restarting it was explicitly restricted. The saved Mission 002 evidence remains a real controlled Redis run, but it is not claimed as a Mission 003 agent execution.
