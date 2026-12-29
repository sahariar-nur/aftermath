# Mission 006 — second Compose fixture evidence review

**Historical preparation review.** See [fresh runtime verification](MISSION-006-DEMOS.md). This review uses retained AFTERMATH evidence and the authorized read-only local fixture. No fetch, remote repository contact, container startup or Codespace operation occurred in this review. These records do not count as new demonstrations.

## Identity and redistribution

The declared fixture in `scripts/mission6-plan.mjs` matches local origin `ArtemRivnyi/docker-multi-container-demo` and HEAD `58527d51b06e089e398b3a131b097d66f864f9af`. This confirms the local owner namespace only. Live ownership was outside scope. The tracked fixture matches HEAD. Untracked `artifacts/` and `graphify-out/` must stay outside any build or distribution.

The pinned `LICENSE` (Git blob `a7b69ed5525173e17353061063c5c50ac469506f`, lines 1–21) identifies Artem Rivnyi, 2025. Its MIT grant allows modification and redistribution provided copies or substantial portions include the copyright and permission notices. Retain the full license. Third-party packages and container layers require separate notices and license review.

From the AFTERMATH root, these local checks require no fetch.

```powershell
$fixture = 'fixtures/docker-multi-container-demo'
git --no-optional-locks -C $fixture remote get-url origin
git --no-optional-locks -C $fixture rev-parse HEAD
git --no-optional-locks -C $fixture status --porcelain
git -C $fixture ls-tree HEAD LICENSE docker-compose.yml api/Dockerfile api/package.json api/package-lock.json
git -C $fixture diff --exit-code HEAD -- LICENSE docker-compose.yml api
```

The final command returned exit 0. The v3 API lockfile (Git blob `25ff8f6eb53da2afdfd28860e03978fb106e113c`) lists 424 non-root entries with registry.npmjs.org URLs and SHA-512 integrity fields. No tarballs were downloaded or verified. Express resolves to 4.22.1 and Redis to 4.7.1. Of 78 entries without the dev flag, 73 declare MIT, three ISC, one BSD-3-Clause and one Apache-2.0. Package metadata alone cannot establish full distribution compliance.

## Runtime and dependencies

Line references below use the original local files under `artifacts/mission-006/`. SHA-256 values identify the bytes reviewed and do not authenticate their origin.

| Evidence | SHA-256 |
| --- | --- |
| `second-compose/local-audit-final/identity.json` | `fe16db241e07b2576e9c405e3909221787ee165c2e1d46b1766699696489a635` |
| `second-compose/codespace-runtime-20261225.txt` | `a0976055f496fe2a8dd18f669b5da253ae4bed796605592f1157e3158eaa0853` |
| `demos/codespace-three-runs-20261225-v3-direct-api.txt` | `505852ac92f81599d2d2fc4d297bc33b230ba699d858cc529db45d883976888a` |

- Runtime lines 80–81 and 319–320 show Redis and Traefik tags and a resolved Node 20 Bookworm Slim digest. Lines 494–505 show `npm install --production` and **one moderate, two high and one critical** finding. This historical fixture report lacks advisory IDs and a current resolution record. The main project's package audit cannot close it. The logs do not establish a frozen application install or immutable Redis and Traefik inputs.
- Identity lines 12–26 record three services, persistent storage, fixed ports and Docker socket access. Runtime lines 571–592 show wildcard bindings including the original ports alongside the new ports and three HTTP 404 responses. Healthy containers alone did not establish working proxy routing.
- Direct API log lines 80–97 show three historical sequences with HTTP 200, curl timeout 28 while Redis was stopped, and HTTP 200 after restart. The string `000000` represents no usable HTTP response. Each summary reports cleanup exit 0. There is no independent per-run inventory of residual volumes, networks or data in those lines. The log begins with shell environment output. Keep it private and omit environment dumps from future captures.

## Conditions for a new run

1. Resolve the critical report and review image digests and the installed package inventory before runtime. The pinned Dockerfile lines 2–15 use a floating base tag, apt packages and a non-frozen npm install. A separate reviewed build recipe would need frozen inputs. Do not edit the fixture or silently change the reference build.
2. Freeze the reviewed workflow and isolated Compose configuration into the exact approval manifest. The operator must approve it for the current clean commit and named Codespace. A previous receipt or a plan alone cannot authorize execution.
3. Use a standalone reviewed configuration to avoid additive port merges. Validate the rendered configuration before startup. Reject wildcard ports, Docker socket access, insecure dashboard, shared container names or volumes, and missing CPU, memory, PID or time bounds. The original Compose file lines 31–66 specifies fixed names and the Docker provider. Replacing that provider with a static route requires explicit review. Refuse to run if isolation changes the approved workflow without review.
4. Use a unique project and new evidence directory for each run. Record empty initial state, a timestamped prediction before the fault, baseline response, failure observation, recovery response, comparator result, cleanup exit and post-cleanup inventory. Retain failed attempts. Only three fresh consecutive complete passes qualify. A direct API observation cannot establish proxy behavior.
5. Use a synthetic key with `POST /set` and `GET /get/:key` for baseline and recovery, and verify prior keys are absent in each fresh project. The API health route alone does not exercise Redis (`api/server.js`, lines 17–73).

## Production install review, 2026-12-28

A scratch copy of the original package files reproduced 1 critical, 2 high and 1 moderate finding with npm audit --omit=dev. The named packages were body-parser, path-to-regexp, proxy-addr and qs. The original checkout stays unchanged. Do not use that install for the demo.

The separate scripts/mission6-fixture recipe omits development packages and preserves Express 4.22.1 and Redis 4.7.1. The production lock updates body-parser 1.20.4 to 1.20.9, object-inspect 1.13.4 to 1.14.0, path-to-regexp 0.1.12 to 0.1.13, proxy-addr 2.0.7 to 2.0.8, qs 6.14.2 to 6.16.3 via override, side-channel 1.1.0 to 1.1.1 and side-channel-list 1.0.0 to 1.0.1. npm ci --omit=dev --ignore-scripts installed 78 packages with zero reported advisories. The committed lock uses LF normalization. Keep the MIT notice. This result covers the alternate installation only. Container layers remain unaudited.
