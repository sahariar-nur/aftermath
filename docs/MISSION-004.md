# Mission 004 — Hallucination Guard + Human Approval

## Scope

Mission 004 adds deterministic evidence verification, an untrusted repository-content boundary, one-time human approval at the mutation boundary, structured refusals, and HMAC-backed decision certificates. Mission 005 is not started.

## Deterministic evidence verification

`src/mission4.ts` records repository identity, commit, relative file path, line range, exact excerpt, source and excerpt SHA-256 hashes, timestamps, verification status, and structured `facts`. `verifyEvidenceBundle` re-reads the current workspace under an explicit root, rejects lexical and symlink path escape, recomputes hashes, checks the commit binding, rejects unknown IDs, duplicate IDs, unsupported values, stale records, malformed and unknown fields, and contradictory cited facts. Natural-language entailment is not inferred; claims must name a structured fact key and exact value.

## Untrusted content

`wrapUntrustedContent` marks repository and external text as `trust: untrusted`. Instruction-like text is detected for visibility, but it has no authority and `canAuthorizeMutation` always returns false. Application instructions and human approval remain separate from retrieved content.

## Human approval and mutation boundary

`HumanApprovalService` is the privileged human-only issuance surface and requires a caller-supplied trusted authentication adapter before issuing an approval. It creates a 256-bit random token, persists only its SHA-256 hash, and binds the approval to canonical plan, repository commit, mutation-manifest, expiry, and an approver identity reference. `AuthorizedMutationGate` validates all bindings immediately before the operation, consumes the token atomically before calling the exact manifest-bound operation, and rejects missing, invalid, expired, mismatched, replayed, and concurrently reused tokens. The file lock is process-local; a multi-process deployment must use a transactional database or equivalent shared lock.

## Certificates

`createDecisionCertificate` uses canonical sorted JSON, the domain `AFTERMATH-MISSION-004-CERTIFICATE-V1`, a SHA-256 current hash, an HMAC-SHA256 signature, a protected trust-anchor ID, and a previous-certificate hash. Certificates contain no raw approval tokens or credentials. They carry the structured claim payload alongside claim IDs, so `verifyDecisionCertificate` validates nested schema, hash, signature, trust anchor, repository/commit bindings, and the exact evidence-to-claim relationships. Source-backed verification additionally requires the caller to provide the repository root, expected repository, and expected commit; otherwise only signed structure and integrity are checked. `verifyCertificateChain` validates ordering and previous-hash links. HMAC detects edits without the protected key; a hash chain alone cannot protect against an attacker who can replace both the chain and its trust anchor.

## Verification command

```powershell
$env:AFTERMATH_CERT_HMAC_KEY = '<protected test key>'
$env:AFTERMATH_CERT_TRUST_ANCHOR = 'mission4-test-anchor'
npm run certificate:verify -- --file <certificate> --repo <repository> --commit <commit> --root <workspace>
```

The command prints a structured `PASS` or `FAIL` result and returns non-zero on missing keys, malformed certificates, tampering, stale evidence, or binding errors. The key is read only from the environment and is never printed.

Captured verification examples are in `evidence/mission4/`: the genuine certificate returned `status: PASS` with exit `0`; after changing `decisionId`, the verifier returned `status: FAIL` with `certificate hash mismatch` and `certificate signature mismatch`, exit `1`.

## Tests

`test/mission4.test.js` covers fabricated IDs, missing citations, wrong paths and lines, excerpt/hash tampering, stale commits, unsupported and contradictory facts, prompt injection, unauthorized mutation state preservation, agent self-issuance, expiry, plan/commit/manifest mismatch, replay, concurrent replay, consumed tokens after failure, valid exact mutation, certificate tampering, broken/reordered/deleted chains, missing anchors, stale commits, and CLI exit status.
