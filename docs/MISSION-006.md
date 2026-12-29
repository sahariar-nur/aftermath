# Mission 006 — Core Audit, Security Hardening & Reliability

## Scope

Mission 006 only. Mission 005 remains closed and historical. Mission 007 is not started. External operations remain approval-gated.

## Initial findings and fixes

- The Mission 005 model miss is preserved: Groq predicted HTTP 200 from source evidence, while the proposed request captured no HTTP response with curl exit 28. The earlier Nginx entry preceded the final probe. Its status cannot be attributed to that request.
- `executeAllowlistedCommand` previously accepted `bash -c`, allowing arbitrary shell execution. The allowlist now rejects shell interpreters and inline scripting.
- Output capture previously truncated bytes while reporting completion. It now records truncation flags and marks evidence incomplete.
- Sandbox copying now checks real paths for source and destination containment and rejects destination symlink escapes.
- Nested sensitive metadata could reach Mission 3 traces. Recursive sensitive-key and secret-shaped value checks now fail closed.
- The repository had no README or Mission 006 preflight. Both are now present.

## Second Compose project

The independent local fixture is `fixtures/docker-multi-container-demo`, remote provenance `https://github.com/ArtemRivnyi/docker-multi-container-demo.git`, MIT license, pinned commit `58527d51b06e089e398b3a131b097d66f864f9af`. It has three API replicas, Redis persistence, Traefik, health checks, and restart policies. Its fixed host ports and read-only Docker socket require an isolated reviewed override; the upstream source is not modified.

## Current verification — 2026-12-29

This checkpoint supersedes the earlier preparation matrix and partial reviews. The execution log and Git history retain their chronology. Private captures below are under artifacts/mission-006/8d8c8f1a-ef4d-45fc-8c41-be930c6c67fe/.

| Check | Result | Evidence |
|---|---|---|
| Mission 005 | MISSED preserved | [Replay and source context](MISSION-006-PREDICTION.md), replay.json |
| Compose | Three fresh deterministic runs passed | [Verified hashes, timings and caveats](MISSION-006-DEMOS.md), runtime2.log |
| Local setup | Windows x64 Node 26.13.1, pnpm 11.25.0 | full-1.log and full-2.log each report 75 passed, zero skipped |
| Preflight | Docker and Compose unavailable locally, verified on the approved Codespace | preflight.json, identity.json, runtime2.log and shutdown.json |
| Dependencies | Zero listed advisories in both reviewed installations | audit.json, fixture-audit.json and [fixture notes](MISSION-006-FIXTURE.md) |
| Approval and storage | Local regression suite passed | [Recovery](MISSION-006-RECOVERY.md), test/lock-recovery.test.js, test/push-integrity.test.js, test/mission6-execution.test.js |

## Review disposition

The first approval recovery test exposed an invalid completed receipt. Subsequent review found resume integrity, lock retirement, directory ownership, small-chunk capture and staging concerns. The final review additionally requested matching push-store write and read bounds. The current checks cover all these cases. Publication rechecks the consumed record, receipt, identity, expiry, commit and ancestry under one local lock. The execution CLI compares the complete reviewed manifest, then a single claim exports six immutable inputs with checksums. See [operator procedure](TROUBLESHOOTING.md).

The evaluator uses an explicit Zod 4.6.7 override outside its declared range. Both offline tests exercised the installed package and four templates using a synthetic transport. Live provider compatibility remains unmeasured. No historical predictions or timestamps were replaced.

## Boundaries

Use a trusted local account and single host. The kernel lock is scoped to a Windows pipe or shared Linux network namespace. Linux application storage was not exercised in this Windows verification. The Codespace ran only the isolated Compose workload. No general archive extraction is required. File readers cap individual files at 16 MiB. The copy budget is 64 MiB, 4096 entries and depth 32. Tests cover process termination, not power-loss durability. Image tags may change. Check the recorded digests before attributing future results to the same images.

The three original detailed logs were absent after Codespace restart. The approved replacement sequence is the only sequence counted here. The exact final commit, fresh clone outcome and synchronized SHA are verified outside the commit by the release operator. Never infer synchronization from these notes.
