# Mission 001 — AFTERMATH research and feasibility

**Status:** COMPLETE (research/specification only; no product code)
**Workspace:** D:\AFTERMATH
**Date checked:** 2026-12-24

## 1. Computer and tool check

Observed PowerShell output:

```text
C:: size=107,586,203,648 free=24,090,288,128
D:: size=147,845,017,600 free=89,378,373,632
WSL version: 3.0.5.0
Kernel version: 6.1.18.5-1
Ubuntu Stopped 1
v26.13.1
git version 2.56.1.windows.2
docker : NOT FOUND
Python was not found; run without arguments to install it from the Microsoft Store.
``` 

| Check | Result | Impact |
|---|---|---|
| RAM / CPU | 8,458,973,184 bytes (~7.9 GiB), 4 logical processors | One sandbox at a time; keep fixtures small. |
| C: disk | 107,586,203,648 total; 24,090,288,128 free (~22.4 GiB) | Do not place caches/images here. |
| D: disk | 147,845,017,600 total; 89,378,373,632 free (~83.3 GiB) | Enough for a small repo and modest images. |
| Docker | Not installed; `docker info` could not run | Container sandbox is currently BLOCKED. |
| WSL | 3.0.5.0; Ubuntu stopped | Linux tooling exists but is not running. |
| Node | v26.13.1 | Suitable for a Node controller, subject to package compatibility. |
| Python | No usable interpreter | Use Node or install Python under D:. |
| Git | 2.56.1.windows.2 | Checkout/evidence capture available. |

No files were created outside D:\AFTERMATH.

## 2. Candidate multi-service repositories

Actual builds were not run because Docker is unavailable; resource statements are recommendations.

