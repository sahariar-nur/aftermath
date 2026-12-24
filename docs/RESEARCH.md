# Research

## Prior art

- [Dependabot](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependabot-security-updates): dependency update pull requests and compatibility signals.
- [Renovate](https://docs.renovatebot.com/): package scanning and grouped update PRs.
- [Changesets](https://github.com/changesets/changesets): monorepo version/changelog workflow.
- [Sandstorm dependency-analysis](https://github.com/sandstorm/dependency-analysis): static dependency graph and cycle checks.
- [change_impact_analyzer](https://github.com/Eng-Elias/change_impact_analyzer): Python AST import/call graph and test-impact scoring.
- [SWE-bench](https://www.swebench.com/): issue-fix evaluation against repository tests.

Honest novelty: AFTERMATH joins a natural-language service change, exact file:line evidence, a falsifiable prediction, an isolated compose run, prediction-versus-observation comparison, and safe-alternative verification/refusal. Existing tools overlap in update automation, graphs, or test evaluation; this closed loop is the proposed difference, not a claim of absolute uniqueness.

## Target repositories

| Repository | License | Services / graph | Resource judgment |
|---|---|---|---|
| [docker/awesome-compose](https://github.com/docker/awesome-compose) | CC0-1.0 | Select `nginx-nodejs-redis` sample | Recommended first fixture; small graph. |
| [docker-multi-container-demo](https://github.com/ArtemRivnyi/docker-multi-container-demo) | MIT | Traefik, three Node API replicas, Redis AOF | Reduce replicas to one; medium load. |
| [spring-petclinic-microservices](https://github.com/petclinic-project/spring-petclinic-microservices) ([Apache-2.0](https://raw.githubusercontent.com/petclinic-project/spring-petclinic-microservices/main/LICENSE)) | Apache-2.0 | Gateway, config, discovery, customers, vets, visits, optional observability | Likely too heavy for 8 GB RAM; defer. |

No repository was built because Docker is unavailable. Resource judgments are estimates until measured.

Mission 002 pinned shallow checkouts used for the deterministic analyzer run:

- `docker/awesome-compose` commit `2fee7d3e736cd8a6576bdbc8ac8b85508b5f5959`; repository `LICENSE` is present; analyzed `nginx-nodejs-redis`.
- `ArtemRivnyi/docker-multi-container-demo` commit `58527d51b06e089e398b3a131b097d66f864f9af`; repository `LICENSE` is present; analyzed the full checkout.

Docker Compose was not executed because Docker is absent on this Windows host. These are static dependency-engine results, not container runtime results.

## Models and Future AGI

- [OpenRouter free models](https://openrouter.ai/collections/free-models/): `:free` variants are documented at 20 RPM and 50 RPD; limits can be provider-specific. [FAQ](https://openrouter.ai/docs/faq) documents an OpenAI-compatible API and privacy controls.
- [Gemini getting started](https://ai.google.dev/gemini-api/docs/get-started) requires an API key. [Rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) vary by project/model. [Terms](https://ai.google.dev/gemini-api/terms) warn that unpaid prompts/responses may be used for product improvement and reviewed; send only sanitized code.
- [Future AGI first trace](https://docs.futureagi.com/docs/get-started/send-your-first-trace) requires `FI_API_KEY` and `FI_SECRET_KEY` from the dashboard. [Node tracing setup](https://docs.futureagi.com/docs/cli/tracing-setup) documents Node 22.18+ setup.

No provider key or Future AGI key was available, so live API access is **UNVERIFIED**.
