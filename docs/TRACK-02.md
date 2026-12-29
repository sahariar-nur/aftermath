# Future AGI Hacks · Track 02 readiness

**Missing track eligibility evidence.** AFTERMATH fits engineering **Problem 02**. The current **Track 02** tests conversational memory. The replay documents prior experiments. It cannot answer an unfamiliar judge's live memory challenge. No track was switched and no entry was submitted.

## Which rules apply

Checked 29 December 2026 against the [official event page, tracks, fair play and FAQ](https://spaces.geekroom.co.in/hackathons/future-agi-hacks) and its [current nine-page participant guide](https://spaces.geekroom.co.in/images/programs/future-agi-hacks/participant-guide.pdf). The downloaded guide was 644,438 bytes, SHA-256 `9d79b142d5a65061efd1a02018fcd6eaf335c5dac75951ef5d7eadc20828cdb1`.

The older local `participant-guide.pdf` (seven pages, SHA-256 `7f499cf897ea97a6c7342398d3b3af1bc5edf1234ddcd48a6229b87d1265aad1`) called engineering Track 02 and requested a two-to-three-minute video. The current guide separates six problems from five prize tracks and sets only a three-minute ceiling. This check supersedes the track terminology in [the earlier notes](RULES.md).

## Track test and engineering fit

The [guide, pages 2–4 and 7](https://spaces.geekroom.co.in/images/programs/future-agi-hacks/participant-guide.pdf#page=4) describes the following test. Missing includes requirements without verifiable proof. Met refers to local evidence and does not imply organizer acceptance.

| Check | Status | Evidence or gap |
|---|---|---|
| Solve an engineering workflow problem | Met | [Two Compose fixtures](MISSION-006.md) expose the difference between health checks and request outcomes. The deployments were isolated demonstrations. |
| Demonstrate transfer to an unfamiliar enterprise repository | Missing | Both experiments used small, pinned examples. The guide asks whether the tool works on real repositories. These cases establish no enterprise deployment. |
| Show how unsafe pushes are prevented | Met | [Approval and recovery](MISSION-006-RECOVERY.md) and [push tests](../test/push-integrity.test.js) cover human approval and exact commit binding. |
| Use the Omega tooling with Omega Memory | Missing | No verified integration in the application or [dependency manifest](../package.json). |
| Learn something from a previously unknown judge | Missing | No live conversation flow. |
| Revise a remembered fact when corrected | Missing | No update test. |
| Recall the revised fact in a new chat | Missing | No cross-chat recall test. |
| Forget a fact on request | Missing | No deletion or subsequent non-recall test. |
| Complete the sequence for an unseen person | Missing | Fixed historical replays cannot demonstrate the track test. |

## Submission and fair play

Sources include the [event FAQ and schedule](https://spaces.geekroom.co.in/hackathons/future-agi-hacks) and [guide, page 8](https://spaces.geekroom.co.in/images/programs/future-agi-hacks/participant-guide.pdf#page=8). All dates use IST.

| Check | Status | Evidence or gap |
|---|---|---|
| Register on Spaces with 1–4 members by 31 December 2026, 23:59 | Missing | Registration and team size unverified. Global participation is free. |
| Specify one problem and one track | Met | Problem 02 and Track 02 are assessed here. No portal selection has been made on the user's behalf. |
| Use Future AGI for agent observation, evaluation or guarding | Met | [Mission 005, lines 131–133](MISSION-005.md#L131) documents a retrieved prediction span and hosted evaluations. |
| Describe the problem, stack and setup in a clear README | Met | [README](../README.md) and [replay instructions](MISSION-008.md) document the local workflow. |
| Provide a public GitHub checkout from which judges can run the project | Missing | The repository remains private by instruction. Publication requires separate approval. |
| Let judges run unseen inputs without hard-coded answers | Missing | The historical replay is labeled. Only a general live agent can demonstrate unseen behavior. Scripted answers presented as live results risk disqualification. |
| Disclose work built before 15 December 2026 | Missing | Earliest local commit `85b7a4b` dates to 25 December. Earlier work outside Git requires author confirmation. |
| Provide a demo video of at most three minutes | Met | [Private demo](mission-008/demo.mp4) decoded through 4,500 frames at 60 FPS, 75 seconds. |
| Supply a paragraph on hallucination controls | Met | See below. |
| Submit from the Spaces dashboard by 7 January 2027, 23:59 | Missing | No authorization to submit. |
| Present to mentors on 9–10 January and the jury on 16 January if shortlisted | Missing | Future events. Participation and shortlisting are unverified. |

## Hallucination controls

AFTERMATH treats a model forecast as a claim to test. It compares the prediction with isolated request outcomes, keeps missing evidence unresolved and preserves contradictions. In one experiment the model predicted HTTP 200, but the request timed out. The [original miss](MISSION-006-PREDICTION.md) remains visible. A separate experiment shows that a successful health probe can coexist with a failed request. A successful read after a fresh write proves recovery of that operation only.

## Judging and optional bonus

The [guide, pages 6 and 8](https://spaces.geekroom.co.in/images/programs/future-agi-hacks/participant-guide.pdf#page=6) gives equal 25% weights to user value, live execution, hallucination controls and agent design. The engineering failure, prediction comparison and approval flow give evidence for three areas. A live end-to-end memory agent remains missing. Track prizes use their own tests. One project can receive at most one prize. No score is claimed.

| Optional +10 evidence | Status | Evidence or gap |
|---|---|---|
| Full ordered agent trace shown in the demo | Met | The [trace view](mission-008/trace.jpg) shows all six spans in the retrieved run. These cover the agent investigation through prediction. Sandbox observations have separate logs. |
| Scored evaluation set | Met | [Hosted evaluation evidence](MISSION-005.md#L132) records six outcomes. These measure separate scenarios, not the accuracy of the HTTP forecast. |
| A concrete fix prompted by tracing or evaluation | Met | [Evaluation failures](MISSION-005.md#L18) exposed the input format error and local fallback. The revised hosted evaluation path uses columns and refuses to count fallback scores. |
| Show tracing and evaluations during the demo and provide screenshots of both | Met | [Recorded trace](mission-008/trace.jpg) and [hosted scores](mission-008/evaluations.jpg) are local views of reverified receipts. There is no provider dashboard screenshot. Acceptance of the local views for bonus points is unverified. |
