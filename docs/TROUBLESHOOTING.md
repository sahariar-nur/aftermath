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
