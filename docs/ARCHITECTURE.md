# How a recovery earns a point

AFTERMATH tests a policy on a disposable customer request path. The policy can propose a repair. The operator controls the services and the evaluator decides whether the repair worked.

```text
External policy or bundled policy
       ↑ public observation       ↓ one proposed action
       └───────────── Operator ───┘
                        │ checks the action and remaining budget
                        ▼
   Customer probe → Traefik → Express API → Redis
       ↑                                      ↑
       └───── Evaluator with private seed ────┘
                ↓
   Probe results · ALK score · reset record
```

## Interactive episodes

1. The [operator](../arena/operator.mjs) prepares an experiment from a Git checkout. Live service mutations require one terminal approval for the specific plan. A browser click cannot grant it.
2. The [fixture](../arena/fixture.mjs) controls the isolated workload, seeds synthetic data and introduces the chosen faults. The policy receives service states, observable probe results, its previous action and the remaining budget. The evaluator keeps the expected value private.
3. The [episode loop](../arena/interactive.mjs) asks for one decision at a time. A valid repair costs a turn even if it cannot yet succeed. For example, a missing value cannot be restored while writes fail. A [judge-supplied policy](../examples/interactive.cjs) runs via the [worker](../arena/worker.mjs).
4. The evaluator checks the original value through HTTP and directly in Redis, then verifies a fresh write. [Agent Learning Kit](../arena/reward.mjs) checks equality. [Diagnostic claims](../arena/claims.mjs) have a separate grading path. A healthy endpoint or a confident explanation earns no recovery credit by itself.
5. The operator records measurements and reset status. A broken environment invalidates the trial. See the [policy contract](../arena/README.md#interactive-v2) for inputs, actions, limits and reset rules.

## Which result are you looking at?

| Entry point | What it measures |
| --- | --- |
| [Recorded explorer](track05/index.html) | Three historical Docker incidents and a separately generated policy comparison. Open the HTML locally. |
| [Practice](../arena/practice.mjs) | Real policy decisions on a simulated workload. Use this to compare action sequences quickly. |
| [Judge launcher](../judge.sh) | Fresh Docker runs after approval. Interactive and lab policies receive feedback after each move. The earlier tournament accepts a single ordered plan. |
| [Change comparison](../arena/decision.mjs) | Restart versus an in-place Redis limit change. This path can capture an optional forecast and [hosted trace](../arena/observe.mjs). Its sample window bounds any recommendation. |

The repository also includes a [TypeScript evidence engine](../src/engine.ts) and older pinned replays. Their historical predictions and scores remain separate from the interactive benchmark. [Reproduce the recorded checks](PROOF.md) or [run a new experiment](../README.md#clean-setup).
