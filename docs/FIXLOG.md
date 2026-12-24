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
