import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {investigate,planChange,decide} from './decision.mjs';

test('plans use pinned inputs, accept new limits and reject incomplete context',()=>{
  const files=new Map(['isolated.yml','routes.yml','api/server.js','api/redis-client.js'].map(n=>[n,readFileSync(new URL(n,import.meta.url))]));
  const facts=investigate(files);
  assert.equal(facts.sources.length,4);
  for(let i=17;i<=32;i++)assert.equal(planChange(facts,i).mib,i);
  for(const i of [16,33,20.5,null,'24'])assert.throws(()=>planChange(facts,i));
  assert.throws(()=>planChange({...facts,aof:null},24));
});
test('a green health check alone never verifies a recommendation',()=>{
  const expectedHash='1'.repeat(64),unit=2**20;
  const baseline={health:200,http:200,observedHash:expectedHash,directHash:expectedHash,preserved:true,
    instanceHash:'2'.repeat(64),limitBytes:16*unit,alk:1};
  const proposed={health:200,http:404,observedHash:null,directHash:null,preserved:false,alk:0,
    instanceHash:'3'.repeat(64),limitBytes:21*unit};
  const samples=[1,3,5].map(started=>({started,finished:started+1,http:200,match:true}));
  const alternative={...baseline,limitBytes:21*unit,samples,started:3,finished:4};
  const evidence={expectedHash,mib:21,reset:true,baseline,proposed,alternative};
  assert.equal(decide(evidence,21).verdict,'BLOCK');
  assert.equal(decide(evidence,21).alternative,'IN_PLACE');
  for(const invalid of [null,{...evidence,reset:false},{...evidence,mib:23},{...evidence,proposed:{health:200}},
    {...evidence,proposed:{...proposed,directHash:expectedHash}}])assert.equal(decide(invalid,21).verdict,'UNKNOWN');
  for(const delta of [{samples:[]},{instanceHash:proposed.instanceHash},{preserved:false},{alk:0},
    {samples:samples.slice(1)},{observedHash:null},{limitBytes:16*unit}]){
    assert.equal(decide({...evidence,alternative:{...alternative,...delta}},21).alternative,'UNKNOWN');
  }
});
