# AFTERMATH · 90-second pitch

Speak at about 130 words per minute. Give the opening question a moment, then start the 75-second film at 0:07. Let the final comparison stay on screen for the close.

### 0:00–0:14 · The decision

Your team needs to stop Redis. The service looks healthy. Would you approve the change?

AFTERMATH asks the question your users care about. Will my request still work?

### 0:14–0:33 · Watch the agent

In our first sandbox the agent mapped dependencies, retrieved evidence and asked a model to predict the impact. Future AGI recorded these steps.

The model predicted HTTP 200. The request timed out. We kept the miss.

Six separate safety tests matched expectations, including three expected rejections. We removed fallback scoring so hosted failures stay visible.

### 0:33–0:52 · The contradiction

Now follow a read through a second system. Traefik calls the API. The API needs Redis.

Look at these two results together. Health returned 200. The read timed out after 3,503 milliseconds.

AFTERMATH recommends blocking the shutdown.

### 0:52–1:06 · Rewind

Trace the failed read back to Redis. We restarted it. The first read returned 404. Empty.

It took a fresh write to get a successful read.

### 1:06–1:30 · What to do instead

Back in the first sandbox, we kept Redis running. We waited for PONG, checked both web replicas and then started Nginx. The request returned 200 before and after.

Diagnostics alone hadn't kept the read working. Changing the plan did.

This is a recorded investigation. The operator still decides. Before you approve a change, test the request your users depend on.

---

## Ten questions from a skeptical judge

1. **What does the agent do on its own?** It maps dependencies, retrieves evidence, estimates impact and compares a forecast with observations. The presentation replays those records. External mutations remain gated by one-time human approval.

2. **Why did the health endpoint stay green?** That endpoint could answer without completing the Redis read. The separate read probe exercised the full path. One endpoint succeeding says little about the other.

3. **Where did the 3503 ms come from?** Traefik sandbox run 01 recorded a client timeout after 3503 ms. Run 02 recorded 3503 ms and run 03 recorded 3502 ms. These are observed timeout durations. They do not measure Redis response latency.

4. **Was the model right?** No. It predicted 200 for the diagnostic change. Curl exited with code 28 and received no HTTP response. The comparison remains MISSED. The baseline 502 was a separate observation.

5. **What exactly did Future AGI verify?** A retained API receipt links six spans to the earlier investigation. Six hosted evaluation cases tested grounding, conflicting evidence, invented dependencies, injection and refusal. All matched their expected outcomes, including three zero scores. No Future AGI block verdict is claimed.

6. **How is the block decision made?** The current replay rule requires a working baseline, successful health probe, timed-out read without an HTTP response and an empty first read after restart. It recommends review when that combination is absent. A recommendation cannot execute a change.

7. **Is the safe alternative a fix for both systems?** The staged startup and no-stop alternative was measured in Nginx. The Traefik run showed a successful read only after a new write. No cross-system guarantee or restoration of old data was established.

8. **Could a bad patch be pushed automatically?** The presentation has no write operation. The separate publication path checks an exact plan, human approval, repository, expected remote head and ancestry. A changed commit needs a new approval.

9. **Can a judge try a new workload or memory challenge?** This offline presentation handles only the two reviewed cases. It cannot demonstrate unseen-user recall, correction or forgetting. Engineering is Problem 02. Current Track 02 requires Omega Memory.

10. **What can someone independently reproduce?** A permitted checkout can build, run tests, verify the checked projections and replay them offline. The raw historical verifiers additionally need the retained private captures. New sandbox runs need their own prerequisites and approvals.
