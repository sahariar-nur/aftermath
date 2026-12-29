# Mission 006 — independent review of three Compose demonstrations

**PASS for the three consecutive deterministic demonstrations on 2026-12-29.** The original run `067ef6be-6e09-4b58-b66c-29d46b76f319` retained its summary but its detailed logs were unavailable. Its summary SHA-256 matches the recovery plan. Only the fresh sequence below counts. No hosted model was called. The Mission 005 HTTP prediction remains MISSED.

## Evidence chain

All filenames below are relative to the private local directory `artifacts/mission-006/8d8c8f1a-ef4d-45fc-8c41-be930c6c67fe/`. The recovery plan (lines 1–14) binds commit `b14f9210bafe140dbc7ae0b05483a535ab53bae4` and allows one replacement sequence. The first SSH attempt produced an empty `runtime.log` and contributes no results. The second captured Docker 29.9.2-2, Compose v5.6.1, checked inputs, all three log digests, removal of the temporary API image and `cleanup_exit=0` in `runtime2.log` lines 1–20. The named Codespace is recorded as Shutdown in `shutdown.json`.

I decoded the four embedded files from `runtime2.log`, checked the three raw logs against their recorded SHA-256 digests and checked the staged source bytes against the pinned Git blobs. The project IDs are unique, the recorded start times increase, and each recovery timestamp precedes the next project start.

| Start UTC | Log file | SHA-256 | Outage GET elapsed |
|---|---|---|---:|
| 04:43:22 | `m6-aaa2d297-3cab-4498-8c5a-c48cb5dd84e0.log` | `7fff2b8376528ca3a6b308a8b023e1f8b594338a01915669356374ddec51f01b` | 3503 ms |
| 04:43:52 | `m6-8cb0c471-ed68-4c4f-acdd-b1527fdca053.log` | `2b3e09f882b9f3ecaa014b8be5b72e7a487df85d2e4651402a0095f409bbf681` | 3503 ms |
| 04:44:21 | `m6-f23b805e-cc71-45d2-b8e7-18e949148da1.log` | `a2eb611a93864648fff51c2f7356107e109d6b34773207d165746ac7d2832efb` | 3502 ms |

Recheck the extracted files against the table from the repository root.

```powershell
$root = 'artifacts/mission-006/8d8c8f1a-ef4d-45fc-8c41-be930c6c67fe'
Get-ChildItem -LiteralPath $root -Filter 'm6-*.log' | Get-FileHash -Algorithm SHA256
Get-ChildItem -LiteralPath $root -Filter 'm6-*.log' | Select-String -Pattern '^prediction=', '^\{"phase"', '^run='
```

## What each 160-line log establishes

- Lines 1–2 record the UTC start and expected outcome before the first request. Lines 31–33 show identical Redis, Traefik and API digests across all three runs.
- Lines 42–45 show a healthy API, absent key (404), successful write and a GET returning the project-specific baseline value. Lines 51–53 show Redis exited cleanly, health still 200 and the dependent GET timing out. The timeout has no HTTP status. Client reconnection errors coincide with the planned interruption.
- Lines 56–59 show health 200, a new empty-key check (404), a successful write and GET 200 with the project-specific recovery value. Redis was ephemeral. Recovery establishes restored functionality without persistence of the original value.
- Lines 150–160 show container and network removal, CONFIRMED and zero residual project resources. The runner checks Docker containers, networks and volumes by project label before and after each run and Redis database size before baseline (`scripts/mission6-demo.sh` at the approved commit, lines 118–126 and 142–174). Empty inventories are enforced through exit status. No raw inventory of the entire host was collected.

## Bounds and limitations

The staged `server.js` and `redis-client.js` match fixture commit `58527d51b06e089e398b3a131b097d66f864f9af`. The license, reviewed production package files and runner match the approved AFTERMATH commit. The production lock SHA-256 is `662d41d64b4651c2bcc856511e626f7c0f1bc13ff40450dd7ca98c8452de0a18`. See [fixture provenance](MISSION-006-FIXTURE.md) for the dependency differences.

The runner uses an internal network, static Traefik routing, read-only root filesystems and no published host ports or Docker socket mount. It configures 0.5 CPU, 192 MiB and 64 PIDs per service (lines 45–80). Each log has one startup sample per container (lines 35–37). Across nine samples the highest readings were 107.2 MiB, 11 PIDs and 3.70% CPU. These samples cannot establish peak usage over time. Redis warned twice per run about host memory overcommit. No host setting was changed. The workflow disables persistent saves and does not test replication or sustained memory pressure. The runtime image tags can move, so future runs must record and compare digests.
