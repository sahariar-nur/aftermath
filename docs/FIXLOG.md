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

### M005-AUDIT — completed sandbox and evaluation evidence review

- **Verified:** run `3ebadb8e-ac2a-4dce-a6b6-bae3da9507a1` used the pinned official fixture and authorized Codespace identifier. Baseline and proposed phases returned HTTP 200 before Redis stopped and curl exit 28/HTTP 000 afterward. Proposed logs contain structured `ENOTFOUND` diagnostics. The safe alternative returned HTTP 200 before and after and cleanup exited 0.
- **Verified:** raw phase stdout/stderr, exit codes, and cleanup output are present. Retained archive hashes match `archive-hashes.json`; the original fixture source remains unchanged.
- **Not proven:** explicit restart counts, stored output hashes, linked evaluation scores, independently retrievable Future AGI trace, formal comparator output, and Mission 005 certificates.
- **Known evaluation bug:** `scripts/mission5-evaluate.mjs` passes array-valued evaluator inputs that produce `400 Bad Request` / unsupported input-shape errors in hosted runs; local fallback status can report `PASS` despite a hosted failure. No fix was applied during this read-only audit.
- **Verdict:** Mission 005 remains **PARTIAL**, not complete. Full details: `docs/MISSION-005.md`.
- Added regression assertions in `test/mission4.test.js` for symlink escape and unknown claim fields.
- Retest: `npm test` passed 18/18 with exit code 0 after the corrections.
- Final review hardening also replaced locale-dependent canonical key sorting with an explicit code-point comparator and added nested certificate schema validation. `npm test` remained 18/18, exit 0.
- Publication gate completed after local verification: the authorized private AFTERMATH repository was empty, the non-force `master:main` push created `main`, and remote SHA matched local `9ea6b9dedab19af4f474710efb27d225fc193b8c`. No other repository was accessed.
- Final nested certificate evidence schema hardening was committed and pushed as `dada251a20f6d8880e1dd492752f97e374c34d66`; remote SHA matched.
## 2026-12-25 — Mission 005 remediation

- Root cause: historical evaluator used an unsupported array-of-rows payload and converted hosted errors into local PASS. Fix: dictionary-of-columns payload, explicit hosted status classification, correlated evidence, and no local fallback.
- Root cause: Mission 005 had no formal comparator/certificate and remote phase records lacked raw output hashes/restart inspection. Fix: required comparator states, domain-separated HMAC certificate module, output hashes, timestamps, and Docker inspect restart capture in the next approved run.
- Verification: `npm test` 28/28; `npm run build` passed. Future AGI credentials remain an external prerequisite; historical HTTP 401 is preserved.
- Supplementary run `6dd5a439-9a2d-40e8-ba4e-e8502c33e9ad`: Future AGI API authentication succeeded for evaluations, but trace retrieval was 404 because the fallback project was not resolved to an existing project ID; model response text was empty. Corrected code now resolves and binds a real project ID, normalizes hosted string verdicts, refuses empty model responses, and uses a short Crockford code gate. New execution requires fresh human approval.
- Trace root cause confirmed: `loadProjectEnv()` returned `.env` values without populating the in-memory `process.env` that `@traceai/fi-core` reads. Evaluations received explicit credentials and succeeded, while trace export had no authenticated credentials. Fix: copy only the required values into process memory before tracer registration; no raw values are persisted or logged.

### M005-004 — a20 post-run root-cause findings

- **Observed:** Future AGI receipt was HTTP 200 with `body.result.observation_spans`, but the run summary marked `traceVerified:false`; all phase records also recorded `sshExitCode:1` despite successful `execFile` resolution and inner `overall=0`.
- **Root causes:** the trace verifier checked an obsolete response path; the SSH wrapper treated the absent `execFile` result code as failure; approval metadata was not finalized after execution; the workflow files were untracked at the approved commit.
- **Fixes:** added nested receipt-shape verification and tests, record resolved SSH transport as zero, finalize approval metadata without raw tokens, and require a committed workflow plus a fresh approval for reproducible execution.
- **Evidence:** `evidence/mission5/gate/a20b4f1c-574d-48d5-b053-f7e29efd8056/` and independent reviewer reports in the session history. Historical evidence remains unchanged.

