// Supervised imitation from synthetic public observations, never from a task
// generator or evaluation receipt. Each row labels one independent example.
// Columns: Redis, API, proxy, health, GET status, read, preserved, write.
const demonstrations = [
  ['paused',  'running', 'running', 200,  null, null,  null,  null,  'resume-redis',    'service-down'],
  ['running', 'exited',  'running', null, null, null,  true,  null,  'start-api',       'service-down'],
  ['running', 'running', 'exited',  null, null, null,  true,  null,  'start-proxy',     'service-down'],
  ['running', 'running', 'running', 200,  404,  false, false, true,  'restore-value',   'missing'],
  ['running', 'running', 'running', 200,  200,  true,  true,  false, 'restore-capacity','write-blocked'],
  ['running', 'running', 'running', 200,  200,  true,  true,  true,  'finish',          'recovered'],
  ['running', 'running', 'running', 200,  null, null,  null,  null,  'finish',          'uncertain']
];

export const modelInfo = Object.freeze({
  name: 'local-softmax', version: '1.0', examples: demonstrations.length,
  epochs: 400, learningRate: 0.5, memoryWeight: 1, maxNeighbors: 2
});

function features([redis, api, proxy, health, http, read, preserved, write]) {
  return [1, redis === 'paused', api === 'exited', proxy === 'exited',
    health === 200, http === 200, http === 404, read === true, read === false,
    preserved === true, preserved === false, write === true, write === false].map(Number);
}

const dot = (w, x) => w.reduce((sum, value, j) => sum + value * x[j], 0);

// Multinomial logistic regression, full-batch cross-entropy gradient descent.
// Fit once per process. Neither current nor subsequent episodes update weights.
function fit() {
  const examples = demonstrations.map(features);
  const weights = examples.map(x => x.map(() => 0));
  for (let epoch = 0; epoch < modelInfo.epochs; epoch++) {
    const gradient = weights.map(w => w.map(() => 0));
    for (const [label, x] of examples.entries()) {
      const logits = weights.map(w => dot(w, x));
      const max = Math.max(...logits);
      const exp = logits.map(value => Math.exp(value - max));
      const sum = exp.reduce((a, b) => a + b);
      for (const [k, g] of gradient.entries()) {
        const error = exp[k] / sum - Number(k === label);
        for (let j = 0; j < g.length; j++) g[j] += error * x[j];
      }
    }
    for (const [k, w] of weights.entries()) {
      for (let j = 0; j < w.length; j++) w[j] -= modelInfo.learningRate * gradient[k][j] / examples.length;
    }
  }
  return weights;
}

// Round before shipping to workers so platform-specific math library
// rounding at machine precision does not change the policy identity.
const weights = fit().map(row => row.map(v => Number(v.toFixed(10))));
const labels = demonstrations.map(row => row.slice(-2));
const abstain = () => ({action: 'finish', claim: 'uncertain'});

// Vote only on moves with a clear local result. An unsuccessful multi-step
// trajectory alone cannot tell us which individual action was responsible.
function vote(memory, action) {
  let sum = 0;
  for (const entry of memory.slice(0, modelInfo.maxNeighbors)) {
    if (entry.action !== action || !Number.isFinite(entry.similarity) ||
        entry.similarity < 0 || entry.similarity > 1) continue;
    if (entry.result === 'applied' && entry.success === true) sum += entry.similarity;
    if (entry.result === 'unavailable') sum -= entry.similarity;
  }
  return modelInfo.memoryWeight * Math.max(-1, Math.min(1, sum));
}

function vector({services, health, http, read, preserved, write}) {
  return features([services.redis, services.api, services.proxy, health, http, read, preserved, write]);
}

export function localDecision(input, history = [], memory = []) {
  const {observation, availableActions, previous} = input;
  const x = vector(observation);
  // Do not repeat an unsuccessful move on identical evidence. Changed
  // observations after another repair may make it useful again.
  const failed = new Set(history.filter(h => h.result === 'unavailable' &&
    vector(h.observation).every((v, i) => v === x[i])).map(h => h.action));
  if (previous?.result === 'unavailable') failed.add(previous.action);
  let best = -Infinity, choice = abstain();
  for (const [k, w] of weights.entries()) {
    const [action, claim] = labels[k];
    if (!availableActions.includes(action) || failed.has(action)) continue;
    const score = dot(w, x) + vote(memory, action);
    if (score > best) {
      best = score;
      choice = {action, claim};
    }
  }
  // These tiny-data scores are uncalibrated. Never infer a successful
  // recovery from a high score when any required observation is missing.
  if (choice.claim === 'recovered' && !(observation.health === 200 && observation.http === 200 &&
      observation.read === true && observation.preserved === true && observation.write === true &&
      Object.values(observation.services).every(state => state === 'running'))) return abstain();
  return choice;
}

// Share the same inference code and coefficients with the isolated worker.
// Project the few prior fields inference can consume. No task, evaluator,
// source file, credential or full historical receipt belongs in the program.
export function localProgram(history = [], memory = [], decide = localDecision) {
  const failed = history.filter(h => h.result === 'unavailable').map(({action, result, observation}) => {
    const {services: {redis, api, proxy}, health, http, read, preserved, write} = observation;
    return {action, result, observation: {services: {redis, api, proxy}, health, http, read, preserved, write}};
  });
  const votes = memory.slice(0, modelInfo.maxNeighbors).map(({action, result, success, similarity}) =>
    ({action, result, success, similarity}));
  const source = [
    'const {modelInfo, weights, labels, failed, votes} = ' +
      JSON.stringify({modelInfo, weights, labels, failed, votes}) + ';',
    'const dot = ' + dot.toString() + ';',
    'const abstain = ' + abstain.toString() + ';',
    features.toString(), vector.toString(), vote.toString(), localDecision.toString(),
    ...(decide === localDecision ? [] : [decide.toString()]),
    'const input = JSON.parse(process.argv[2]);',
    'console.log(JSON.stringify(' + decide.name + '(input, failed, votes)));'
  ].join('\n').replaceAll('\r\n', '\n');
  if (Buffer.byteLength(source) > 16384) throw Error('Local policy exceeds worker limit');
  return source;
}
