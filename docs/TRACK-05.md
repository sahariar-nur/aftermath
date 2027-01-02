# Track 05 · Evidence and scope

SoloForge built AFTERMATH for **Future AGI Hacks, Problem 02, Engineering at Enterprise Scale** and **Track 05, Best RL Environment**. The [participant guide](https://spaces.geekroom.co.in/images/programs/future-agi-hacks/participant-guide.pdf) covers the engineering problem on page 2, agent evaluation on page 5, bonus evidence on page 6 and submission requirements on page 8.

## What the environment tests

An on-call agent must recover the customer’s operation. A healthy API can hide a lost Redis key or a rejected write. A separate evaluator checks HTTP, Redis and the expected outcome with Future AGI Agent Learning Kit. The [architecture](ARCHITECTURE.md) separates the agent’s observation, the operator’s authority and the evaluator’s private evidence.

- **Interactive evaluation.** Bring a [custom policy](../examples/interactive.cjs) or compare bundled policies with the same observations and move budget for a given task. The [contract](../arena/README.md#interactive-v2) covers service interruptions, missing data and write capacity. Local classification uses supervised learning. The benchmark evaluates recovery behavior and makes no claim of reinforcement learning training.
- **Historical tournament.** Policies returned a single ordered plan. The 49-episode run covered seven service fault combinations. The capable policy recovered 7/7, the two-move example recovered 6/7 and five controls earned 0/35 combined. Invalid controls proposed disallowed actions. These tests measure enforcement of the action vocabulary.
- **Grounding.** A policy cannot award itself points. A model forecast is recorded separately from the measured result. Missing measurements invalidate an evaluation or leave a decision unknown. A live run requires approval for its exact plan. The test stack uses synthetic values and cannot deploy a recommendation.

## What a judge can verify

| Item | Record | Limit |
|---|---|---|
| [Adaptive recovery](track05/rescue.json) | `fdd3963` · Groq, failed episode 49, fresh HTTP and Redis checks | Fixed memory, three allowed moves |
| [Capacity](track05/capacity.json) | `be1f9ca` · health 200, write 500, same-process retry 200 | Original MIT app, isolated deployment |
| [Browser and hosted trace](track05/browser-29.json) | `0622242` · 29 MiB, 3/3 live samples, 1/0/1 groundedness, reset | Windows operator and pinned Codespace |
| Feasibility | `5421aba` · ALK 0.4.1, HTTP 404 to 200 and independent value match | Isolated services |
| Recovery | `6054e7f` · 18 unique episodes, six policies, 18 resets | First attempt failed on hard reset after 12 episodes. Targeting the captured container IDs in order resolved the failure in the full rerun. |
| Expanded tournament | `7affacf` · run 067476b7, 49 episodes, 49 resets | The two-move policy left the proxy stopped in the triple fault. The published 18-episode record is separate. |
| Linux reproduction | `723e5cb` · run 889b78bd, fresh public clone, `bash judge.sh compare 26` | Keyless BLOCK with IN_PLACE, three matching reads, zero residual resources. Trace off. |
| Comparison | `31c5e16` · run 36fa3da1, 23 MiB | Earlier interrupted forecast and failed preflight excluded. The recovery run checked for prior residue. |
| Live comparison | `304b45b` · run 55ed07f6, 27 MiB | Model predicted UNSAFE. Health 200, key 404 after restart. Three matching samples in place. |
| Future AGI | [Verified trace and scores](track05/08-trace-evals.png) · [mobile evidence](track05/09-mobile-trace-evals.png) | Application screenshots displaying retrieved results. The hosted console is outside these captures. |
| Reproducible checks | [Redacted run records](track05/runs.json) · [tests](../scripts/track05-receipts.test.mjs) | Recomputes decisions from recorded facts. Cannot authenticate the private cloud account independently. |
| Historical recording | [27 MiB comparison, 108 seconds](track05/demo.mp4) · [desktop](track05/04-decision.png) · [mobile](track05/mobile-idle.png) | Silent tab capture, 1920 × 1080 at 30 fps. Waits shortened at marked 10× and 6× speeds. Final captions summarize the separate tournament and ALK finding. The explorer replays a separate 29 MiB comparison. |

The [evaluation guide](PROOF.md) explains the local ALK configuration error, its regression test and the separately recorded hosted groundedness scores. To run a fresh experiment, follow the [Linux setup](../README.md#clean-setup). The bundled topology, the short sampling window and the public task catalog limit generalization. The earlier tournament and the interactive benchmark use different contracts. Simulated policy scores cannot establish Docker performance.

## Prior work and attribution

The earliest reachable Git commit, `85b7a4b`, is dated 25 December 2026 IST. The earlier research note at `6366552:docs/mission-001.md` reports a 24 December research check. The available repository history shows no original AFTERMATH implementation before 15 December 2026 at 00:00 IST. Git dates cannot establish the absence of uncommitted work, earlier private prototypes or work outside this repository. Any such prior work requires author confirmation.

The [API fixture](MISSION-006-FIXTURE.md) comes from revision `58527d51b06e089e398b3a131b097d66f864f9af` and uses a restricted deployment with a separate dependency lock. Its [API](../arena/api/LICENSE) and [fixture](../scripts/mission6-fixture/LICENSE) notices date to 2025. The [Space Grotesk font notice](../web/SPACE-GROTESK-LICENSE.txt) dates to 2020. These notices predate the competition and cover third-party work.

AI coding assistants helped develop and review the implementation, tests, documentation and interface. This development assistance is separate from runtime inference. The recorded [browser recovery](track05/browser-recovery.json) rejected an invalid model response and used local planning.