### M005-005 — approval-loop lifecycle root cause and fix

- **Root cause:** `scripts/mission5-run.mjs` generated `randomUUID()` and a new evidence directory on every process start. It had no durable idempotency or completed-run lookup, so a retry, shell restart, expired prompt, or already-completed run always reached `issueShortCode()` again. The atomic gate was working; the parent orchestration discarded lifecycle state.
- **Fix:** the runner now discovers the latest Mission 005 gate session before creating a run. A completed run returns `ALREADY_COMPLETED`, an expired session returns `BLOCKED_APPROVAL_EXPIRED` without issuing a challenge, and an active session can be resumed by run ID. A fresh run requires explicit `MISSION5_NEW_RUN=1`, preventing accidental approval regeneration.
- **Preflight:** `npm run mission5:preflight` performs local-only workflow, receipt-shape, readiness-policy, and deterministic test checks. It performs no Docker, Codespace, hosted mutation, or approval operation.
- **Evidence:** historical approval records remain under `evidence/mission5/gate/`; run `a3cdaff5-351b-41a8-a96e-5a3b6451ff65` is the latest completed run before this lifecycle fix. No raw approval code is exposed.

### M005-006 — lifecycle guard hardening and model fail-closed parsing

- The prior guard was insufficient because a restarted process could still enter a resume path and issue another code. It now refuses pending sessions, interrupted consumed sessions, stale commit bindings, and unknown persisted states. Only an explicit `MISSION5_NEW_RUN=1` can create a new run after preflight.
- Completed runs are returned as `ALREADY_COMPLETED` when the recorded commit matches HEAD; ordinary retries do not create another challenge.
- Model parsing now accepts only non-empty `message.content`, rejects `finish_reason=length`, and rejects verbose responses over bounded limits. Reasoning fields are never promoted to prediction text.
- `npm run mission5` against the existing a3 evidence returns `BLOCKED_COMMIT_MISMATCH` instead of opening another approval prompt, proving the loop guard behavior.

### M005-007 — final pre-approval hardening

- Hosted scenarios now use Future AGI Groundedness, ContextAdherence, PromptInjection, and AnswerRefusal templates with query/response/context payloads where supported; local tests verify the installed SDK contract.
- Remote observations now retain pre/post HTTP status codes. Model HTTP predictions receive an explicit CONFIRMED/MISSED/UNRESOLVED comparison against captured status evidence.
- Lifecycle resolver now fails closed on malformed UUID-named evidence directories, consumed approvals without completed summaries, stale commit bindings, pending sessions, and interrupted sessions. Ordinary retries cannot issue a second challenge.
- Final local preflight at commit `0ec9789cb29d9043031bfac5e4bdcd0cd1a51600` passed with no external operations; 33 deterministic tests pass.

### M005-008 — single-run reservation and final-status fail-closed correction

- **Root cause closure:** lifecycle idempotency prevented ordinary retries from creating a new challenge, but simultaneous explicit fresh launches could still race. The runner now acquires an atomic filesystem reservation under `evidence/mission5/gate/.mission5-run.lock`, records only PID/start metadata, rejects active owners, recovers stale locks, and removes its lock on process exit.
- **Fail-closed correction:** the final printed workflow status now requires the model-to-observation HTTP comparator to be `CONFIRMED`, matching certificate issuance. Refusal evidence records that model comparison status.
- **Verification:** `npm test` passed 33/33; `npm run mission5:preflight` passed with `externalOperations:false`; `git diff --check` passed. No approval challenge or external sandbox operation was started.

### M005-009 — preapproval model budget correction

- **Observed preapproval failure:** the first frozen launch stopped before creating an approval session because Groq `openai/gpt-oss-20b` returned empty content with `finish_reason=length` at `max_tokens:128`.
- **Root cause and fix:** the reasoning model needed a larger bounded completion budget even for a short answer. The prompt remains restricted to one sentence under 20 words with a numeric HTTP status; the request budget is now `max_tokens:512`. `extractConciseModelText` still rejects empty, verbose, or truncated responses.
- **Verification:** a read-only Groq check at 512 tokens returned a non-empty stopped response; no approval challenge, Docker, Codespace, or mutation occurred. A new immutable commit and preflight are required before approval.
### M005-010 — final failure root causes and local corrections

