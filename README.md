# AFTERMATH

**See it break before it breaks.** A service can report healthy while its users wait for a request that never returns. AFTERMATH investigates proposed changes by tracing dependencies, testing a forecast in an isolated sandbox and comparing the result with a safer alternative.

## Run the presentation

After [clean setup](#clean-setup), disconnect from the internet and run one command in the checkout.

```powershell
npm run present
```

Open http://127.0.0.1:4177/. Press **Space** to begin. The guide pauses at both reveals. Press **Space** or **→** to continue, **←** to go back and **R** to reset. **Evidence** opens the recorded probes, trace and scores. **Esc** closes it. Use **Free play** to hold **Execute** for 850 ms with a pointer, touch, Enter or Space. Release early to cancel. Sound starts off. Ctrl+C stops the server.

The 75-second film follows the presenter with eight seconds at each reveal. A live speaker controls both pauses. The local experience uses bundled evidence, a self-hosted font and loopback HTTP. No credentials, container engine or hosted connection are needed for playback.

![Traefik health check compared with the timed-out Redis read](docs/mission-008/conflict.jpg)

[Demo video](docs/mission-008/demo.mp4) · [90-second pitch and judge questions](docs/PITCH.md) · [Verification and reproduction](docs/MISSION-008.md) · [Official rules checklist](docs/TRACK-02.md)

## What AFTERMATH found

| Sandbox | Proposed action | Observation | Decision support |
|---|---|---|---|
| A · Nginx, two web replicas, Redis | Add diagnostics and stop Redis | The model predicted HTTP 200. The request timed out with curl exit 28. | Keep Redis online. Check PONG, then both web replicas, then start Nginx. HTTP 200 before and after. |
| B · Traefik, Node.js API, Redis | Stop Redis during a read test | Run 01 returned health 200 while the read timed out after 3503 ms. After restart the first GET returned 404. | The replay policy recommends blocking the shutdown. A fresh write restored a successful read. |

The original forecast remains **MISSED**. The recommendation is computed from the second sandbox's recorded results. It carries no approval to execute. The two experiments used different systems. Neither establishes a production recovery guarantee.

## Architecture

```mermaid
flowchart LR
  Q[Proposed change] --> G[Dependency graph and cited evidence]
  G --> P[Impact analysis and Groq forecast]
  G --> T[Future AGI trace]
  P --> T
  P --> H[One-use human approval]
  H --> S[Isolated Compose tests]
  S --> C[Compare prediction and observed request]
  E[Future AGI hosted scenario evaluations] --> A[Archived evidence]
  T --> A
  C --> A
  B[Separate Traefik probe logs] --> A
  A --> V[Offline verifiers and pinned projections]
  V --> D[Local presentation and evidence panel]
```

**Stack.** Node.js and TypeScript run the audit and verification code. Docker Compose provided isolated test systems. Groq served the recorded model call. Future AGI captured the trace and evaluated scenarios. Three.js, GLSL and Canvas 2D render the local replay. Chrome automation uses Playwright Core.

### Future AGI and hallucination controls

The archived [trace](docs/mission-008/trace.jpg) contains two graph spans, evidence retrieval, impact analysis, prediction and a nested chat completion. The actual project is `aftermath-mission-002`. The run ID links it to Mission 005. The [six hosted evaluations](docs/mission-008/evaluations.jpg) compared expected responses with scores, including three expected rejections. A previous SDK input error and local fallback obscured hosted failures. The corrected path uses column inputs and counts hosted responses only. [Original audit and closeout](docs/MISSION-005.md)

AFTERMATH checks model claims against cited evidence and measured requests. Missing support stays unresolved. A contradiction stays visible even when other evaluations succeed. The browser verifies both replay digests before enabling controls. A changed recording fails closed. Changes to real systems still require human approval tied to the exact plan.

### Scope and limitations

This is the private **Problem 02** engineering demonstration. The [current event rules](https://spaces.geekroom.co.in/hackathons/future-agi-hacks) assign conversational memory to **Track 02**. Omega Memory, a live unseen-person test and public availability remain missing. This replay accepts no new infrastructure input. The local trace and score screens reproduce checked records, not a live Future AGI UI. Private captures stay outside Git. Mobile checks used Chrome emulation. Buildings are illustrative, with one district grouping the two Nginx web replicas. The clock follows a staged rewind of run 01.

## Requirements

- Node.js 26.13.1 on Windows x64 with local NTFS and built-in experimental node:ffi enabled, or Linux with Node.js 22+, procfs and a single network namespace (Windows tested)
- npm and pnpm 11.25.0
- Chrome for the interactive replay and browser checks

Only for separately authorized external workflows

- Docker Engine and Docker Compose for real Compose execution
- GitHub CLI for the authorized Codespace workflow
- User-provided provider credentials in a local `.env` file only

Copy `.env.example` to `.env` and fill only credentials required for the operation you are explicitly running. Credential values are never printed or committed.

## Clean setup

```powershell
Set-Location D:\AFTERMATH
$env:TEMP = $env:TMP = (New-Item -Force -ItemType Directory test-tmp).FullName
$env:npm_config_cache = "$PWD\npm-cache"
$env:pnpm_config_cache_dir = "$PWD\npm-cache\pnpm"
git clone https://github.com/sahariar-nur/aftermath.git test-tmp/clean-008
Set-Location test-tmp/clean-008
pnpm install --frozen-lockfile --ignore-scripts --store-dir D:/AFTERMATH/.pnpm-store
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
