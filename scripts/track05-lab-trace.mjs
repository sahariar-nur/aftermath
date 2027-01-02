import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {FITracer} from '@traceai/fi-core';

// Use the API and provider installed with this exact TraceAI SDK. A private
// in-memory exporter has no ingest endpoint or global tracer registration.
const load = createRequire(createRequire(import.meta.url).resolve('@traceai/fi-core'));
const {BasicTracerProvider, SimpleSpanProcessor, InMemorySpanExporter, AlwaysOnSampler} = load('@opentelemetry/sdk-trace-base');
const {trace, ROOT_CONTEXT} = load('@opentelemetry/api');

export async function replayTrace(runId, episode) {
  const exporter = new InMemorySpanExporter();
  // Replay must retain all local evidence even when the host samples production traces.
  const provider = new BasicTracerProvider({sampler: new AlwaysOnSampler(), spanProcessors: [new SimpleSpanProcessor(exporter)]});
  const tracer = new FITracer({tracer: provider.getTracer('aftermath.replay')});
  const identity = {runId, episodeId: episode.episodeId, replay: true};
  const root = tracer.startSpan('episode', {attributes: {...identity, policy: episode.policy,
    task: episode.task, mode: episode.mode, outcome: episode.outcome}}, ROOT_CONTEXT);
  const parent = trace.setSpan(ROOT_CONTEXT, root);
  function event(name, attributes) {
    tracer.startSpan(name, {attributes: {...identity, ...attributes}}, parent).end();
  }
  try {
    event('initialize', {budget: episode.budget, difficulty: episode.difficulty});
    for (const [i, step] of episode.turns.entries()) {
      const {observation, decision, remaining, action, result} = step;
      const turn = i + 1;
      event('observe', {turn, remaining, ...observation.services, health: observation.health ?? 'unmeasured',
        http: observation.http ?? 'unmeasured', read: observation.read ?? 'unmeasured',
        preserved: observation.preserved ?? 'unmeasured', write: observation.write ?? 'unmeasured'});
      event('decide', {turn, source: decision.source, status: decision.status, action: action ?? 'rejected',
        fallback: decision.fallback, retrieved: decision.similarities.length, claim: decision.claim ?? 'none'});
      if (decision.assessment) event('evaluate.claim', {turn, metric: 'regex',
        category: decision.assessment.category, score: decision.assessment.alk});
      event('result', {turn, result});
    }
    const {observation, alk} = episode.verification;
    event('verify', {read: observation.read ?? 'unmeasured', preserved: observation.preserved ?? 'unmeasured',
      write: observation.write ?? 'unmeasured'});
    event('evaluate.reward', {metric: 'equals', equality: alk, outcome: episode.outcome});
    event('reset', {verified: episode.reset});
    root.end();
    await provider.forceFlush();
    const {traceId, spanId} = root.spanContext();
    const spans = exporter.getFinishedSpans().map(span => {
      assert.equal(span.spanContext().traceId, traceId);
      assert.equal(span.attributes.episodeId, episode.episodeId);
      if (span.name !== 'episode') assert.equal(span.parentSpanContext.spanId, spanId);
      return {name: span.name, id: span.spanContext().spanId, parent: span.parentSpanContext?.spanId ?? null,
        attributes: span.attributes};
    });
    assert.equal(spans.length, 5 + 3 * episode.turns.length + episode.turns.filter(t => t.decision.assessment).length);
    return {version: 1, mode: 'local-traceai-replay', traceId, spans};
  } finally {
    await provider.shutdown();
  }
}