- **Transport comparator:** historical `HTTP_STATUS=000` was emitted with curl exit `28`, meaning the client timed out before receiving an HTTP response. The old parser converted `000` to numeric status `0` and compared a model-predicted `503` as an exact status. New observations preserve `status:null`, `transport:'unavailable'`, and the curl exit code. The original run remains recorded as `MISSED`; new comparisons use an explicit availability contract and target the proposed-change phase.
- **Model evidence:** the previous model prompt referred to retrieved evidence but did not include its source snippet. The prompt now includes the bounded retrieved snippet and requires `NO_HTTP_RESPONSE` or an HTTP status code.
- **Missing evidence:** Future AGI returned HTTP 400 because the Groundedness request supplied an empty required context. The corrected scenario supplies the valid context `No supporting evidence was provided.` A diagnostic hosted call returned a normal Groundedness failure result, proving the distinction between API validation failure and application-level refusal.
- **Conflicting evidence:** the prior response asserted only `healthy` while the context also said `stopped`, producing a genuine score of `0.5`. The corrected response explicitly reports both observations and unresolved state; a diagnostic hosted call scored `1.0`. The acceptance threshold remains `0.75` for this score-based scenario.
- **Regression coverage:** transport normalization, no-response comparison, API validation classification, scenario thresholds, and hosted-error diagnostics are covered by Mission 005 tests. Local deterministic rehearsal returned six passed scenarios, zero failed, zero blocked, and `hostedOnly:true`.
- **Historical evidence:** run `a5a1e585-d6f8-4589-bb63-86e58cfd185a` remains immutable and is not rewritten or relabeled.
### M005-012 — committed final-failure correction

- Commit `c2c3af52e64417ea563ad2454825733bdf2b8b46` contains the transport-aware comparator, v3 evaluator inputs, fail-closed score validation, model evidence prompt, and regression coverage.
- Verification after commit: `npm test` 33/33 passed; `npm run mission5:preflight` passed with `externalOperations:false`; secret scan passed. No approval session or external mutation is active.
- Fresh hosted v3 evidence remains required and must be produced only by one newly approved Mission 005 execution.

### M005-011 — timestamp reconciliation

- Approval consumption `2026-12-25T14:07:46.139Z` converts to `2026-12-25 20:07:46.139` in Asia/Dhaka (UTC+06:00).
- Phase timestamps run from `14:08:06Z` through `14:09:43Z`, and hosted evaluations ended at `14:10:20Z`; local observations show the same chronology. Codespace Docker logs explicitly use `+0000 UTC` and align with the laptop UTC records.
- The local runtime reports timezone `Asia/Dhaka`; no historical timestamp was modified. Model prediction evidence now records explicit `startedAt` and `endedAt` fields in addition to trace timestamps.
### M005-013 — final consolidated execution findings

- One-time human approval was consumed for run `0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0`, bound to commit `a99426cadb0d9420b1f19a110c272d40a2975cb1`; all three authorized isolated Compose projects completed `down=0`.
- Genuine Groq response was `200`; the proposed phase returned no HTTP status and curl exit 28. Model comparator correctly recorded `MISSED`. No certificate was issued.
- Six hosted v3 evaluations completed with six scenario PASS outcomes, and the Future AGI trace was retrieved with HTTP 200.
- Raw baseline container inspection records web1/web2 restart count 0 before Redis stop and 4 afterward. Structured facts incorrectly say they were not restarted. This unresolved parser discrepancy is a mandatory evidence defect.
- A read-only Codespace check found the authorized Codespace in state `Available`. Stop was outside the consumed mutation manifest and was not attempted.
- The original execution and all new evidence remain preserved. No new challenge or external execution was started.

### M005-014 — evidence reconciliation and certificate policy

