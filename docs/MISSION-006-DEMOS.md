# Three recorded Compose outages

The [historical replay](../web/replay.json) covers three consecutive trials on 29 December 2026 from commit `b14f9210bafe140dbc7ae0b05483a535ab53bae4`. Each trial used a separate project. The original, earlier attempt lacked detailed logs and is excluded. No hosted forecast was made in this sequence.

## Capture hashes

| Start UTC | Log file | SHA-256 | Outage GET elapsed |
|---|---|---|---:|
| 04:43:22 | `m6-aaa2d297-3cab-4498-8c5a-c48cb5dd84e0.log` | `7fff2b8376528ca3a6b308a8b023e1f8b594338a01915669356374ddec51f01b` | 3503 ms |
| 04:43:52 | `m6-8cb0c471-ed68-4c4f-acdd-b1527fdca053.log` | `2b3e09f882b9f3ecaa014b8be5b72e7a487df85d2e4651402a0095f409bbf681` | 3503 ms |
| 04:44:21 | `m6-f23b805e-cc71-45d2-b8e7-18e949148da1.log` | `a2eb611a93864648fff51c2f7356107e109d6b34773207d165746ac7d2832efb` | 3502 ms |

The [replay test](../test/mission7-data.test.js) checks these identifiers and digests against the published projection. The original private logs are necessary to recompute the raw file digests. A checkout can verify the projection and its relationship to this table.

## What changed

1. Each baseline returned a healthy API, an absent key (404), a successful write and a matching GET (200).
2. While Redis was stopped, the health endpoint still returned 200. The dependent GET timed out without an HTTP status.
3. After Redis restarted, the original key was absent. A new write and matching GET succeeded. The run demonstrated restored functionality with volatile storage. It did not establish persistence.
4. Each project reported zero residual resources on cleanup. The checks covered resources identified by project label.

The [runner](../scripts/mission6-demo.sh) used static Traefik routing, an internal network and resource limits. One startup sample per service cannot establish peak usage. The [API and license](MISSION-006-FIXTURE.md) came from the pinned fixture. The reviewed production lock SHA-256 was `662d41d64b4651c2bcc856511e626f7c0f1bc13ff40450dd7ca98c8452de0a18`. Future runs must compare image digests because tags can change.

The [earlier forecast miss](MISSION-005.md) involved a different fixture and remains a separate result.
