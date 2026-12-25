# Fix log

## Mission 002

### M002-001 — `stop redis` returned no affected services for source-only references

- **Found by:** real `awesome-compose/nginx-nodejs-redis` flow.
- **Symptom:** the first implementation only followed explicit `depends_on` service-to-service edges, so Redis references in `web/server.js` and package files were omitted.
- **Fix:** record Compose build contexts as `service -> file` `contains` edges and traverse source-file references back to the owning service.
- **Verification:** `node dist/cli.js stop redis fixtures/awesome-compose/nginx-nodejs-redis` now reports `web1` and `web2` with file paths and line ranges.

### M002-002 — reviewer found stale identities, path escape, and false-positive risks

- **Fix:** snapshot IDs now hash path plus content hash; trace output must remain under the supplied repository root; service names are regex-escaped; secret-like files are excluded; comments/docs are skipped; source-only references are `unknown` impact; dependency traversal has a cycle guard; error traces are finalized.
- **Verification:** five adversarial tests pass, and `scripts/verify-graph.mjs` checked every edge against cited file contents in both pinned fixtures.

### M002-003 — tracked env template contained credential-shaped values

- **Action:** replaced all `.env.example` values with empty placeholders and rebuilt the local Git history from a sanitized orphan commit.
- **Verification:** `SECRET_PATTERN_MATCHES=0`, five empty env assignments, and `participant-guide.pdf` remains untracked. No credential values are reproduced in this log.

### M002-004 — official Future AGI SDK install initially failed

- **Root cause:** npm 11 hit `@npmcli/arborist` `isDescendantOf` while resolving a pnpm-linked tree and used its default C: cache.
- **Safe solution:** set the project-local npm cache to `D:\AFTERMATH\npm-cache` and install the official `@traceai/fi-core@1.4.2`, `@traceai/openai`, and `openai` packages with pnpm and scripts disabled.
- **Verification:** packages are present locally; `scripts/futureagi-trace.mjs` reaches the credential gate and exits `2` with `BLOCKED_MISSING_KEY` without making a network call.

### M002-005 — env template regression detected after package-manager operation

- **Root cause:** the working tree template was not revalidated after dependency changes.
- **Fix:** rewrote every assignment to empty, verified zero nonempty values, and rebuilt reachable local history again.
- **Verification:** `NONEMPTY_ENV_VALUES=0`, `SECRET_PATTERN_MATCHES=0`.

### M002-006 — reviewer identified symlink escape risk in verification

- **Fix:** resolve the repository root and every cited evidence file through `realpath`; the scanner already skips symbolic-link entries during walking.
- **Verification:** full tests and both fixture edge-hash verifications pass after the change.

### M002-007 — traced actual environment loading

- **Finding:** no dotenv package, no automatic dotenv loading, no `--env-file`, and no explicit alternate `.env` path. `provider-check.mjs` manually attempts only `.env` in `process.cwd()`; `futureagi-trace.mjs` uses inherited `process.env` only.
- **Observed cwd:** `D:\AFTERMATH`.
- **Observed status:** all five relevant provider variables absent from the parent process; no `D:\AFTERMATH\.env` exists.
- **Security action:** `.env.example` was re-sanitized to empty assignments after a credential-shaped regression was detected. Values were not logged or reproduced.

### M002-008 — created and unified project-local environment loading

- **Fix:** created the ignored `D:\AFTERMATH\.env` with empty assignments and added `scripts/project-env.mjs` as the single loader used by both provider scripts.
- **Verification:** Node `v26.13.1`; cwd and env path are both reported as `D:\AFTERMATH`; all five variables are absent because values are empty; `.env` is ignored and untracked.

### M002-009 — real provider verification

- **Root cause 1:** Future AGI SDK reads `process.env` directly; the loader returned an object without exporting values into `process.env`, so hosted export was skipped.
- **Fix:** `futureagi-trace.mjs` now safely assigns loaded project values to the child process environment without logging them. The supplied Groq key is used as the OpenAI-compatible model provider because `OPENAI_API_KEY` is absent.
- **Verification:** Future AGI request returned a response ID; the Future AGI trace API independently returned HTTP 200, `query_status=complete`, one trace, model `openai/gpt-oss-20b`, trace status `OK`, project `aftermath-mission-002`.
- **Root cause 2:** Gemini returned HTTP 404 because `gemini-2.5-flash` is no longer available to new users.
- **Fix:** selected the current model `gemini-3.5-flash-lite` from the authenticated model list and retested.
- **Verification:** Groq small call `PASS`; Gemini small call `PASS`. Sanitized evidence is in `evidence/provider-verification.json`.

