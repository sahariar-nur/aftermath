import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rename, symlink, readFile, writeFile, link, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { inDirectory, readRegular, store } from '../dist/storage.js';

async function fixture() {
  await mkdir('test-tmp',{recursive:true});
  const root = await mkdtemp(path.resolve('test-tmp','storage-'));
  const nested = path.join(root,'nested');
  const outside = path.join(root,'outside');
  await mkdir(nested);
  await mkdir(outside);
  return {root,nested,outside};
}

test('directory remains pinned between validation and create, even for concurrent renames', async () => {
  const {root,nested,outside} = await fixture();
  const moved = nested+'-moved';
  await inDirectory(nested,false,async held => {
    assert.deepEqual(await readdir(held),[]);
    if (process.platform === 'win32') {
      await Promise.all([nested, root].map(dir => assert.rejects(rename(dir,dir+'-moved'),e=>['EBUSY','EPERM','EACCES'].includes(e.code))));
    } else {
      await rename(nested,moved);
      await symlink(outside,nested);
    }
    await writeFile(path.join(held,'payload'),'safe',{flag:'wx'});
    assert.deepEqual(await readdir(outside),[]);
  });
  if (process.platform === 'win32') await rename(nested,moved);
  assert.equal(await readFile(path.join(moved,'payload'),'utf8'),'safe');
});

test('junction and link substitution fail for reads, writes and nested creation', async () => {
  const {nested,outside} = await fixture();
  const file = path.join(outside,'record');
  await writeFile(file,'original');
  for (const kind of ['junction','dir']) {
    const alias = path.join(nested,kind);
    await symlink(outside,alias,kind);
    await assert.rejects(readRegular(path.join(alias,'record')));
    await assert.rejects(store(path.join(alias,'new','record'),Buffer.from('wrong')));
  }
  const alias = path.join(nested,'alias');
  await symlink(file,alias);
  await assert.rejects(readRegular(alias));
  await assert.rejects(store(alias,Buffer.from('wrong')));
  await link(file,path.join(nested,'hard'));
  await assert.rejects(readRegular(path.join(nested,'hard')));
  assert.deepEqual(await readdir(outside),['record']);
  assert.equal(await readFile(file,'utf8'),'original');
});

test('process exit releases pinned directories and preserves committed data without duplicate creation', async () => {
  const {nested} = await fixture();
  const file = path.join(nested,'record');
  await store(file,Buffer.from('original'),true);
  const child = spawnSync(process.execPath,['--input-type=module','-e',
    "import {inDirectory} from './dist/storage.js'; await inDirectory(process.argv[1],false,async()=>process.exit(71))",nested],{timeout:15000});
  assert.equal(child.status,71);
  await assert.rejects(store(file,Buffer.from('wrong')), {code:'EEXIST'});
  assert.equal(String(await readRegular(file)),'original');
  await store(file,Buffer.from('next'),true);
  assert.equal(String(await readRegular(file)),'next');
});

test('oversized files are rejected before copying and private metadata stays out', async () => {
  const {nested,outside} = await fixture();
  const { copySandboxTree } = await import('../dist/mission5.js');
  for (const key of ['.env.local','.npmrc','secret.PEM']) await writeFile(path.join(nested,key),'private');
  await writeFile(path.join(nested,'ok'),'ok');
  await assert.rejects(readRegular(path.join(nested,'ok'),1), /limit/);
  assert.deepEqual(await copySandboxTree(nested,outside), ['ok']);
  await assert.rejects(copySandboxTree(nested,path.join(nested,'sub')), /separate/);
});
