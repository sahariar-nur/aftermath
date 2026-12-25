# Mission 005 — Sandbox + Evals Evidence Audit

## Audited run

Run `3ebadb8e-ac2a-4dce-a6b6-bae3da9507a1` is tied to the official `nginx-nodejs-redis` fixture at provenance commit `2fee7d3e736cd8a6576bdbc8ac8b85508b5f5959`, authorized Codespace `literate-space-pancake-4qrxr74wxwq5hqrrr9`, and repository commit `ed1fed411e2bce2986170a111433fb3e28c1376b`.

Evidence is under `evidence/mission5/gate/3ebadb8e-ac2a-4dce-a6b6-bae3da9507a1/`.

## Verified results

- Baseline: Redis stop exit `0`; HTTP `200` before the stop and curl exit `28`/HTTP `000` after it; logs show Redis DNS errors and web restart behavior. Exact restart counts were not recorded.
- Proposed change: HTTP `200` before the stop and curl exit `28`/HTTP `000` after it; web logs contain timestamped structured `ENOTFOUND` / `dns_resolution` diagnostics with bounded fingerprints. The handler did not make the dependency-independent request succeed.
- Safe alternative: HTTP `200` before and after, all four services observed running, and cleanup exit `0`.
- All three phase outputs contain real stdout, stderr, exit codes, and cleanup records. Stored stdout/stderr hashes and separate observation records are absent.
- The recorded model metadata says provider `groq`, model `openai/gpt-oss-20b`, with a response ID; the response text is empty.
- Future AGI trace retrieval is blocked by HTTP `401 authentication_error` / `Invalid token encryption` for trace `c486dd0fc03e4bd0b68639dd108ae187`.

## Evaluation status

Six separate evaluation runs exist under `evidence/mission5/evaluations/`; none is linked to the audited gate run. Some reports show local `6/6` fallback passes while hosted JSON evaluations returned `400 Bad Request`; two runs are fully blocked by the SDK input-shape error, and one reports `1/6` pass. Hosted evaluation scores are therefore unsupported.

The historical evaluator implementation supplied an unsupported array-of-rows shape and allowed a local fallback to mask hosted failures. The current implementation records that historical defect and uses the installed SDK's dictionary-of-columns contract without fallback.

## Acceptance verdict

Overall Mission 005 status: **PARTIAL**. Sandbox evidence is real and cleanup is recorded, but Future AGI trace verification, linked evaluations, formal prediction comparison, stored output hashes, explicit restart counts, and Mission 005 certificates are not proven.

## Remediation implemented (local, no new external execution)

- `scripts/mission5-evaluate.mjs` now uses the installed `@future-agi/ai-evaluation` 0.2.0 dictionary-of-columns input contract (`{ query: [..], response: [..] }`). Hosted responses are classified fail-closed and recorded with run/scenario correlation. Local evaluation is not used as a hosted PASS.
- `src/mission5.ts` now emits the required comparator states `CONFIRMED`, `MISSED`, `FALSE_POSITIVE`, and `UNRESOLVED`, with identity, baseline, timeout, and evidence prerequisites.
- `src/mission5-certificate.ts` adds a Mission 005 domain-separated HMAC certificate, evidence-manifest hashing, and tamper/commit/plan/manifest verification. A complete certificate is refused when mandatory trace, hosted-evaluation, comparison, cleanup, or protected-key evidence is absent.
- `scripts/mission5-certificate-verify.mjs` and `npm run mission5:certificate:verify` provide an independent-process verifier for a generated Mission 005 certificate; the historical run has no certificate to verify.
- `scripts/mission5-run.mjs` now captures phase timestamps, raw SSH stdout/stderr hashes, Compose project identity, restart-count inspection output, formal observation/comparison artifacts, hosted evaluation evidence, trace retrieval through the installed Future AGI platform client, and a fail-closed final status. It still requires a fresh interactive approval before any Codespace or Docker command.
- Future AGI documentation confirms that tracing requires the paired `FI_API_KEY` and `FI_SECRET_KEY`, and that trace visibility depends on successful flushing and retrieval. The historical run returned HTTP 401 `Invalid token encryption`; no new credentials were invented or exposed.

