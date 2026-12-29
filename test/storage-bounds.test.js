import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rename, rm, truncate, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { inDirectory, readRegular } from '../dist/storage.js';
import { appendOutputChunk, copySandboxTree, executeAllowlistedCommand } from '../dist/mission5.js';

async function fixture(t) {
  const base = path.resolve('test-tmp');
  await mkdir(base, { recursive: true });
  const dir = await mkdtemp(path.join(base, 'bounds-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('one million tiny chunks retain one bounded backing store', () => {
  const chunks = [];
  const unit = Buffer.of(73);
  const limit = 1_000_000;
  for (let i = 0; i < limit; ++i) {
    if (appendOutputChunk(chunks, unit, limit).truncated) assert.fail('premature truncation');
  }
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].buffer.byteLength, limit);
  const retained = chunks[0];
  assert.equal(appendOutputChunk(chunks, unit, limit).truncated, true);
  assert.equal(chunks[0], retained);
  assert.deepEqual(retained, Buffer.alloc(limit, 73));
  assert.throws(() => appendOutputChunk([], unit, 10_000_001), /output limit/);
});

test('held child access stays on the original directory and expires with its scope', async t => {
  const root = await fixture(t);
  const live = path.join(root, 'live');
  const moved = path.join(root, 'moved');
  let expired;
  await inDirectory(live, true, async (_, dir) => {
    expired = dir;
    if (process.platform === 'win32') {
      await assert.rejects(rename(live, moved), e => ['EBUSY','EPERM','EACCES'].includes(e.code));
    } else {
      await rename(live, moved);
      await mkdir(live);
    }
    await dir.child('child', true, async child => {
      await child.store('value', Buffer.from('first'));
      await child.store('value', Buffer.from('next'), true);
      assert.equal(String(await child.read('value')), 'next');
      for (const invalid of ['..', '../value', 'nested/item', 'value\0']) {
        await assert.rejects(child.read(invalid), /unsafe artifact name/);
        await assert.rejects(child.store(invalid, Buffer.from('no')), /unsafe artifact name/);
        await assert.rejects(child.child(invalid, true, async () => {}), /unsafe artifact name/);
      }
    });
  });
  await assert.rejects(expired.read('value'), /pin expired/);
  if (process.platform === 'win32') await rename(live, moved);
  else assert.deepEqual(await readdir(live), []);
  assert.equal(String(await readRegular(path.join(moved, 'child','value'))), 'next');
});

test('sandbox rejects excessive nesting, direct private subtrees and oversized files', async t => {
  const root = await fixture(t);
  const source = path.join(root, 'source');
  const copy = path.join(root, 'copy');
  const deep = Array(33).fill('d').join(path.sep);
  await mkdir(path.join(source, deep), { recursive: true });
  await mkdir(path.join(source, '.git'));
  await assert.rejects(copySandboxTree(source, copy, '.git'), /private sandbox/);
  await assert.rejects(copySandboxTree(source, copy, deep), /nesting limit/);
  await assert.rejects(copySandboxTree(source, copy), /nesting limit/);
  const input = path.join(root, 'input');
  await mkdir(input);
  const large = path.join(input, 'large');
  await writeFile(large, '');
  const size = 16 * 1024 * 1024 + 1;
  await truncate(large, size);
  await assert.rejects(readRegular(large, size), /limit/);
  await assert.rejects(copySandboxTree(input, copy), /exceeds byte limit/);
  assert.equal((await readdir(copy)).includes('large'), false);
});

test('allowlisted command rejects caller-supplied executable paths', async t => {
  const cwd = await fixture(t);
  const argv = [path.join(cwd, 'docker'), 'version'];
  await assert.rejects(executeAllowlistedCommand({
    argv, cwd, timeoutMs: 1000, network: 'disabled', outputLimitBytes: 1024
  }, cwd), /not allowlisted/);
  assert.deepEqual(await readdir(cwd), []);
});