1. **Recommended: Docker [awesome-compose](https://github.com/docker/awesome-compose)** — CC0-1.0. Use one small sample, preferably 
ginx-nodejs-redis`. It provides reverse proxy, application, and stateful service with an understandable graph. The README describes samples as local-development examples, not production deployments.
2. **[docker-multi-container-demo](https://github.com/ArtemRivnyi/docker-multi-container-demo)** — MIT. Traefik, three Node API replicas, Redis AOF, health checks, named volume, and non-root containers. Reduce replicas to one in the sandbox.
3. **[Spring Petclinic Microservices](https://github.com/petclinic-project/spring-petclinic-microservices)** — [Apache-2.0 license](https://raw.githubusercontent.com/petclinic-project/spring-petclinic-microservices/main/LICENSE). Rich graph, but likely too heavy for 8 GB RAM; keep as a later stress fixture.

**Recommendation:** start with one `awesome-compose` sample, then add the MIT demo after the core loop works.

## 3. Similar tools and novelty

- [Dependabot](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependabot-security-updates) opens dependency update PRs and reports a compatibility score from CI outcomes across public repositories; that is not a repo-specific sandbox experiment.
- [Renovate](https://docs.renovatebot.com/) scans package files and creates grouped update PRs.
- [Changesets](https://github.com/changesets/changesets/blob/main/site/guide/getting-started.md) manages monorepo versions/changelogs.
- [Sandstorm dependency-analysis](https://github.com/sandstorm/dependency-analysis) provides static dependency views and cycle checks.
- [change_impact_analyzer](https://github.com/Eng-Elias/change_impact_analyzer) builds Python AST graphs and scores test impact.

The proposed difference is a closed evidence loop: natural-language change -> exact file:line evidence -> falsifiable prediction -> isolated sandbox run -> prediction/reality comparison -> safe alternative or refusal. This is a product hypothesis, not a claim that no tool overlaps.

## 4. LLM API feasibility

A Codex session does not imply API credit. Use a provider adapter and keep keys only in `.env`.

**Gemini (conditional first adapter):** [getting started](https://ai.google.dev/gemini-api/docs/get-started) requires an API key; [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) are project/model dependent (RPM, TPM, RPD); [Additional Terms](https://ai.google.dev/gemini-api/terms) say unpaid-tier prompts/responses may be used to improve Google products and reviewed by humans. Use only sanitized demo code. Exact quota and live access are **unverified** here.

**Fallbacks:** [Groq limits](https://console.groq.com/docs/rate-limits) are account/model dependent. [OpenRouter free models](https://openrouter.ai/collections/free-models/) documents 20 requests/minute and 50/day for `:free` variants, subject to provider-specific restrictions. No key or live call was available; access is **unverified**.

The agent must have a deterministic no-LLM mode so core evidence, sandbox, and comparison still work without an API.

## 5. Future AGI tracing and evals

- [First trace](https://docs.futureagi.com/docs/get-started/send-your-first-trace) uses a project plus `FI_API_KEY` and `FI_SECRET_KEY`; instrumentation records model calls, prompts/responses, tokens, latency, and cost.
- [Observe eval setup](https://docs.futureagi.com/docs/observe/guides/setup-evals) attaches evaluators to spans, traces, or sessions, with historical/continuous runs, sampling, span limits, and test-before-scheduling.
- [Good traces](https://docs.futureagi.com/docs/observe/concepts/good-traces) recommends one root trace per unit of work, stable span names, child spans for tool steps, and model/token metadata.
- [Agent Learning Kit evals](https://docs.futureagi.com/docs/agent-learning-kit/evals) includes local deterministic evaluators that require no Future AGI key.

Implementation should trace parse intent, evidence, prediction, sandbox apply, tests, comparison, and decision. Local JSONL traces/evals remain the fallback. Hosted access/pricing is **unverified**.

## 6. Minimal architecture

1. Controller/orchestrator with allowlisted root and refusal policy.
2. Deterministic evidence analyzer returning file:line references.
3. Optional structured LLM prediction constrained to cited evidence.
4. Sandbox runner on a pinned copy, with command/resource/time limits.
5. Comparator that classifies confirmed, missed, and false-positive predictions; verifies alternatives or refuses.
6. Trace/eval sink for Future AGI plus local JSON evidence.

No production endpoints, host secrets, or writes outside the sandbox.

## 7. Demo and ground truth

Use `awesome-compose` 
ginx-nodejs-redis`, pinned to a commit and image digests. Request: “Remove Redis.” Show cited compose, environment, client/import, and health/test lines. Predict startup/cache failure, remove Redis in a fresh sandbox, run `docker compose up` and health/tests, and show actual logs/exit codes. Compare each prediction with reality. Then verify a safe in-memory/feature-flagged alternative in a new sandbox. If Docker is unavailable, refuse and show the preflight failure; do not claim sandbox results.

## 8. Test plan

- Unit: compose/YAML parsing, import/config extraction, line preservation, schema validation, refusal rules, comparator.
- Integration: tiny checked-in fixture with fake provider and expected evidence.
- Sandbox acceptance: baseline, changed, and safe-alternative runs with hashes, commands, exit codes, and logs.
- Hallucination guard: reject predictions without source file:line citations; verify cited lines against the snapshot.
- Trace/eval: local deterministic checks always; hosted Future AGI only when credentials exist.
- Resource test: enforce CPU, memory, timeout, disk, and network limits.

## 9. Eight-mission outline

1. Research/feasibility (this report).
2. Pin fixture, configure Docker on D:, and capture baseline.
3. Build deterministic evidence engine.
4. Build isolated sandbox runner and refusal behavior.
5. Add prediction, comparison, safe alternative/refusal.
6. Add Future AGI tracing/evals and local regression dataset.
7. Harden demo UX, limits, and reset flow.
8. Clean-install, full tests, real user flow, outputs, and known-fault review.

## 10. Risks, fallbacks, and known faults

- **Docker unavailable:** sandbox claims are BLOCKED until an engine is installed with data on D:.
- **Python unavailable:** use Node or install a pinned runtime under D:.
- **API quota/terms change:** sanitize code, verify quota immediately before demo, or use Groq/OpenRouter/deterministic mode.
- **Resource pressure:** one fixture and one sandbox at a time; defer Petclinic.
- **Future AGI credentials unavailable:** use local traces/evals and label hosted integration unverified.

Candidate repositories were researched but not built. No LLM API or Future AGI live call was performed. No product code was written, as required by Mission 001.

