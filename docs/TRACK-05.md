# SoloForge · AFTERMATH

Local reference text for **Future AGI Hacks, Problem 02, Engineering at enterprise scale** and **Track 05, Best RL environment**. The [participant guide](https://spaces.geekroom.co.in/images/programs/future-agi-hacks/participant-guide.pdf) describes the engineering problem on page 2, the policy test on page 5, bonus evidence on page 6 and submission rules on page 8. This document supersedes the earlier track selection for the competition build.

## Suggested form text

**Problem.** An on-call engineer wants to raise a Redis memory limit. A restarted service can return a healthy status after losing the very data the change must preserve. How can a team test that decision safely and teach agents to check the outcome?

**Solution.** AFTERMATH follows the real proxy, API and Redis dependencies. With an optional provider configured it records a model prediction, then compares two ways to reach the requested limit in a disposable system. The judge can change the target. Both 23 and 27 MiB runs reached the requested limit. Restart lost the key. The in-place operation preserved it. The recommendation covers the sampled window and the temporary runtime setting only.

**Practice environment.** A separate recovery task injects one, two or three service faults. Isolated policies inspect the same service state for each fault set, then propose ordered repairs. Only the operator can run approved moves. The external scorer uses a different random key and value per episode. It checks HTTP, Redis and Agent Learning Kit exact equality. In the original 18-episode run, the repair policy scored three points. Five controls scored zero each. Four controls request forbidden moves, including claiming a healthy result and deleting the key. These are symbolic action tests. The expanded tournament covers all seven fault combinations and accepts a judge’s own JavaScript policy in a separate, resource-limited container. It accepts only an ordered repair plan. Scoring stays outside the container. In the [49-episode run](track05/tournament-49.json), the capable policy recovered 7/7 cases, a judge policy with a two-action budget recovered 6/7 and the five controls earned 0/35 combined. Each episode reset successfully. No RL training claim is made.

**Stack.** TypeScript and Node.js, Docker Compose, Traefik, Express, Redis, Groq, Agent Learning Kit, TraceAI, hosted Future AGI evaluations, Three.js and HTML. The API is adapted from the [MIT fixture](MISSION-006-FIXTURE.md) at `58527d51b06e089e398b3a131b097d66f864f9af`. Its [license](../arena/api/LICENSE) is retained. Tests use a restricted deployment with a patched dependency lock. No upstream checkout is required.

**How we avoid hallucination.** The operator records the source lines, file hashes, plan and optional model answer before testing. Neither the model nor a policy awards itself points. The original value must survive an HTTP read and an independent Redis read. A healthy endpoint alone cannot verify preservation. The agent refuses unsupported targets and reports unknown for missing evidence. Human approval is tied to the exact commit and plan. No recommendation deploys anything.

**Before 15 December.** No original AFTERMATH implementation is evidenced before 15 December 2026 at 00:00 IST. No reachable Git author or committer date precedes that cutoff. The root commit `85b7a4b` is dated 25 December IST. [Mission 001](mission-001.md) records a 24 December research check. Neither record rules out uncommitted work, previous private prototypes or work outside this repository. Those remain unknown pending confirmation.

The bundled third-party notices predate the cutoff. The [Space Grotesk font notice](../web/SPACE-GROTESK-LICENSE.txt) is dated 2020 and both [fixture](../scripts/mission6-fixture/LICENSE) and [API](../arena/api/LICENSE) carry the same 2025 MIT notice. These establish prior third-party attribution, not a date for the local integration or an independent timestamp for every file.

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
| Future AGI | [Verified trace and scores](track05/08-trace-evals.png) · [mobile evidence](track05/09-mobile-trace-evals.png) | Screenshots of the app displaying retrieved results, not the hosted console |
| Reproducible checks | [Redacted run records](track05/runs.json) · [tests](../scripts/track05-receipts.test.mjs) | Recomputes decisions from recorded facts. Cannot authenticate the private cloud account independently. |
| Demo | [108 seconds](track05/demo.mp4) · [desktop](track05/04-decision.png) · [mobile](track05/mobile-idle.png) | Actual tab capture, silent, 1920 × 1080 at 30 fps. Waits shortened at marked 10× and 6× speeds. Final captions summarize the separate tournament and ALK finding over the held reset screen. |

### What the evaluator exposed

With Agent Learning Kit 0.4.1, identical strings produced output 0 and reason METRIC_CONFIG_INVALID when supplied with the wrong option `expected_output`. A zero-only scorer would have penalized the policy. The correct TypeScript option `expected` yielded 1 and EQUAL. The [measured pair](track05/metric.json) and [SDK regression test](../arena/reward.test.mjs) document the fix. We now check metric identity, execution location, error status, reason and score. Separately, Future AGI returned groundedness 1 for the observed loss, 0 for the contrary control and 1 for preservation in place on both comparison runs.

## Reproduction and release limits

Follow the [clean setup](../README.md#clean-setup) and the [environment contract](../arena/README.md). A judge can use Linux Docker without cloud credentials. The Windows transport is reserved for the private operator. See the [release review](RELEASE-REVIEW.md) for history and disclosure limits.

The archived film and [run records](track05/runs.json) cover an earlier build. Its tournament sampled a single case at each level. For the expanded matrix, run `bash judge.sh tournament --policy examples/two-moves.cjs` following the [judge policy guide](../arena/README.md#supply-a-judge-policy). Follow the [proof setup](PROOF.md), then run `node arena/metric-check.mjs` to reproduce the ALK configuration mistake and correction. Only the bundled service topology is supported.

The repository is public. The owner reports that the entry has been submitted. This document is local reference material and does not establish which text, revision or attachments are in the submission portal. The prior-work disclosure above still needs owner confirmation for any uncommitted work. Run `node scripts/track05-privacy.mjs` to review local Git history without printing matched values. A heuristic scan cannot rule out sensitive material in all historical assets.
