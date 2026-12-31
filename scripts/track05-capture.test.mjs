import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {capturePolicy} from '../arena/capture.mjs';

test('policy intake snapshots a bounded source file without executing it',async()=>{
  const path='examples/two-moves.cjs';
  assert.deepEqual(await capturePolicy(path),await readFile(path));
  for(const invalid of ['.env','../file.cjs','examples/../sample.cjs','/tmp/demo.cjs','src/demo.cjs',
    'bad name.cjs','foo.js','foo.cjs\n','bad;file.cjs','a'.repeat(65)+'.cjs']){
    await assert.rejects(capturePolicy(invalid),/Use a .cjs file/);
  }
});
