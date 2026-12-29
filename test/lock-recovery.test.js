import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, mkdtemp, readFile, readdir, utimes, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { withFileLock } from '../dist/mission4.js';

const run = promisify(execFile);
async function location() {
  await mkdir('test-tmp', {recursive:true});
  const dir = await mkdtemp(path.resolve('test-tmp', 'approval-kernel-'));
  return path.join(dir, 'store.json');
}

const worker = `
  import { withFileLock } from './dist/mission4.js';
  const [file, mode] = process.argv.slice(1);
  await withFileLock(file, async held => {
    if (mode === 'interrupt') {
      process.exit(71);
    }
    const counter = Number(await held.read('store.json'));
    await new Promise(resolve => setTimeout(resolve, 50));
    await held.store('store.json', Buffer.from(String(counter + 1)), true);
    console.log(counter);
  });
`;
const child = (file, mode) => run(process.execPath,
  ['--input-type=module', '-e', worker, file, mode], { timeout: 20000, windowsHide: true });

test('process death before the first write releases the approval lock immediately', async () => {
  const file = await location();
  await assert.rejects(child(file, 'interrupt'), error => error.code === 71);
  assert.deepEqual(await readdir(path.dirname(file)), []);
  await withFileLock(file, held => held.store('store.json', Buffer.from('0')));
  await child(file, 'increment');
  assert.equal(await readFile(file, 'utf8'), '1');
});

test('independent contenders retire one stale marker and serialize every update', async () => {
  const file = await location();
  await writeFile(file, '0');
  await mkdir(file + '.lock');
  await writeFile(path.join(file + '.lock', 'owner.json'), JSON.stringify({
    version: 1, pid: 999999999, token: 'dead', createdAt: new Date(Date.now() - 60000).toISOString()
  }));
  const results = await Promise.all(Array.from({length:6}, () => child(file, 'increment')));
  assert.deepEqual(results.map(r => Number(r.stdout)).sort(), [0,1,2,3,4,5]);
  assert.equal(await readFile(file, 'utf8'), '6');
  assert.deepEqual(await readdir(path.dirname(file)), ['store.json']);
});

test('only aged empty ownerless markers are retired and unknown contents survive', async () => {
  const file = await location();
  const marker = file + '.lock';
  const old = new Date(Date.now() - 60000);
  const refuse = async () => {
    let invoked = false;
    await assert.rejects(withFileLock(file, async () => { invoked = true; }),
      error => error.code === 'approval_store_unavailable');
    assert.equal(invoked, false);
  };
  await mkdir(marker);
  await refuse();
  await utimes(marker, old, old);
  assert.equal(await withFileLock(file, async () => 'ok'), 'ok');
  await mkdir(marker);
  await writeFile(path.join(marker,'unknown'), 'keep');
  await utimes(marker, old, old);
  await refuse();
  assert.equal(await readFile(path.join(marker,'unknown'), 'utf8'), 'keep');
  await writeFile(path.join(marker,'owner.json'), JSON.stringify({
    pid:process.pid, version:2, identity:null, createdAt:old.toISOString()
  }));
  await refuse();
  assert.deepEqual((await readdir(marker)).sort(), ['owner.json','unknown']);
});
