import test from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {watchProgress} from './progress.mjs';
test('only complete recognized milestones are shown, including split lines',()=>{
  const events=[],stream=new PassThrough();
  watchProgress(stream,message=>events.push(message));
  stream.write('AF_PHA');
  stream.write('SE installing\r\nAF_PHASE complete\nAF_PHASE removing trailing\n');
  stream.write('x'.repeat(80));
  stream.write('AF_PHASE removing\nAF_PHASE measuring\nAF_PHASE restart\nAF_PHASE constructor\n');
  stream.end('AF_PHASE removing');
  assert.deepEqual(events,['phase installing','phase measuring','phase restart']);
});