### M002-010 — project-local GitHub CLI alternative

- **Investigation:** `gh` was not installed system-wide. Downloaded the official GitHub CLI Windows amd64 release into `D:\AFTERMATH\tools\gh` without modifying PATH or Windows settings.
- **Verification:** local binary reports `gh version 2.108.0`.
- **External blocker:** `gh auth status` reports no GitHub login; no Git remote or repository is configured. Codespace creation cannot proceed without user authentication and a repository choice.

### M002-011 — completed adversarial coverage and symlink hardening

- **Finding:** coverage lacked explicit negative cases for unrelated unused packages and missing cited evidence files; trace output validation accepted a symlink path that resolved outside the repository.
- **Fix:** added those negative tests, made the edge verifier report missing evidence files clearly, and validated trace output parents and existing/dangling symlinks through resolved paths.
- **Verification:** `npm test` passes 8/8; both pinned repositories pass edge verification (29/29 and 51/51); `stop redis` reaches `web1`/`web2`, and `stop web1` includes `nginx`, all with `impact: unknown`.

### M002-012 — Codespace closeout observations

- **Actual results:** baseline `docker compose up -d --build` and `npm ci` exited `0`; baseline HTTP was `200 OK`. After `docker compose stop redis` exited `0`, Redis was `status=exited running=false exit=0`, while web1, web2, and nginx remained `Up`; HTTP changed to `502 Bad Gateway`.
- **Classification:** Redis degradation prediction **CONFIRMED**. Web1, web2, and nginx remained running; their exact application health beyond the recorded HTTP result is **UNKNOWN**. The 105-edge historical count remains **UNESTABLISHED**.
- **Evidence:** `evidence/codespace-mission-002/{baseline-ps.txt,after-stop-ps.txt,baseline-http.txt,after-stop-http.txt,redis-state-verified.txt,edge-count-investigation.md}`.

### M003-001 — additive planner/tool/memory implementation

- **Implementation:** added `src/mission3.ts` and `test/mission3.test.js` with read-only tools, strict evidence-cited response validation, commit-bound memory, deterministic Gemini/Groq fallback, timeout/rate-limit classification, and operational traces.
- **Verification:** `npm test` passes 13/13. The real Mission 003 Redis agent-run gate is **BLOCKED**, not simulated, because local Docker is unavailable and the authorized Codespace remains shut down.

### M003-002 — real Redis agent run through WSL user-space alternative

- **Obstacle:** Docker, Podman, nerdctl, host Redis, and WSL Redis/Node tools were unavailable; the authorized Codespace could not be reused because GitHub CLI was logged out and `gh codespace ssh` returned exit `4`.
- **Alternative:** downloaded official Ubuntu Redis packages into `D:\AFTERMATH\tools\redis-wsl`, extracted only the required binaries/libraries, and ran an isolated Redis 8.0.5 process on port 6389. No system package installation occurred.
- **Agent result:** graph, file evidence, and impact tools were called; prediction and operational trace were recorded; only the isolated Redis process was terminated. Redis `PONG` was confirmed before shutdown, post-stop `redis-cli PING` returned connection refused, and HTTP changed to `503 Service Unavailable` while web1/web2/nginx remained running.
- **Verification:** final observation validation passed with a dedicated HTTP evidence ID. Artifacts are under `evidence/mission3-real-agent/`; `npm test` passes 13/13 after the file-evidence correction.
- **Follow-up:** after cleanup, ports 8101, 8102, and 8180 were independently checked and recorded as `NO_LISTENER` in `service-state-after-stop.txt`.

### M003-003 — official Awesome Compose proof-gate audit

- **Audit:** local fixture provenance is the existing `docker/awesome-compose` checkout at `2fee7d3e736cd8a6576bdbc8ac8b85508b5f5959`; the exact fixture ran in the authorized Codespace `literate-space-pancake-4qrxr74wxwq5hqrr9` under `/tmp/aftermath-m3-proof`.
- **Observed:** readiness rerun produced HTTP `200 OK`; pre-stop restart counts were all `0`; Redis stop exited `0`; post-stop Redis was `Exited (0)`, web1/web2 restarted once, nginx remained running; post-stop curl exited `28` after a real timeout. Logs contain repeated `getaddrinfo ENOTFOUND redis` and unhandled Redis client errors.
- **Evidence:** `evidence/mission3-final-proof/official-fixture/`.
- **Remaining gate:** live model execution associated with this exact run and verified Future AGI receipt for graph/evidence/impact tool traces are not established. Mission 004 remains unstarted.
- **Separate live check:** laptop-side Groq/Gemini calls and a Future AGI-instrumented Groq model call passed and were saved in `evidence/mission3-final-proof/provider-live.txt` and `futureagi-live.txt`; they are not misrepresented as same-run tool-trace proof.