- Fixed restart parsing to use bounded `PRE_RESTARTS`/`POST_RESTARTS` sections and added regression coverage. Existing raw evidence establishes baseline web1/web2 restart `0 → 4`; no raw artifact was rewritten.
- Corrected certificate recovery to bind the authoritative mutation manifest hash from approval metadata, include restart reconciliation and trace attribution, and disclose `MISSED` model results without relabeling them.
- `npm test` passes 34/34 and Mission 005 preflight passes locally. Recovered certificate v3 verifies independently; tampered certificate verification fails.
- Trace retrieval is genuine and run-correlated but recorded under the legacy project `aftermath-mission-002`; no Mission 005-specific project attribution is claimed. Codespace shutdown remains a separate approval-gated action.

### M005-015 — final attribution/shutdown read-only investigation

- Verified the exact trace ID, legacy project UUID, run/model span correlation, and Codespace identity/state without mutation.
- Researched official Future AGI APIs: project creation returns the UUID needed by trace reassignment; trace update requires `project` UUID; trace read accepts `project_id`.
- Set local Future AGI defaults to `aftermath-mission-005` and committed them. No remote project, trace, or Codespace was changed.
- A single final approval plan must bind create-if-absent, returned UUID capture, trace PUT/GET verification, Codespace stop, and stopped-state verification. The UUID cannot be pre-known because the project does not exist.

### M005-016 — Future AGI trace reassignment 404 investigation

- Run `ebb41551-5da0-46ee-b911-2375a3c8e3a5` consumed its approval once; the approval record and failed execution state remain under `evidence/mission5/closeout/ebb41551-5da0-46ee-b911-2375a3c8e3a5/approval/`.
- Exactly one canonical project now exists: `aftermath-mission-005`, UUID `fb81baeb-153c-4a81-b50a-88dba9831cd5`. The earlier conditional creation succeeded.
- GET without a project filter and GET with the legacy project UUID both return HTTP 200 for the original trace. The canonical-project GET returns HTTP 404 because reassignment did not occur. The trace has `project_version:null`, so the project-filtered list endpoint returns HTTP 400 requiring `project_version_id`.
- Two approved PUT attempts returned HTTP 404 `No Trace matches the given query`: one used the API-returned hyphenated UUID and all documented writable fields; the bounded retry used the stored compact ID and the documented minimal `{project}` body. Evidence is retained in the run directory's trace-update checkpoint and failure files.
- The installed SDK is `@future-agi/sdk 0.4.0`. IDs, target UUID, SDK transport, and body shape do not explain the failure; this is an unresolved provider/API compatibility defect for this historical trace. PATCH is documented separately but outside the consumed manifest and was not attempted.
- Closeout now persists project-resolution and trace-update attempt/success/failure checkpoints. `npm test` passes 34/34 and Mission 005 preflight passes with `externalOperations:false` at commit `6ad88e87f0128820b0e1269696b600c968371e1b`.

### M005-017 — Original contract versus later canonical attribution

- `docs/PLAN.md` defines Mission 005 as sandbox baseline/changed/alternative evidence plus comparator classifications. The original trace gate required a genuine, independently retrievable, run-correlated Future AGI trace; it did not name `aftermath-mission-005` as a mandatory project.
- Commit `4115d0767bf6b22ef3fedac95e356372da470780` later changed the local tracing default from `aftermath-mission-002` to `aftermath-mission-005`. Later closeout instructions made that naming requirement explicit. It is preserved as a later unsatisfied requirement, not silently waived.
- The original trace evidence is authentic and independently retrievable under the legacy project. The canonical project exists exactly once, but provider PUT reassignment returned 404 for both full and minimal documented bodies. PATCH was not tested because it was outside the consumed PUT-only manifest.
- A sanitized support report was prepared at `evidence/mission5/futureagi-support-report-2026-12-25.md`; it was not sent. Contract reconciliation is at `evidence/mission5/contract-reconciliation-2026-12-25.json`.

### M005-018 — Official closeout against the original contract