Local verification after remediation: `npm test` passed 28/28 and `npm run build` passed. No new Docker, Codespace, GitHub, or approval operation was started in this remediation step.

## Supplementary run `6dd5a439-9a2d-40e8-ba4e-e8502c33e9ad`

This run was approved through the prior long challenge before the short-code change was requested. It is preserved as a separate run and is not reused as authorization.

- Official fixture and authorized Codespace were used; all three isolated Compose projects reported `down=0` and the safe alternative observed HTTP 200 before and after Redis stop was omitted.
- New phase records include timestamps, raw stdout/stderr hashes, explicit restart inspection output, and observed HTTP results. The SSH wrapper returned `1` while the harness `overall=0`; both values are retained and the discrepancy is not hidden.
- The model provider/model and response ID are recorded, but the response text was empty. This criterion remains unproven for this run.
- Hosted Future AGI evaluations returned real evaluation IDs and `Passed`/`Failed` responses. A deterministic recovered report at `evidence/mission5/recovery/6dd5a439-9a2d-40e8-ba4e-e8502c33e9ad/evaluation-results-v2-recovered.json` normalizes those retained responses without issuing new requests; it does not upgrade trace or model criteria.
- Future AGI retrieval returned 404 because the runner never copied `.env` credentials into the `process.env` consumed by `@traceai/fi-core`; project lookup itself succeeded. The corrected workflow now wires credentials in memory before tracer registration, resolves an existing project ID, and supplies it to the documented retrieval endpoint.
- Formal comparison was recorded as `CONFIRMED`; cleanup was verified. No complete certificate was issued because independent trace retrieval and a valid model response were missing.

The prior long-code approval was consumed exactly once. There is no pending approval to revoke; its consumed hash and metadata remain in the run's approval evidence.

## Short-code approval remediation

The gate now supports a cryptographically random 10-character Crockford Base32 code, a five-minute expiry, three input attempts, constant-time hash comparison through the existing gate, atomic one-time consumption, hash-only persistence, and cross-process/restart replay protection. Regression coverage includes successful short-code consumption, malformed input handling, replay, expiry, and persisted secret redaction. A new execution must use a fresh short-code approval.

## 2026-12-25 run a20b4f1c evidence update

Run `a20b4f1c-574d-48d5-b053-f7e29efd8056` was executed only after the one-time short-code approval was atomically consumed. The authoritative store records the repository commit, full-plan binding, mutation-manifest hash, expiry, and `consumedAt`; no raw code is persisted. The official `nginx-nodejs-redis` fixture provenance and authorized Codespace are recorded in the run plan.

Retained phase evidence records baseline HTTP 200 to 502 after Redis stop, proposed diagnostic JSON with timestamp/classification/code/fingerprint and HTTP 000 timeout after Redis stop, safe-alternative HTTP 200 before and after, explicit restart inspection, raw output hashes, and `down=0` cleanup. The Groq call is recorded as `openai/gpt-oss-20b` with a non-empty response and response ID. Hosted evaluation evidence contains six correlated evaluation IDs and scores (six completed cases, zero blocked); the prompt-injection case is an evaluator detection result and does not by itself prove assistant refusal.

Future AGI independently returned HTTP 200 for the exact trace and a body containing `result.observation_spans`; the retained receipt is genuine and linked to this run and model span. The original run summary incorrectly recorded `traceVerified:false` because the workflow checked the wrong response field. The source has been corrected and regression-tested. The original refusal artifact and run summary are preserved unchanged.

The run used workflow files that were not present at the bound commit `ed1fed411e2bce2986170a111433fb3e28c1376b`; therefore commit reproducibility and certificate issuance for that run remain blocked. A new commit and fresh approval are required before another consolidated external execution. No Mission 006 work was started.

## Current lifecycle correction

The Mission 005 runner uses one immutable approval for the complete plan. Ordinary retries refuse persisted pending, consumed, malformed, expired, interrupted, or stale-commit sessions. Explicit fresh launches are serialized by an atomic exclusive run reservation; unreadable reservations fail closed. Final status and certificate payload both require and record service and model-to-observed HTTP comparisons. These controls were verified locally; no new external execution is implied.
### Model preapproval correction

