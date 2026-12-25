# Architecture

```text
CLI/API request
  -> immutable repo snapshot + hash
  -> deterministic compose/config/source evidence extractor
  -> dependency graph
  -> optional structured LLM planner constrained to cited evidence
  -> human approval token
  -> sandbox copy + allowlisted compose/test commands
  -> observed logs/exit codes/hashes
  -> prediction comparator
  -> safe alternative verifier OR refusal
  -> deterministic Mission 004 evidence verifier + structured refusal
  -> one-time human approval gate at the mutation boundary
  -> tamper-evident HMAC decision certificate + verification command
  -> local JSONL evidence/evals + optional Future AGI trace
```

Evidence record:

```json
{"snapshot_id":"...","path":"compose.yaml","line_start":12,"line_end":18,"kind":"compose_service","relation":"app->redis","snippet_hash":"sha256:...","source_hash":"sha256:...","confidence":"observed","impact":"unknown","extractor_version":"0.3"}
```

Safety boundaries: the allowlist is the project root supplied to the CLI, so the same policy works on Linux in GitHub Codespaces and on local development machines; immutable content-hashed snapshot; `.env`, credentials, key, and certificate files are excluded before scanning; snippets are redacted; network off by default; explicit command allowlist; CPU/RAM/time/disk limits; approval required before mutation; destroy sandbox after run; reject stale hashes, out-of-root paths, unsupported structured values, and uncited claims; repository content remains untrusted data. Static evidence is labeled `unknown` until a sandbox run proves `crashes` or `degraded`. Docker absence forces refusal.

Minimal modules: controller, evidence engine, optional model adapter, approval gate, sandbox runner, comparator, trace/eval sink, report renderer.
