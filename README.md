# AFTERMATH

AFTERMATH is an evidence-driven audit and sandbox workflow. Mission 005 is closed. Mission 006 covers core audit, security hardening, reliability, and reproducibility.

## Requirements

- Node.js 22 or newer
- npm
- Docker Engine and Docker Compose for real Compose execution
- GitHub CLI for the authorized Codespace workflow
- User-provided provider credentials in a local `.env` file only

Copy `.env.example` to `.env` and fill only credentials required for the operation you are explicitly running. Credential values are never printed or committed.

## Clean setup

```powershell
git clone https://github.com/sahariar-nur/aftermath.git
Set-Location aftermath
Copy-Item .env.example .env
npm install --ignore-scripts
npm run build
npm test
```

## Preflight

Run the read-only Mission 006 preflight before any external operation:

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

Real Compose execution requires the approved isolated override, the authorized Codespace, and one valid human approval bound to the complete Mission 006 plan.