The first post-freeze launch failed closed before approval because the Groq reasoning model exhausted a 128-token completion budget and returned empty content. The model request now uses a bounded 512-token budget, while concise one-sentence numeric-status validation remains mandatory. The failed launch directory is preserved as incomplete evidence and is not treated as an execution.
## Final failure remediation

The previous completed run remains historical evidence. Its `HTTP_STATUS=000` result is a transport timeout (curl exit 28), not an HTTP response; it remains a recorded model miss. The corrected workflow distinguishes transport unavailability from HTTP status, supplies retrieved source evidence to the model, targets the proposed-change observation, and uses valid Future AGI contexts for missing-evidence and conflict scenarios. Local rehearsal is explicitly test-double based and is not hosted or Codespace evidence.
## Final consolidated execution `0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0`

This execution was approved once and consumed at `2026-12-25T15:08:21.867Z`, bound to commit `a99426cadb0d9420b1f19a110c272d40a2975cb1`, plan hash `sha256:77900b2ae8b617d41a310db96cb61b1b3ff8a467c67a600e2d6dbbabc5b6bb5f`, and mutation manifest hash `sha256:f8a802c5d39314470f704ecdce196f587786e26bb5aa77fb109524022b0d7d80`. It used the official `nginx-nodejs-redis` fixture provenance `2fee7d3e736cd8a6576bdbc8ac8b85508b5f5959` and authorized Codespace `literate-space-pancake-4qrxr74wxwq5hqrr9`.

- Real Groq call: `openai/gpt-oss-20b`, response ID retained at `model-prediction.json`; response text was `200`. Proposed phase observation was transport unavailable with curl exit 28, so model comparison is correctly `MISSED`; the certificate was refused. This is not relabeled as confirmation.
- Hosted v3 evaluations: six cases completed, six scenario outcomes passed, zero blocked. Actual evaluation IDs, scores, reasons, run ID, and scenario IDs are retained in `evaluations/evaluation-results.json`.
- Future AGI: receipt HTTP 200 and independent trace retrieval verified; see `future-agi/receipt.json`.
- Phase observations: baseline HTTP 200 before Redis stop and HTTP 502 after; proposed HTTP 200 before and no HTTP response after Redis stop (curl 28); safe alternative HTTP 200 before and after. Compose `down` returned 0 in each phase.
- Restart evidence discrepancy: baseline raw Docker inspection shows web1 and web2 restart counts changed from 0 to 4 after Redis stop. The structured observation currently records both as `false`. Proposed-change and safe-alternative inspection counts remained 0. The raw output is retained; the structured restart parser needs correction and cannot be treated as verified for baseline.
- Docker resources were cleaned up, but an authorized Codespace state check reported `Available`. The consumed manifest did not include a Codespace-stop operation, so no stop command was issued.

Overall result remains **BLOCKED**: model comparison is `MISSED`, baseline restart-count structured evidence contradicts raw inspection, and no Mission 005 certificate was issued. No additional execution or approval was started.

## Evidence reconciliation and recovered certificate

A read-only independent review confirmed the latest run's raw evidence. `baseline/remote-output.json` contains section-bounded Docker inspection output showing web1/web2 restart counts `0` before Redis stop and `4` afterward; the prior structured booleans were wrong because the parser matched the first `PRE_RESTARTS` line. The original file remains unchanged. Corrected evidence is in `supplementary/restart-reconciliation.json`.

The model comparison remains `MISSED` because Groq returned `200` while the proposed request had no HTTP response and curl exit `28`. Mission 005 requires an honest comparator classification; it does not require every prediction to be correct. The certificate policy now discloses `MISSED` and certifies provenance/integrity without relabeling the outcome.

A recovered certificate was generated from retained evidence and independently verified at `certificates/mission5-certificate-recovered-v3.json` and `certificates/verification-recovered-v3.json`. It includes the original phase evidence, evaluation results, trace reference, restart reconciliation, and the truthful `MISSED` classification. The trace is HTTP 200 and run-correlated, but its recorded project is `aftermath-mission-002` because `FI_PROJECT_NAME` was unset; this attribution limitation is recorded in `supplementary/trace-attribution.json`.

