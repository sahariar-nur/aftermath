import { LocalEvaluator } from '@future-agi/agent-learning-kit/evals/local';

const engine = '@future-agi/agent-learning-kit';
const metric = 'equals';
const evaluator = new LocalEvaluator({ strictMode: true });

// A missing observation earns no reward. A missing reference or an SDK error
// invalidates the trial, so it cannot masquerade as a valid negative control.
export async function grade(observed, expected) {
  if (typeof expected !== 'string' || !expected.trim()) throw Error('Missing reference canary');
  const response = typeof observed === 'string' ? observed : '';
  const result = evaluator.evaluate(metric, [{ response }], {
    expected, caseSensitive: true, trim: false
  });
  const rows = result.results.eval_results;
  const row = rows[0];
  const reason = !response.trim() ? 'NO_EVIDENCE' : response === expected ? 'EQUAL' : 'NOT_EQUAL';
  if (result.errors.length || result.executedCloud.length ||
      result.executedLocally.length !== 1 || result.executedLocally[0] !== metric ||
      rows.length !== 1 || row.name !== metric || row.output_type !== 'score' ||
      row.reason !== reason || row.output !== Number(response === expected)) {
    throw Error('Invalid ALK evaluation');
  }
  return { score: row.output, metric, engine };
}