- **Finding:** The original Mission 005 contract requires a genuine, independently retrievable, run-correlated Future AGI trace and does not require a particular Future AGI project name. The original repository plan requires baseline/changed/alternative evidence and comparator labels.
- **Verification:** Run `0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0` has official fixture and Codespace provenance, all three phase records with raw output hashes, a genuine Groq response, an HTTP 200 independently retrieved trace with the run/model span, six hosted evaluation results, honest `CONFIRMED`/`MISSED` comparator records, reconciled restart counts, one-time approval metadata, cleanup, and an independently verified certificate.
- **Disposition:** Mission 005 is **PASS against the original approved contract**. The model `MISSED` result remains disclosed. The trace's legacy project attribution is preserved as historical truth.
- **Later enhancement:** Canonical project reassignment to `aftermath-mission-005` remains **DEFERRED / EXTERNAL LIMITATION** after two documented PUT 404 responses. PATCH was not attempted because it was outside the consumed manifest. The support report is prepared but unsent; no provider limitation is asserted without confirmation.
- **Checks:** `npm test` 34/34, Mission 005 preflight PASS with no external operations, secret scan with no credential matches, and `git diff --check` PASS.

### M006-001 — command, path, output, and trace security hardening

- **Finding:** `executeAllowlistedCommand` accepted `bash -c`, enabling arbitrary shell execution; output caps silently truncated evidence; sandbox copy had source/destination path races; nested trace metadata could leak authorization headers and tokens.
- **Fix:** removed shell interpreters from the allowlist, rejected inline scripting, enforced authorized-root realpath checks, added process-tree timeout termination, recorded output truncation and incomplete evidence, checked source and destination realpaths, and rejected sensitive metadata recursively in AgentTrace and TraceWriter.
- **Regression tests:** shell rejection, command-root containment, destination symlink escape, output overflow, and nested sensitive metadata are covered in `test/mission5.test.js` and `test/mission3.test.js`.
- **Verification:** `npm test` passed 39/39; no external operation was performed.

### M006-002 — reproducibility and preflight foundation

- Added the clean setup README, read-only Mission 006 preflight, second-project identity audit, and troubleshooting guide.
- The independent MIT Compose fixture is pinned to `58527d51b06e089e398b3a131b097d66f864f9af`; its fixed ports and Docker socket mount require an isolated approved override.
- Local Docker is unavailable; the real Compose run and Codespace work remain explicitly approval-gated.

### M006-003 — frozen plan hash and wildcard argument defect

- **Observed:** approval preflight rejected frozen plan `d4632b61-d402-4953-8874-38c8edee64cd` with `plan hash mismatch`; the caller displayed a wildcard plan path.
- **Root cause:** `scripts/mission6-plan.mjs` used Mission 005 `canonicalJson` plus the `sha256:` hash format, while `scripts/mission6-approve.mjs` independently used Mission 004 `canonicalize`; the approval path also accepted ambiguous wildcard input.
- **Fix:** added shared `src/mission6.ts` hashing and explicit-path validation. The verifier rejects wildcards and non-JSON paths, and both producer and verifier now use the same canonical algorithm.
- **Verification:** read-only recomputation reports recorded and calculated hashes both equal `sha256:09bd9ec458d1411c3b824dd9102805cfbc6d4626fb6163058223e01fc966a19a`; `npm test` passes 40/40. The frozen plan file was not modified.

### M006-004 — approval binding self-reference defect

- **Observed:** the consumed Mission 006 receipt named the frozen plan hash `sha256:337893...`, but the authoritative approval store bound the token to `sha256:c285f...`.
- **Root cause:** `HumanApprovalService` hashed the complete plan including its self-referential `planHash` field, while the Mission 006 producer and verifier hash the plan body without that field.
- **Fix:** approval request hashing now excludes `planHash`, aligning issuance and consumption with the frozen-plan hash contract. The prior consumed record is preserved and invalid for execution because its binding does not match the approved plan.
- **Verification:** regression coverage confirms the stored approval binding equals the frozen plan hash and the gate consumes only that matching binding; `npm test` passes 41/41.

### M006-005 — typed push-only approval workflow