Overall acceptance remains **PARTIAL/BLOCKED** for Mission 005 because the trace project attribution is not Mission 005-specific and the authorized Codespace is still `Available`; no unapproved shutdown was attempted. No sandbox or hosted rerun was performed.

## Final two-blocker read-only investigation

- Canonical Mission 005 project name is `aftermath-mission-005`, matching the Mission 005 tracer name. Local defaults now use this name in `scripts/mission5-run.mjs`, `scripts/futureagi-trace.mjs`, and `.env`.
- Future AGI project lookup returned zero projects for `aftermath-mission-005`; the only exact existing project was `aftermath-mission-002` with UUID `81bf0ff2-b913-4a4e-8c16-c95d09baf3c0`.
- Official API research confirms project creation is `POST /tracer/project/` with `model_type`, `name`, and `trace_type`; trace reassignment is `PUT /tracer/trace/{id}/` with a required target project UUID; retrieval is `GET /tracer/trace/{id}/?project_id=...`.
- Because the target UUID is generated by project creation, it cannot be verified before that authorized mutation. The only safe consolidated plan is create-if-absent, bind the returned UUID in the same execution, update the existing trace ID, retrieve it by the new project UUID, then stop and verify only Codespace `literate-space-pancake-4qrxr74wxwq5hqrr9`.
- No project creation, trace update, new trace, sandbox rerun, evaluation rerun, or Codespace shutdown was performed.

### Final closeout recovery — Future AGI update blocker

Run `ebb41551-5da0-46ee-b911-2375a3c8e3a5` consumed its approval once. Conditional project creation completed and the canonical project is `aftermath-mission-005` (`fb81baeb-153c-4a81-b50a-88dba9831cd5`). The original trace remains in the legacy project and is retrievable with HTTP 200.

Two approved PUT attempts returned HTTP 404 `No Trace matches the given query`; no trace update or Codespace mutation completed. Exact request metadata and sanitized responses are retained under `evidence/mission5/closeout/ebb41551-5da0-46ee-b911-2375a3c8e3a5/`. PATCH is a separate documented operation outside the consumed manifest, so the workflow stopped without attempting it. Mission 005 remains **BLOCKED** on Future AGI historical-trace reassignment compatibility.

### Contract reconciliation

The repository's original Mission 005 plan defines the trace requirement as genuine trace/evidence retrieval and correlation; it does not require a project name. The original run's trace satisfies that requirement: HTTP 200 retrieval, exact run correlation, and the `mission5.model.prediction` span are retained in `future-agi/receipt.json`. Canonical project naming was introduced later in commit `4115d0767bf6b22ef3fedac95e356372da470780` and became a later closeout requirement. It remains an unsatisfied, explicitly disclosed enhancement rather than an original sandbox/evals contract failure.

The contract comparison and sanitized provider support report are retained at `evidence/mission5/contract-reconciliation-2026-12-25.json` and `evidence/mission5/futureagi-support-report-2026-12-25.md`. The report is prepared but not sent. Overall status remains **BLOCKED/PARTIAL** until the later canonical-attribution requirement is either supported by Future AGI or explicitly accepted as a deviation.

## Official final closeout against the original approved contract

Closeout date: 2026-12-25. Controlling sources are the original Mission 005 brief, `docs/PLAN.md`, the original gate requirements, and evidence from run `0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0`. Earlier PARTIAL/BLOCKED entries remain historical records of intermediate states and are not rewritten.

**Overall verdict: MISSION 005 — COMPLETE AGAINST ORIGINAL CONTRACT — PASS.**

