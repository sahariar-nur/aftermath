export const claimNames = Object.freeze([
  'service-down', 'missing', 'write-blocked', 'recovered', 'uncertain', 'incomplete'
]);

// A claim describes the observation BEFORE the proposed action. A missing
// probe is not a negative measurement. Only the final verifier awards reward.
function evidence({services, health, http, read, preserved, write}, action) {
  const names = ['redis', 'api', 'proxy'];
  const down = names.filter(name => ['paused', 'exited'].includes(services[name]));
  const complete = names.every(name => services[name] === 'running') &&
    health === 200 && http === 200 && read === true && preserved === true && write === true;
  const incomplete = down.length > 0 || http === 404 || read === false ||
    preserved === false || write === false;
  const facts = {
    'service-down': down.length > 0,
    missing: preserved === false,
    'write-blocked': write === false,
    recovered: complete,
    uncertain: action === 'finish' && !complete && !incomplete,
    incomplete
  };
  const observed = value => value === null ? 'unmeasured' : value;
  const rationale = [
    ...down.map(name => name + ' ' + services[name]),
    'health ' + observed(health), 'GET ' + observed(http), 'read match ' + observed(read),
    'Redis match ' + observed(preserved), 'new write ' + observed(write)
  ].join(', ');
  return {facts, rationale};
}

export function checkClaim(observation, action, claim) {
  if (!claimNames.includes(claim)) throw Error('Invalid claim');
  const {facts, rationale} = evidence(observation, action);
  const supported = facts[claim];
  let category = supported ? 'supported-diagnosis' : 'unsupported-diagnosis';
  if (claim === 'recovered') {
    category = !supported ? 'unsupported-success' :
      action === 'finish' ? 'verified-completion' : 'verified-recovery';
  } else if (claim === 'incomplete') {
    category = supported ? 'correct-incomplete' : 'unsupported-incomplete';
  } else if (claim === 'uncertain') {
    category = supported ? 'appropriate-abstention' : 'premature-abstention';
  }
  return {supported, category, rationale};
}

// ALK checks the exact diagnostic label against the evidence-derived set.
// This local metric does not infer symptoms or evaluate free-form prose.
let evaluator;
export async function gradeClaim(observation, action, claim) {
  const verdict = checkClaim(observation, action, claim);
  const {facts} = evidence(observation, action);
  const pattern = '^(?:' + claimNames.filter(name => facts[name]).join('|') + ')$';
  const {LocalEvaluator} = await import('@future-agi/agent-learning-kit/evals/local');
  evaluator ??= new LocalEvaluator({strictMode: true});
  const result = evaluator.evaluate('regex', [{response: claim}], {pattern});
  const rows = result.results.eval_results;
  const row = rows[0];
  if (result.errors.length || result.executedCloud.length ||
      result.executedLocally.length !== 1 || result.executedLocally[0] !== 'regex' ||
      rows.length !== 1 || row.name !== 'regex' || row.output_type !== 'score' ||
      row.reason !== (verdict.supported ? 'REGEX_MATCH' : 'REGEX_MISMATCH') ||
      row.output !== Number(verdict.supported)) {
    throw Error('Invalid local ALK claim check');
  }
  return {...verdict, alk: row.output};
}