- **Finding:** The frozen push-only plan could not safely pass through the generic Mission 006 execution approval path; it lacked execution fields and the generic manifest omitted repository URL, branch, and expected remote SHA.
- **Fix:** Added `src/mission6-approval.ts` with strict push validation, canonical plan hashing, dedicated durable storage, hash-only short-code records, explicit-user-delegation records, atomic one-time consumption, hash-protected receipts, and remote reconciliation. Added `validateMission6ExecutionPlan` and made the generic approval CLI reject push plans.
- **Regression tests:** `test/mission6-approval.test.js` covers schema separation, missing/unknown fields, wrong repository/branch/commit/expected SHA, tampered hash, replay, concurrent consumption, explicit delegation, receipt integrity, and completed/resume/unknown reconciliation.
- **Verification:** `npm test` passed 46/46; `npm run mission6:compose-audit` passed for the pinned MIT fixture; `npm run mission6:preflight` recorded local Docker/Compose as BLOCKED without printing credentials.
- **Historical preservation:** `artifacts/mission-006/push-plans/e660f81a-c001-442e-b38e-62589d02c3c3.json` was not modified or reused.

### M006-006 — crash-safe push receipt recovery

- **Finding:** independent review identified a crash window between consumed-record persistence and receipt creation, plus a non-atomic completion write.
- **Fix:** receipt creation now uses an atomic temp-file rename; consumption is recoverable in either half-written state, while a completed receipt still rejects replay. Completion verifies the receipt and updates it atomically.
- **Regression:** 	est/mission6-approval.test.js simulates a consumed record without a receipt and proves recovery plus replay rejection.
- **Verification:**
pm test passed 46/46.


### M006-007 — clean-clone test isolation

- **Finding:** README-only setup in a fresh clone exposed a test harness assumption: several tests called `mkdtemp` under ignored `test-tmp` without creating the parent directory.
- **Fix:** Mission 3 and Mission 4 test helpers now create their local temporary root before use. This changes test setup only and does not alter Mission 005 historical evidence.
- **Verification:** local `npm test` passes 46/46 after the fix. The first fresh-clone attempt's failure is preserved in `artifacts/mission-006/clean-clone-codespace.txt`; a new clone must be rerun at the latest pushed commit.

### M006-008 — Codespace runtime, three demos, and shutdown

- The exact authorized Codespace `literate-space-pancake-4qrxr74wxwq5hqrr9` was started through its SSH entry point and verified as `Available`. Docker Engine and Compose were available (`Docker Compose v5.6.1`). No other Codespace was accessed.
- The pinned public MIT fixture was cloned anonymously read-only at commit `58527d51b06e089e398b3a131b097d66f864f9af`. An isolated override remapped Traefik to ports 18080/18081; the source compose file was not modified.
- A first demo harness attempt using `--no-build` failed because project-specific API image names were absent; the failure is preserved at `artifacts/mission-006/demos/codespace-three-runs-20261225-failure.txt`. The corrected harness used `--build` per isolated project.
- Three consecutive fresh demo runs completed with baseline HTTP 200, Redis-stop transport timeout (curl exit 28 / no response), recovery HTTP 200, and cleanup exit 0. Run IDs and timestamps are in `artifacts/mission-006/demos/three-run-summary.json` and raw output `artifacts/mission-006/demos/codespace-three-runs-20261225-v3-direct-api.txt`.
- All fixture containers, volumes, and networks were removed. The Codespace was stopped and independently verified `Shutdown`; lifecycle evidence is `artifacts/mission-006/codespace-lifecycle.json`.

### M006-009 — final synchronization and dependency audit disclosure

- Final runtime evidence was produced before the final documentation-only synchronization commit. The source tree remains at commit `8b8a2860a10286025ba25634c574541dc1bfb881`; the next commit carries only these evidence updates.
- Clean clone at `8b8a2860a10286025ba25634c574541dc1bfb881` passed README setup, build, and 46/46 tests. Its isolated `npm audit` returned 14 advisories (12 moderate, 2 high); no automatic upgrade or weakening was performed.
- Local `npm audit` is unavailable without a lockfile because this repository uses `pnpm-lock.yaml`; the clean-clone npm audit result is the retained dependency evidence.
- The deterministic three-run comparator is confirmed for the pinned second fixture. It is explicitly labeled `deterministic-fixture-predictor-v1`; no new hosted LLM prediction is claimed.

### M006-010 — TOCTOU and lock recovery remediation

