import { isDeepStrictEqual } from 'node:util';

export const availableActions = Object.freeze([
  'resume-redis', 'start-api', 'start-proxy', 'restore-value', 'restore-capacity'
]);

const serviceNames = ['redis', 'api', 'proxy'];
const faultOrder = [...serviceNames, 'capacity', 'missing'];

function define(id, split, faults, budget = faults.length) {
  const services = serviceNames.filter(name => faults.includes(name));
  const capacity = faults.includes('capacity');
  const missing = faults.includes('missing');
  const family = missing ? 'integrity' : capacity ? 'capacity' : 'availability';
  // Service failures can be read directly. A route or Redis outage can
  // conceal a second fault. A missing value under OOM requires ordered repair.
  let difficulty = 'medium';
  if (capacity && missing) difficulty = 'expert';
  else if (services.length && (capacity || missing)) difficulty = 'hard';
  else if (family === 'availability' && services.length === 1) difficulty = 'easy';
  return Object.freeze({
    id, split, difficulty, family, services: Object.freeze(services), capacity, missing, budget
  });
}

// Freeze the split before evaluation. A public holdout is a reserved
// composition, not a secret. Each fixture has one repair per injected fault.
export const tasks = Object.freeze([
  ...['redis', 'api', 'proxy', 'redis-api', 'redis-proxy', 'api-proxy',
    'redis-api-proxy', 'missing', 'capacity'].map(id => define(id, 'development', id.split('-'))),
  define('api-capacity', 'demo', ['api', 'capacity']),
  define('redis-missing', 'demo', ['redis', 'missing']),
  define('proxy-capacity-missing', 'held-out', ['proxy', 'capacity', 'missing'])
]);

function judgeTask(id) {
  const match = /^judge:([a-z+]+):([1-5])$/.exec(id);
  if (!match) throw Error('Expected judge:redis+api+proxy+capacity+missing:5 or an ordered subset');
  const faults = match[1].split('+');
  const budget = Number(match[2]);
  const ordered = faultOrder.filter(name => faults.includes(name));
  if (!isDeepStrictEqual(faults, ordered) || budget < faults.length) {
    throw Error('Use unique ordered faults and a budget of at least one action per fault');
  }
  // Reusing a public fixture must not put the same task in another split.
  const known = tasks.find(task => task.id === ordered.join('-') && task.budget === budget);
  return known ?? define(id, 'judge', ordered, budget);
}

function byId(id) {
  if (typeof id !== 'string' || id.length > 64) throw Error('Invalid task identifier');
  if (id.startsWith('judge:')) return judgeTask(id);
  return tasks.find(task => task.id === id);
}

export function selectTasks(selector = 'development') {
  if (selector === 'all') return tasks;
  if (selector === 'sample') return Object.freeze(tasks.filter(t => t.id === 'redis-api-proxy' || t.split === 'demo'));
  const task = byId(selector);
  if (task) return Object.freeze([task]);
  const group = tasks.filter(item => item.split === selector || item.difficulty === selector);
  if (!group.length) throw Error('Unknown task, split or difficulty');
  return Object.freeze(group);
}

// Reconstruct solely from the recorded ID and verify every field before
// replay. Never let an edited record supply the operator with extra options.
export function parseTask(value) {
  const task = byId(value?.id);
  if (!task || !isDeepStrictEqual(task, value)) throw Error('Task does not match its recorded identifier');
  return task;
}
