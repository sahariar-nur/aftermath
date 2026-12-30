import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decide} from '../arena/decision.mjs';

// Work only on in-memory copies of the recorded facts. These are decision
// tests, never new observations or claims about an unmeasured service.
const receipts=JSON.parse(readFileSync(new URL('../docs/track05/runs.json',import.meta.url)));
const trials=Object.values(receipts).map(r=>r.comparison).filter(Boolean);
const unknown={verdict:'UNKNOWN',alternative:'UNKNOWN',apply:false};

test('a different target cannot borrow an existing comparison',()=>{
  assert.ok(trials.length>=2);
  for(const trial of trials){
    assert.equal(decide(trial,trial.mib).alternative,'IN_PLACE');
    for(let mib=17;mib<=32;mib++){
      if(mib!==trial.mib)assert.deepEqual(decide(trial,mib),unknown);
    }
  }
});

test('unsupported targets remain unknown even when byte counts agree',()=>{
  for(const mib of [33,16,17.5,'23']){
    const data=structuredClone(trials[0]);
    data.mib=mib;
    data.proposed.limitBytes=data.alternative.limitBytes=Number(mib)*2**20;
    assert.deepEqual(decide(data,mib),unknown);
  }
});

test('broken routes and missing reads cannot prove loss or preservation',()=>{
  for(const trial of trials){
    for(const phase of ['baseline','proposed','alternative']){
      for(const patch of [{health:503},{http:null},{http:502},{directHash:undefined},{alk:undefined}]){
        const data=structuredClone(trial);
        Object.assign(data[phase],patch);
        const result=decide(data,trial.mib);
        assert.equal(result.apply,false);
        assert.equal(result.alternative,'UNKNOWN');
        assert.equal(result.verdict,phase==='alternative'?'BLOCK':'UNKNOWN');
      }
    }
  }
});

test('a missing sample withholds the alternative without throwing',()=>{
  for(const trial of trials){
    const data=structuredClone(trial);
    data.alternative.samples[1]=null;
    const result=decide(data,trial.mib);
    assert.equal(result.verdict,'BLOCK');
    assert.equal(result.alternative,'UNKNOWN');
    assert.equal(result.successfulSamples,null);
  }
});

test('two adjacent observations touching the change do not cover its interior',()=>{
  const data=structuredClone(trials.find(row=>row.mib===27));
  const alt=data.alternative;
  const [before,,after]=alt.samples;
  assert.equal(before.finished,alt.started);
  const duration=before.finished-before.started;
  alt.samples=[{...before,started:before.started-duration,finished:before.started},before,after];
  const result=decide(data,data.mib);
  assert.equal(result.alternative,'UNKNOWN');
  assert.equal(result.successfulSamples,null);
});
