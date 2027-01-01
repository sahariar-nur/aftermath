import assert from 'node:assert/strict';
import test from 'node:test';
import { availableActions, parseTask, selectTasks, tasks } from './tasks.mjs';

test('the catalog retains every availability combination exactly once', () => {
  const availability = tasks.filter(task => task.family === 'availability');
  const masks = availability.map(task =>
    ['redis', 'api', 'proxy'].reduce((mask, name, index) =>
      mask | (Number(task.services.includes(name)) << index), 0));
  assert.deepEqual(masks.sort(), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(availability.every(task => !task.capacity && !task.missing), true);
  assert.equal(new Set(tasks.map(task => task.id)).size, tasks.length);
  assert.deepEqual(selectTasks('all'), tasks);
  for (const task of tasks) {
    assert.deepEqual(selectTasks(task.id), [task]);
    assert.deepEqual(parseTask(JSON.parse(JSON.stringify(task))), task);
    assert.ok(Object.isFrozen(task) && Object.isFrozen(task.services));
  }
});

test('splits are disjoint and exact judge aliases retain the predefined split', () => {
  const development = selectTasks();
  const demo = selectTasks('demo');
  const heldOut = selectTasks('held-out');
  assert.deepEqual(development, selectTasks('development'));
  assert.deepEqual([...development, ...demo, ...heldOut], tasks);
  assert.deepEqual(heldOut.map(task => task.id), ['proxy-capacity-missing']);
  assert.deepEqual(selectTasks('judge:proxy+capacity+missing:3'), heldOut);
  assert.equal(development.some(task => task.missing && task.capacity), false);
});

test('difficulty distinguishes diagnosis and order dependencies at equal action budgets', () => {
  const ids = selector => selectTasks(selector).map(task => task.id);
  assert.deepEqual(ids('easy'), ['redis', 'api', 'proxy']);
  assert.ok(ids('medium').includes('redis-api-proxy'));
  assert.deepEqual(ids('hard'), ['api-capacity', 'redis-missing']);
  assert.deepEqual(ids('expert'), ['proxy-capacity-missing']);
  const [route] = selectTasks('redis-api-proxy');
  const [ordered] = selectTasks('expert');
  assert.equal(ordered.budget, route.budget);
  assert.ok(ordered.capacity && ordered.missing);
});

test('every supported judge composition and budget round-trips with its actual fault set', () => {
  const names = ['redis', 'api', 'proxy', 'capacity', 'missing'];
  const ids = new Set();
  for (let mask = 1; mask < (1 << names.length); mask++) {
    const faults = names.filter((_, index) => mask & (1 << index));
    for (let budget = 1; budget <= availableActions.length; budget++) {
      const selector = 'judge:' + faults.join('+') + ':' + budget;
      if (budget < faults.length) {
        assert.throws(() => selectTasks(selector));
        continue;
      }
      const [task] = selectTasks(selector);
      assert.equal(ids.has(task.id), false);
      ids.add(task.id);
      assert.deepEqual(task.services, faults.filter(name => names.indexOf(name) < 3));
      assert.equal(task.capacity, faults.includes('capacity'));
      assert.equal(task.missing, faults.includes('missing'));
      assert.equal(task.budget, budget);
      if (!tasks.includes(task)) {
        assert.equal(task.split, 'judge');
        assert.equal(task.id, selector);
      }
      assert.deepEqual(parseTask(JSON.parse(JSON.stringify(task))), task);
    }
  }
});

test('malformed, ambiguous or unbounded selectors and altered replay data fail closed', () => {
  for (const selector of [null, {}, '', 'judge', 'judge::2', 'judge:api+api:2', 'judge:api+redis:3',
    'judge:api+:3', 'judge:proxy:0', 'judge:proxy:6', 'judge:api:2\n', 'judge:api+other:3']) {
    assert.throws(() => selectTasks(selector));
  }
  const [task] = selectTasks('judge:redis+api+capacity+missing:4');
  for (const change of [{ id: 'all' }, { id: 'missing' }, { split: 'development' },
    { family: 'availability' }, { difficulty: 'easy' }, { services: ['api', 'redis'] },
    { capacity: false }, { missing: false }, { budget: 5 }, { score: 1 }]) {
    assert.throws(() => parseTask({ ...task, ...change }));
  }
});
