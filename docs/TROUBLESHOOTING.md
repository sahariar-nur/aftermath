# Mission 006 Troubleshooting

This guide records verified issues from Missions 005 and 006. It preserves historical results and does not turn a local rehearsal into hosted evidence.

## Future AGI authentication

- **Symptom:** HTTP 401 `Invalid token encryption` or an empty trace lookup.
- **Verified cause:** the tracer process did not receive paired `FI_API_KEY` and `FI_SECRET_KEY` values in its in-memory environment.
- **Recovery:** load local `.env` values into the child process environment, flush the trace, and independently retrieve the exact trace ID.
- **Never:** print credentials, copy them into evidence, or substitute a locally generated trace ID.

## Empty or truncated model response

Require non-empty concise `message.content`, reject `finish_reason=length`, and preserve the failed run as evidence.

## HTTP 000 and curl exit 28

`HTTP_STATUS=000` with curl exit 28 means the client received no HTTP response before timeout. It is not HTTP 503. Preserve the transport observation and classify the prediction honestly.

## Evaluation failures

HTTP 400, 401, timeout, blocked request, null score, and malformed response remain hosted failures. Validate the installed SDK schema; local fallback cannot become hosted PASS.

## Restart-count discrepancy

Parse bounded `PRE_RESTARTS` and `POST_RESTARTS` sections, retain raw output, and create a supplementary reconciliation artifact when structured facts disagree.

## Approval delivery and replay

Inspect durable hash-only metadata. Consumed approvals resume only for their immutable plan; invalid, expired, or replayed approvals fail closed. Never log raw codes or use chat approval.

## Codespace and Docker readiness

Run the read-only preflight, verify the exact authorized Codespace, and request one approval for the complete remote plan. Do not start another Codespace.

## Historical trace reassignment HTTP 404

The original Mission 005 trace remains accepted under `aftermath-mission-002`. Two documented PUT attempts returned HTTP 404; PATCH was not attempted under the consumed manifest. Do not alter the original trace or claim a provider limitation without confirmation.

## Security and evidence failures

Path traversal, symlink escapes, shell interpreters, inline scripting, output overflow, stale evidence, certificate tampering, and nested secret-shaped metadata must fail closed. Diagnostics may include classification, timestamp, exit code, and bounded fingerprints without credentials, headers, tokens, or raw secret-bearing messages.

## Push-only approval schema mismatch

- **Symptom:** Passing a `kind: push-only` plan to `mission6:approve` previously produced an execution-shaped request with missing fields.
- **Verified cause:** The generic CLI had no plan discriminator and derived its manifest from execution-only fields.
- **Recovery:** Use `npm run mission6:push-approve -- --plan <new-push-plan.json>` and the dedicated `mission6:push-execute` command. Generate a new plan after every code commit. The old frozen plan remains historical evidence.
- **Verification:** `validateMission6PushPlan` checks exact repository identity, `origin`, `main`, commit, expected previous remote SHA, exact non-force refspec, and plan hash. `verifyMission6PushReceipt` checks receipt integrity.
- **Never:** pass push plans to generic Mission 006 approval, fabricate execution fields, use a force refspec, or resume when remote differs from both approved SHAs.

## Push interruption and reconciliation

- **Symptom:** A push process exits after approval consumption or before writing its completion receipt.
- **Diagnosis:** Run `git ls-remote origin refs/heads/main` and compare only with the approved commit and expected previous SHA.
- **Recovery:** If remote equals the target, record completion after independent verification. If it equals the expected previous SHA, resume only with an unexpired pending record and matching receipt. Use npm run mission6:push-execute -- --plan <file> --approval-id <id>. A new plan and interactive approval are required after expiry. If it differs from both, stop and create a new plan; never overwrite remote work.
- **Never:** replay a consumed approval blindly or use `--force` / `--force-with-lease`.

## Artifact TOCTOU and stale approval locks

- **Symptom:** concurrent artifact generation reports `EEXIST`, or an approval store contains a lock directory after a crash.
- **Diagnosis:** inspect only the bounded artifact directory and lock `owner.json`; do not follow links or treat a PID alone as ownership proof.
- **Recovery:** Stop all old writers before upgrading. Modern locks are OS-owned and released on process exit. A legacy marker must be aged and empty or have a verifiably stale owner. Leave unknown contents or live owners intact. Use one host, local disk and one network namespace.
- **Verification:** run `npm test` and inspect Mission 006 security remediation evidence.
- **Never:** delete a live lock, overwrite an existing artifact, follow a destination symlink, or weaken exclusive creation.

### Windows filesystem closure and remaining limits

Windows writes use held directory handles and `CreateFileW` reparse protections. If a secure operation fails after a directory move, preserve the failure and retry from the authorized root. Do not replace the adapter with path checks alone. The current adapter also bounds reads and verifies the opened file identity.

### Mission 006 clean verification and approved runtime

Use README clean setup with an unused path. Run pnpm audit and npm test. Expect zero listed advisories and all tests passing. Windows needs symlink permission. Tests need no copied secrets. For operational preflight provide the approved local fixture, bundled tools/gh/bin/gh.exe, existing GitHub authentication and .env locally. No credentials or private evidence belong in a clone. The replay command node scripts/mission6-replay.mjs requires the retained private gate files and refuses hash changes.

Run npm run mission6:compose-audit then npm run mission6:preflight. Expect READ_ONLY_IDENTITY and check each preflight entry. A missing local daemon requires the approved Codespace. Never start the original Compose file. Generate a fresh npm run mission6:plan, verify its commit, hash and full operation list, then run npm run mission6:approve -- --plan <exact-file> and enter the human challenge. Require APPROVED_PENDING_EXECUTION for that exact plan once. Run node scripts/mission6-claim.mjs <run-uuid> once from the verified local commit and require EXECUTION_CLAIMED before starting the Codespace. Preserve receipts and failed attempts.

The shell runner is a trusted operator tool. The local CLI enforces approval. Use only the successful claim output under artifacts/mission-006/<run-uuid>/staging. The claim reads the two fixture files from the authorized local pin and four files from the approved AFTERMATH commit. If preparation fails, preserve the claim and create a fresh plan. Transfer that directory alone to an empty plan-owned directory outside the backing repository. Verify the exact Codespace name through GitHub metadata and set CODESPACE_NAME to that verified value when SSH omits it. Check docker version and docker compose version. Compare the manifest to the local copy over the authenticated channel. Assign RUN_ID to the approved UUID.

```bash
sha256sum -c inputs.sha256 && bash scripts/mission6-demo.sh "$RUN_ID" 662d41d64b4651c2bcc856511e626f7c0f1bc13ff40450dd7ca98c8452de0a18
```

Require three distinct logs with successful baseline and recovery reads, timeout during Redis interruption, comparison=CONFIRMED, residual_resources=0 and final cleanup_exit=0. Preserve logs before cleanup. If interrupted inspect only the recorded Compose project. From its m6-UUID directory with M6_IMAGE set to aftermath-m6:UUID run docker compose --env-file /dev/null -f isolated.yml -p PROJECT down -v for the exact owned project only. Verify no matching resources remain. Never combine partial runs. Respect the plan retry and timeout bounds. Verify shutdown using the named Codespace metadata.
