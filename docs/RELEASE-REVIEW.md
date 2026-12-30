# Release review

History is retained by choice. The internal material below was removed from the current checkout or summarized. Anyone who receives full Git history can recover earlier versions, including the tree at `ee4f859`.

| Material | Exposure and remaining risk |
|---|---|
| Git authors, committers, branch history and timestamps from `85b7a4b` onward | Attribution and time-zone correlation. The project alias and local email are metadata. The owner account is still identifiable. Dates are preserved, not independently attested. |
| Operator notes including the previous `docs/PROGRESS.md`, `docs/FIXLOG.md`, environment baseline, older mission logs and workspace guards | Reveal the former Codespace name, development paths, host inventory, operational procedures and run timing. Useful for impersonation or correlation. The name alone grants no login. The current private operator checks a fixed digest. |
| Previous `evidence/` tree and historical trace and evaluation receipts | Logs, errors, synthetic inputs, execution plans and service identifiers can link activities across systems. Some run IDs, receipt digests and the historical trace project remain in the current replay and tests for verification. They should not be treated as access controls. |
| Earlier `docs/mission-008/` gallery, current `docs/track05/` media and replays | Visible text or media metadata may disclose environment details. Text scans cannot clear every frame. |
| Retained licenses, fixture lineage, repository identity and operator restrictions | Names, paths and upstream attribution remain where required for attribution or policy enforcement. |

Run `node scripts/track05-privacy.mjs` locally to inspect reachable Git objects without printing matched values. This is a heuristic check. It excludes unreachable objects, remote-only refs, service logs and untracked material. Keep local credentials and per-run artifacts out of Git. Review historical media and raw evidence before any public release. No approval to publish is implied.
