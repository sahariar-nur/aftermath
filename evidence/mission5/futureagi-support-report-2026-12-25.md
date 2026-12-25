# Future AGI support request — Mission 005 trace reassignment

## Context

We need to associate one existing, historically recorded trace with a canonical project for a Mission 005 evidence closeout. The trace must remain unchanged; no replacement trace is acceptable.

- API host: `https://api.futureagi.com`
- Original trace ID in retained evidence: `a7c32e53ee7840a883c5d8619f948bb1`
- Trace ID returned by GET: `a7c32e53-ee78-40a8-83c5-d8619f948bb1`
- Existing project: `aftermath-mission-002`
- Existing project UUID: `81bf0ff2-b913-4a4e-8c16-c95d09baf3c0`
- Target project: `aftermath-mission-005`
- Target project UUID: `fb81baeb-153c-4a81-b50a-88dba9831cd5`
- SDK: `@future-agi/sdk 0.4.0`

The canonical project exists exactly once. The original trace is independently readable with HTTP 200 both without `project_id` and with the legacy `project_id`. The response shows the trace still belongs to the legacy project and includes the Mission 005 model span and run correlation.

## Failing requests

1. `PUT /tracer/trace/a7c32e53-ee78-40a8-83c5-d8619f948bb1/`
   - Body fields: `project`, `project_version`, `name`, `metadata`, `input`, `output`, `error`, `session`, `external_id`, `tags`
   - `project`: `fb81baeb-153c-4a81-b50a-88dba9831cd5`
   - Result: HTTP 404, `No Trace matches the given query.`

2. `PUT /tracer/trace/a7c32e53ee7840a883c5d8619f948bb1/`
   - Body fields: `project`
   - `project`: `fb81baeb-153c-4a81-b50a-88dba9831cd5`
   - Result: HTTP 404, `No Trace matches the given query.`
   - Request ID: `03000fb3-648f-4f7b-bb81-81da7ead3b42`

Both attempts used the documented API host and authenticated SDK transport. No credentials, authorization headers, or private trace input/output were included in this report. No PATCH request was attempted.

## Questions

1. Is reassignment of a historical trace between projects supported?
2. Which exact identifier must be supplied to the update endpoint for this trace type?
3. Is PATCH supported when PUT returns this 404, and does it have different lookup semantics?
4. Is reassignment restricted by project ownership, workspace, project version, trace age, or trace origin?
5. Is this a known backend defect, and what supported remediation preserves the original trace ID and spans?

Relevant documentation:

- https://docs.futureagi.com/reference/rest/futureagi/tracer/tracer_trace_update
- https://docs.futureagi.com/reference/rest/futureagi/tracer/tracer_trace_partial_update
- https://docs.futureagi.com/reference/rest/futureagi/tracer/tracer_trace_read
- https://docs.futureagi.com/reference/typescript/future-agi-sdk/platform/TracesResource
