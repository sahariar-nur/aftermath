# AFTERMATH

AFTERMATH is an evidence-driven audit and sandbox workflow.

## See it break before it breaks

After [clean setup](#clean-setup), run `npm run experience` and open http://127.0.0.1:4177/. Hold **Execute** to replay a recorded Redis outage. Watch the request path rewind, then inspect the evidence for recovery after a fresh write. The local replay needs no credentials, Docker or cloud services. [Mission 007](docs/MISSION-007.md) covers controls, provenance and browser checks.

## Requirements

- Node.js 26.13.1 on Windows x64 with local NTFS and built-in experimental node:ffi enabled, or Linux with Node.js 22+, procfs and a single network namespace (Windows tested)
- npm and pnpm 11.25.0
- Docker Engine and Docker Compose for real Compose execution
- GitHub CLI for the authorized Codespace workflow
- User-provided provider credentials in a local `.env` file only

Copy `.env.example` to `.env` and fill only credentials required for the operation you are explicitly running. Credential values are never printed or committed.

## Clean setup

```powershell
Set-Location D:\AFTERMATH
$env:TEMP = $env:TMP = (New-Item -Force -ItemType Directory test-tmp).FullName
$env:npm_config_cache = "$PWD\npm-cache"
git clone https://github.com/sahariar-nur/aftermath.git test-tmp/clean-006
Set-Location test-tmp/clean-006
pnpm install --frozen-lockfile --ignore-scripts --store-dir .pnpm-store
npm run build
npm test
```

## Preflight

See docs/TROUBLESHOOTING.md for the separate private prerequisites. Run the Mission 006 preflight before any external operation:

```powershell
npm run mission6:preflight
```

It reports safe statuses for credentials, GitHub CLI authentication, the authorized repository and Codespace, Docker readiness, disk space, and required local fixtures.

## Existing Mission 005 commands

```powershell
npm run mission5:preflight
npm run mission5:certificate:verify
```

Mission 005 evidence is historical and immutable. Do not rerun it as part of Mission 006.

## Mission 006 second Compose fixture

The pinned local fixture is `fixtures/docker-multi-container-demo`, licensed MIT at commit `58527d51b06e089e398b3a131b097d66f864f9af`. Inspect its identity without starting services:

```powershell
npm run mission6:compose-audit
```

See [Mission 006](docs/MISSION-006.md) and [staging and recovery](docs/TROUBLESHOOTING.md). Real Compose execution requires the approved isolated override, the authorized Codespace, and one valid human approval bound to the complete Mission 006 plan.
