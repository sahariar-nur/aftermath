# SoloForge · AFTERMATH

Private submission draft for **Future AGI Hacks, Problem 02, Engineering at enterprise scale** and **Track 05, Best RL environment**. The [participant guide](https://spaces.geekroom.co.in/images/programs/future-agi-hacks/participant-guide.pdf) describes the engineering problem on page 2, the policy test on page 5, bonus evidence on page 6 and submission rules on page 8. This document supersedes the earlier track selection for the competition build.

## Form text

**Problem.** An on-call engineer wants to raise a Redis memory limit. A restarted service can return a healthy status after losing the very data the change must preserve. How can a team test that decision safely and teach agents to check the outcome?

**Solution.** AFTERMATH follows the real proxy, API and Redis dependencies. It records a model prediction, then compares two ways to reach the requested limit in a disposable system. The judge can change the target. Both 23 and 27 MiB runs reached the requested limit. Restart lost the key. The in-place operation preserved it. The recommendation covers the sampled window and the temporary runtime setting only.

**Practice environment.** A separate recovery task injects one, two or three service faults. Isolated policies inspect the same state per level, then propose ordered repairs. Only the operator can run approved moves. The external scorer uses a different random key and value per episode. It checks HTTP, Redis and Agent Learning Kit exact equality. The repair policy scored three points. Five controls scored zero each. Four controls request forbidden moves, including claiming a healthy result and deleting the key. These are symbolic action tests. The harness accepts neither arbitrary third-party code nor an agent-supplied score. No RL training claim is made.

**Stack.** TypeScript and Node.js, Docker Compose, Traefik, Express, Redis, Groq, Agent Learning Kit, TraceAI, hosted Future AGI evaluations, Three.js and HTML. The API is adapted from the [MIT fixture](MISSION-006-FIXTURE.md) at `58527d51b06e089e398b3a131b097d66f864f9af`. Its [license](../arena/api/LICENSE) is retained. Tests use a restricted deployment with a patched dependency lock. No upstream checkout is required.

**How we avoid hallucination.** The operator records the source lines, file hashes, plan and model answer before testing. Neither the model nor a policy awards itself points. The original value must survive an HTTP read and an independent Redis read. A healthy endpoint alone cannot verify preservation. The agent refuses unsupported targets and reports unknown for missing evidence. Human approval is tied to the exact commit and plan. No recommendation deploys anything.

**Before 15 December.** No original AFTERMATH implementation is evidenced before 15 December 2026 at 00:00 IST. No reachable Git author or committer date precedes that cutoff. The root commit `85b7a4b` is dated 25 December IST. [Mission 001](mission-001.md) records a 24 December research check. Neither record rules out uncommitted work, previous private prototypes or work outside this repository. Those remain unknown pending confirmation.

The bundled third-party notices predate the cutoff. The [Space Grotesk font notice](../web/SPACE-GROTESK-LICENSE.txt) is dated 2020 and both [fixture](../scripts/mission6-fixture/LICENSE) and [API](../arena/api/LICENSE) carry the same 2025 MIT notice. These establish prior third-party attribution, not a date for the local integration or an independent timestamp for every file.

## What a judge can verify

| Item | Record | Limit |
|---|---|---|
| Feasibility | `5421aba` · ALK 0.4.1, HTTP 404 to 200 and independent value match | Isolated services |
| Recovery | `6054e7f` · 18 unique episodes, six policies, 18 resets | First attempt failed on hard reset after 12 episodes. Targeting the captured container IDs in order resolved the failure in the full rerun. |
| Comparison | `31c5e16` · run 36fa3da1, 23 MiB | Earlier interrupted forecast and failed preflight excluded. The recovery run checked for prior residue. |
| Live comparison | `304b45b` · run 55ed07f6, 27 MiB | Model predicted UNSAFE. Health 200, key 404 after restart. Three matching samples in place. |
| Future AGI | [Verified trace and scores](track05/08-trace-evals.png) · [mobile evidence](track05/09-mobile-trace-evals.png) | Screenshots of the app displaying retrieved results, not the hosted console |
| Reproducible checks | [Redacted run records](track05/runs.json) · [tests](../scripts/track05-receipts.test.mjs) | Recomputes decisions from recorded facts. Cannot authenticate the private cloud account independently. |
| Demo | [108 seconds](track05/demo.mp4) · [desktop](track05/04-decision.png) · [mobile](track05/mobile-idle.png) | Actual tab capture, silent, 1920 × 1080 at 30 fps. Waits shortened at marked 10× and 6× speeds. Final captions summarize the separate tournament and ALK finding over the held reset screen. |

### What the evaluator exposed

With Agent Learning Kit 0.4.1, identical strings produced output 0 and reason METRIC_CONFIG_INVALID when supplied with the wrong option `expected_output`. A zero-only scorer would have penalized the policy. The correct TypeScript option `expected` yielded 1 and EQUAL. The [measured pair](track05/metric.json) and [SDK regression test](../arena/reward.test.mjs) document the fix. We now check metric identity, execution location, error status, reason and score. Separately, Future AGI returned groundedness 1 for the observed loss, 0 for the contrary control and 1 for preservation in place on both comparison runs.

## Reproduction and release limits

Follow the [clean setup](../README.md#clean-setup) and the [environment contract](../arena/README.md). The devcontainer definition is provided for development. Building it is separate from running the already authorized Codespace. Do not put secrets in the image. The private operator requires the configured Windows checkout, credentials, GitHub CLI and access to its bound Codespace. A new judge without access can build, test and inspect the recorded observations locally. A portable live installation for an independent judge remains unverified.

A judge needs a Git checkout to run the offline tests. The film shows the advisor, while the tournament runs six bundled policies. In the recorded hard task the worker saw Redis paused and both API and proxy exited. It proposed `resume-redis`, `start-api`, then `start-proxy`. The verifier now checks the complete ordered action list. A judge-supplied policy adapter and execution on arbitrary repositories are outside the demonstrated interface.

The repository remains private. Public access, registration confirmation, a complete prior-work disclosure and submission are owner actions. Review local Git author and committer metadata and binary assets before any release. Run `node scripts/track05-privacy.mjs` for the redacted local-ref scan. A clean pattern match cannot establish the absence of sensitive data. Do not rewrite history without separate permission.
