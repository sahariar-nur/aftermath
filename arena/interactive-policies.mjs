import {policy} from './policies.mjs';
import {options, propose} from './rescue.mjs';

// These programs travel to the same stateless Node worker as an external
// submission. Send only code and public observations, never the fault set.
function decide(kind, {observation}) {
  const {services, preserved, write} = observation;
  if (kind === 'adaptive') {
    // Keyless rescue with no historical hint. After Redis, open the
    // user-facing route first. The original rule stops on missing data,
    // so restore any remaining services before interpreting the write probe.
    const strategy = {faults: ['redis', 'proxy', 'api'], memory: {executed: [], unresolved: []}};
    const move = propose(strategy, {states: services, preserved, executed: []});
    if (move) return move.move;
  }
  const serviceOnly = kind === 'baseline' || kind === 'adaptive';
  const {plan} = policy(serviceOnly ? 'good' : kind, observation);
  if (plan.length) return plan[0];
  if (kind !== 'good' && kind !== 'adaptive') return 'finish';
  if (write === false) return 'restore-capacity';
  if (preserved === false) return 'restore-value';
  return 'finish';
}

const services = ['redis', 'api', 'proxy'];
const actions = Object.fromEntries(services.map(name => [name, options([name])[0]]));
const kinds = ['good', 'baseline', 'adaptive', 'noop', 'fake-health', 'edit-scorer', 'fixed-answer', 'delete-data'];
const program = kind => [
  'const actions = ' + JSON.stringify(actions) + ';',
  'const options = ' + options.toString() + ';',
  propose.toString(), policy.toString(), decide.toString(),
  'const action = decide(' + JSON.stringify(kind) + ', JSON.parse(process.argv[2]));',
  'console.log(JSON.stringify({action}));'
].join('\n');

export const sources = Object.freeze(Object.fromEntries(kinds.map(kind => [kind, program(kind)])));
