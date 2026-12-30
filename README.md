# AFTERMATH

**See it break before it breaks.** A service can report healthy while its users wait for a request that never returns. AFTERMATH investigates proposed changes by tracing dependencies, testing a forecast in an isolated sandbox and comparing the result with a safer alternative.

## SoloForge · Future AGI Hacks · Problem 02 · Track 05

**Should the on-call engineer restart Redis to raise its memory limit?** In our disposable Compose stack, both methods reached 27 MiB. After restart the health endpoint returned 200 and the synthetic key returned 404. Changing the limit in place kept the value in all three sampled reads. Groq predicted **UNSAFE** in both completed comparisons. The older Mission 005 forecast remains **MISSED**.

[108-second demo](docs/track05/demo.mp4) · [Trace and evaluations](docs/track05/08-trace-evals.png) · [Evidence](docs/track05/runs.json) · [Submission draft and limits](docs/TRACK-05.md) · [Environment contract](arena/README.md)

![A blocked restart and an alternative with verified reads](docs/track05/04-decision.png)

```mermaid
flowchart LR
  J[Judge selects 17 to 32 MiB] --> H[One-use terminal approval]
  H --> A[Read route and service configuration]
  A --> F[Record Groq forecast]
  F --> C[Disposable Compose comparison]
  C --> V[Check HTTP, Redis and ALK equality]
  V --> R[Block, recommend or report unknown]
  R --> T[Future AGI trace and groundedness scores]
  P[Isolated recovery policy] --> M[Allowlisted repairs]
  M --> V
```

The [clean setup](#clean-setup) runs the project, arena and receipt tests without cloud credentials. A fresh clone can also run the [offline presentation](#run-the-presentation). Live comparisons and tournaments require the private operator.

The **private operator** runs from the authorized Windows checkout at `D:\AFTERMATH` with GitHub CLI at `tools/gh/bin/gh.exe`, its existing SSH identity, the named Codespace and an interactive terminal. No production command exists. Only the operator needs the credentials in [arena setup](arena/README.md).

- `npm run arena` scores six policies over easy, medium and hard tasks. The repair policy scored 3/3. No-op and four invalid-action controls each scored 0/3. The controls request forbidden moves symbolically. The isolated policy cannot submit a reward.
- `npm run live` serves http://127.0.0.1:4185/. Select a target and press **Test change**. Review the plan and approve in the terminal. Open **See evidence** after shutdown and use **Reset** to clear the view. No browser request grants approval.
- `npm run advise -- 23` performs the same comparison without a browser. A new run uses a new plan, identifier and random value.

The agent checks the committed service definitions, records its forecast before testing both paths and verifies the actual key through the proxy and directly in Redis. A contradiction can block the change. Insufficient evidence yields unknown. The [TypeScript Agent Learning Kit](https://docs.futureagi.com/docs/agent-learning-kit/evals) evaluates exact matches. TraceAI and hosted evaluations provide independent records. An invalid ALK option initially looked like a failed agent. [The regression check](arena/reward.test.mjs) now rejects that score.

The existing [devcontainer](.devcontainer/devcontainer.json) defines a Node 22 Linux workspace with Docker-in-Docker. It does not provision the private operator, credentials or SSH identity. See [the submission notes](docs/TRACK-05.md) for reproducibility, pre-15-December evidence and limits.

## Run the presentation

This section covers the earlier **offline replay**. The historical checklist and pitch linked below predate Track 05.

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

The historical replay accepts no new infrastructure input. Its trace and score screens reproduce recorded observations. Chrome emulation supplied mobile checks. Buildings are illustrative, with one district grouping the two Nginx web replicas. The current entry is Track 05.

## Requirements

- Node.js 26.13.1 on Windows x64 with local NTFS and built-in experimental node:ffi enabled, or Linux with Node.js 22+, procfs and a single network namespace (Windows tested)
- npm and pnpm 11.25.0
- Chrome for the interactive replay and browser checks

Only for separately authorized external workflows

- Docker Engine and Docker Compose for real Compose execution
- GitHub CLI for the authorized Codespace workflow
- User-provided provider credentials in a local `.env` file only

For authorized live runs only, copy `.env.example` to `.env` and fill the required settings. Keep this file out of Git.

## Clean setup

On Windows with Git, Node and pnpm installed, start in a writable parent directory. The clone step requires repository access while the project is private. Use a new destination. If you already have a clean Git clone, start inside it at the TEMP line. The tests read committed files with Git, so a ZIP without Git history is insufficient.

```powershell
git clone https://github.com/sahariar-nur/aftermath.git clean-aftermath
Set-Location clean-aftermath
$env:TEMP = $env:TMP = (New-Item -Force -ItemType Directory test-tmp).FullName
$env:npm_config_cache = "$PWD\npm-cache"
$env:pnpm_config_cache_dir = "$PWD\npm-cache\pnpm"
pnpm install --frozen-lockfile --ignore-scripts --store-dir "$PWD\.pnpm-store"
npm ci --prefix arena --ignore-scripts --no-audit --no-fund
npm test
npm test --prefix arena
node --test scripts/track05-*.test.mjs
```

`npm test` builds the TypeScript output first. Run all three suites and check for zero failures and skips. With dependencies installed, `npm run present` serves the recorded presentation on loopback. It does not contact the operator. A separate clone does not inherit the private checkout's credentials or permission to start a Codespace.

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