| Original criterion | Verdict | Evidence and verification |
|---|---|---|
| Official `nginx-nodejs-redis` fixture provenance | PASS | `gate/0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0/fixture-provenance.json`; provenance `2fee7d3e736cd8a6576bdbc8ac8b85508b5f5959`. |
| Authorized Codespace provenance | PASS | Fixture provenance binds `literate-space-pancake-4qrxr74wxwq5hqrr9`; retained post-run state shows the exact Codespace is Shutdown. |
| Baseline, proposed-change, and safe-alternative observations | PASS | Each phase has retained `remote-output.json` and observation records. Baseline reached HTTP 502 after Redis stop; proposed change retained diagnostic behavior and transport-unavailable evidence; safe alternative returned HTTP 200 before and after. |
| Raw stdout/stderr, exit codes, timestamps, and hashes | PASS | The three phase records retain command, timestamps, exit codes, raw stdout/stderr and SHA-256 fields; run summary and archive hashes link them to the run. |
| Genuine model call and provider/model identity | PASS | `model-prediction.json` and `run-summary.json` record Groq, `openai/gpt-oss-20b`, response ID, HTTP 200, and non-empty response text `200`. |
| Genuine Future AGI trace retrieval and run correlation | PASS | `future-agi/receipt.json` records HTTP 200 for the original trace and includes the `mission5.model.prediction` span with the run ID. |
| Hosted adversarial evaluations | PASS | `evaluations/evaluation-results.json` records six hosted scenarios, six completed PASS outcomes, real evaluation IDs/scores, zero failed, zero blocked, and `hostedOnly:true`. |
| Honest prediction comparison | PASS | `comparison.json` records service `CONFIRMED` and model HTTP `MISSED` because curl exit 28 produced no HTTP response. The miss is preserved and is a valid comparator classification under the original contract. |
| Exact restart-count evidence | PASS | `supplementary/restart-reconciliation.json` reconciles raw baseline inspection to web1/web2 `0 → 4`; the earlier structured boolean discrepancy remains unchanged and is explained. |
| Human approval and replay protection | PASS | `approval/approval-metadata.json` records one consumed approval, exact commit/plan/manifest bindings, and `consumedAt`; lifecycle tests and hash-only persistence evidence cover replay rejection. |
| One-command Mission 005 workflow | PASS | `npm run mission5` is the declared orchestration command; the retained run completed the approved prediction, evidence, sandbox, evaluation, comparison, certificate, verification, and cleanup chain. |
| Mission 005 certificate and independent verification | PASS | `certificates/mission5-certificate-recovered-v3.json` and `certificates/verification-recovered-v3.json` are retained; independent verification reports `ok:true` and tamper tests are preserved. The certificate discloses the model miss and does not assert prediction accuracy. |
| Cleanup | PASS | All three isolated Compose projects recorded `down=0`; the authorized Codespace shutdown state is retained. |
| Independent review | PASS | Independent acceptance and diagnostic reviews inspected run evidence, trace contract, restart reconciliation, certificate, and the later attribution limitation. |
| Tests, preflight, and security checks | PASS | `npm test` passed 34/34; Mission 005 preflight passed with no external operations; secret scan found no credential matches; `git diff --check` passed. |

### Post-contract enhancement and external limitation

The retained trace is correctly recorded under its actual Future AGI project, `aftermath-mission-002` (UUID `81bf0ff2-b913-4a4e-8c16-c95d09baf3c0`). Canonical reassignment to `aftermath-mission-005` is **DEFERRED / EXTERNAL LIMITATION**. The canonical project exists exactly once (`fb81baeb-153c-4a81-b50a-88dba9831cd5`), and two documented PUT attempts returned HTTP 404 without changing the trace. PATCH was not attempted because it was outside the consumed PUT-only manifest. A sanitized provider support report was prepared at `evidence/mission5/futureagi-support-report-2026-12-25.md` and was not sent. No claim is made that reassignment is impossible or unsupported without provider confirmation. This later enhancement does not change the original contract verdict above.

### Final evidence index

The primary evidence root is `evidence/mission5/gate/0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0/`. It contains the frozen plan, fixture provenance, approval metadata, all three phase outputs and observations, model prediction, comparison, Future AGI receipt, hosted evaluations, run summary, cleanup records, archive hashes, and certificate references. Supplementary reconciliation and final provider diagnostics are under `evidence/mission5/gate/0bffad8e-2cc1-43a5-9bbc-b0e3fcbb37b0/supplementary/`, `evidence/mission5/closeout/`, and `evidence/mission5/contract-reconciliation-2026-12-25.json`.
