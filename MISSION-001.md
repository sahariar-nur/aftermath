# MISSION 001: AFTERMATH (research and feasibility only)

## Context
Future AGI Hacks, solo entry. Deadline 7 Jan 2027 23:59 IST; our target is
6 Jan. Judging, 25% each: real problem and value, works live with no faked
steps, avoids/catches hallucination, agent design. +10 bonus for Future
AGI tracing and evals shown in the demo.

Participant guide:
https://spaces.geekroom.co.in/images/programs/future-agi-hacks/participant-guide.pdf

## Product
An agent that takes a change to a real repository (for example "remove
Redis"), discovers dependencies from code and config with file:line
evidence, predicts what breaks, tests it in an isolated Docker sandbox,
compares the prediction with reality, then verifies a safe alternative or
refuses.

## Tasks
1. Check this computer: RAM, CPU, free disk on C: and D:, Docker, WSL,
   Node, Python, Git. Report real output.
2. Find 3 permissively licensed multi-service repos that run within those
   limits. Recommend one.
3. Find similar tools and research. State honestly what is not new and
   what our difference can be. Cite links.
4. Verify a free LLM API that can run the agent (limits, terms). Do not
   assume Codex access includes API credit.
5. Verify Future AGI tracing and evals setup from official docs.
6. Propose a minimal architecture (as few agents as needed), demo script,
   test plan with ground truth from real sandbox runs, an outline of the
   8 missions, risks and fallbacks.

## Rules
Follow AGENTS.md. No product code yet. No invented results; write
"unverified" when unsure.

## Output
docs/mission-001.md