### M003-004 — correlated official fixture proof gate completed

- **Failure investigated:** the prior audit had separate provider and Future AGI checks, so it did not prove that the official fixture's graph/evidence/impact calls and a live model call belonged to one execution.
- **Safe correction:** used the official Future AGI OpenTelemetry exporter and Management API retrieval endpoint from the laptop orchestrator. One root run ID was propagated through read-only tool spans, two real Groq calls, Redis stop/observation capture, and strict response validation. Credentials remained on the laptop.
- **Verification:** root `79a07991-e67b-4545-85e0-242b090fe28d`, Future AGI trace `8b3facd0609f47da9effe64ca384e3ee`, receipt HTTP 200 and `received=true`; receipt tree contains the root, graph/evidence/impact children, and two successful `openai/gpt-oss-20b` model spans with parent IDs. The actual provider was Groq through its OpenAI-compatible endpoint; Future AGI's span metadata names the transport provider `openai`.
- **Fixture result:** pre-stop HTTP 200 and all restart counts 0; Redis stopped with exit 0; web1/web2 entered restarting state, nginx remained running; the captured post-stop request timed out with curl exit 28 and logs showed `getaddrinfo ENOTFOUND redis`. The run did not relabel the timeout as 502.
- **Recovery evidence:** an earlier correlated attempt hit Groq HTTP 413 because an oversized prompt requested 10,163 TPM against an 8,000 limit. The prompt was bounded, the corrected run succeeded, and both model calls returned response IDs. This failure and correction are preserved in the earlier correlated evidence directory.
- **Independent review:** PASS; no unsupported claims, missing spans, credential transfer, or cleanup failure found. Codespace cleanup and shutdown were verified.
- **Evidence:** `evidence/mission3-final-proof/correlated-2026-12-25T09-36-07-080Z-4f551965/`.

### M004-001 — deterministic hallucination guard, approval gate, and certificates

- **Implementation:** added `src/mission4.ts`, `src/mission4-types.ts`, `scripts/certificate-verify.mjs`, `test/mission4.test.js`, and `docs/MISSION-004.md`.
- **Security decisions:** structured facts are checked by exact value rather than guessed natural-language entailment; repository text is always untrusted; approval tokens are random, hashed, exact-plan/commit/manifest bound, expiry checked, and consumed before mutation; certificates use canonical domain-separated hashing plus an external HMAC trust anchor and previous-hash links.
- **Verification:** `npm test` exit `0`, 18/18 passed. The test suite verifies actual denied mutation state, concurrent replay, token consumption after mutation failure, evidence/hash/commit tampering, prompt injection, certificate chain tampering, and CLI valid/tampered behavior.
- **CLI evidence:** `npm run certificate:verify` returned PASS/exit `0` for a genuine temporary certificate and FAIL/exit `1` after `decisionId` tampering; outputs are in `evidence/mission4/certificate-verify-{valid,tampered}-output.txt`.
- **Limitation:** approval locking is process-local because this project has no shared database. A multi-process deployment must replace it with a transactional shared store before production use.

### M004-002 — independent review hardening
- Fixed the review findings in `src/mission4.ts`: evidence reads now resolve real paths and reject symlink escapes; human approval requires a trusted authentication adapter; certificates carry and revalidate structured claim payloads; unknown claim and certificate fields are rejected.
- Added regression assertions in `test/mission4.test.js` for symlink escape and unknown claim fields.
- Retest: `npm test` passed 18/18 with exit code 0 after the corrections.
- Final review hardening also replaced locale-dependent canonical key sorting with an explicit code-point comparator and added nested certificate schema validation. `npm test` remained 18/18, exit 0.
- Publication gate completed after local verification: the authorized private AFTERMATH repository was empty, the non-force `master:main` push created `main`, and remote SHA matched local `9ea6b9dedab19af4f474710efb27d225fc193b8c`. No other repository was accessed.
- Final nested certificate evidence schema hardening was committed and pushed as `dada251a20f6d8880e1dd492752f97e374c34d66`; remote SHA matched.