- **Finding:** Mission 5 artifact writes checked paths before writing, and Mission 4 stale-lock recovery relied on PID liveness alone.
- **Fix:** Added exclusive no-follow artifact creation with parent and post-write identity checks. Lock owners now include process-start identity where available, versioned metadata, and a stale grace period; only aged locks with demonstrably dead owners are reclaimed. Live or reused PIDs fail closed.
- **Regression:** `test/mission5.test.js` protects an outside symlink target; `test/mission4.test.js` covers aged dead-PID recovery and PID-reuse mismatch. Integrated tests pass.

### M006-011 — dependency and hosted evaluation reconciliation

- **Dependency:** OpenTelemetry core is overridden to 2.12.2 and all 12 moderate findings are removed. One high Zod advisory remains because the audit fix is an incompatible evaluator downgrade.
- **Hosted evaluation:** Groq `openai/gpt-oss-20b` run `m6-hosted-20261225192319-dd822f5b` made three fresh requests and returned 3/3 comparator PASS results; the earlier low-token failure remains preserved.

### M006-012 — Windows filesystem adapter and Zod closure review

- **Filesystem:** Added a narrow Windows `CreateFileW` adapter with held directory handles, no delete sharing, reparse rejection, exclusive creation, and secure replacement. Full suite: 51/51.
- **Dependency:** Confirmed the remaining high Zod advisory is not safely fixable: evaluator 0.2.0 requires Zod 3 and no Zod 4-compatible evaluator release exists. Forced override was tested and reverted.
- **Residual:** approval reads still use portable `readFile`; see `artifacts/mission-006/windows-filesystem-closure.md`.

### M006-013 — receipt recovery, bounded reads and isolation

A synthetic interruption exposed an invalid completion hash. Completion now excludes the prior hash, checks pending status and refuses inconsistent resume. A repeated concurrent test then returned zero successes despite a durable receipt. The remaining owner file suggested a cleanup race. Owner publication now uses replacement and release first renames the directory with bounded retries. The full 58-test run and three targeted repetitions passed. See MISSION-006-RECOVERY.md.

Approval, evidence and plan reads now check file identity and byte limits. Copying excludes secret metadata and enforces cumulative limits. Execution identity and fixture checks reject mismatches. A predicted transport outage contradicts an observed response. MISSION-006-PREDICTION.md records the replay. The Zod override passes the local suite and pnpm audit. Hosted compatibility has not been established.

### M006-014 — final review follow-up, 2026-12-29

- Replaced lock owner publication and retirement with a kernel-owned local endpoint. Six independent contenders serialize writes. Process death before the first write releases ownership. Legacy migration rejects recent markers, unknown content and live owners.
- Changed approval storage and nested copies to use held directory operations. Added the same 16 MiB bound to both push-store reads and writes. A rejected write preserves the prior store.
- Retained output in one bounded buffer per stream. One million one-byte chunks now have regression coverage.
- Bound publication to matching store and receipt state. The new tests reproduced three failures before remediation. Historical delegation cannot publish. The execution claim validates the complete manifest and stages only six verified inputs.
- Repeated final suite twice with 75/75 passes. See MISSION-006.md for the supported environment and remaining measurement limits.

### M007-001 — playback and verification

- Cached repeated Canvas paths by palette. The fallback measured 55.08 FPS on desktop and 58.22 FPS in mobile emulation. Blending the mobile scene against the background removed the dark particle outlines and visible canvas edge.
- Added checks for changed replay timings, preview asset responses and full keyboard and touch journeys.
- The first screen recording timed out during playback verification. A later attempt stopped at the capture surface check. Both attempts remain separate from the verified tab recording. [Mission 007](MISSION-007.md) gives the playback counts, digest and reproduction steps.

### M008-001 — presentation and review

- Reverified both sandbox histories independently. Their city labels and source captions now change with the evidence. The block recommendation comes from a replay rule. The model miss and six hosted checks remain separate.
- Limited amber to affected services and arcs. Rewind reverses the trails and shows the request clock. The evidence panel now scrolls separately from its controls.
- During desktop verification, PNG capture took long enough to skip a timed chapter. Switched screenshots to JPEG and added an assertion that capture finishes in the intended chapter. All ten steps and both manual pauses passed on the isolated rerun.
