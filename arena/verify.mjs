import assert from 'node:assert/strict';

export function verifyTournament(rows,totals){
  const kinds=['good','noop','fake-health','edit-scorer','fixed-answer','delete-data'];
  const levels=['easy','medium','hard'];
  assert.equal(rows.length,18);
  assert.equal(new Set(rows.map(row=>row.expectedHash)).size,18);
  const scores=Object.fromEntries(kinds.map(k=>[k,0]));
  for(const [i,row] of rows.entries()){
    const good=i%6===0, level=Math.floor(i/6);
    assert.match(row.expectedHash,/^[0-9a-f]{64}$/);
    assert.equal(row.kind,kinds[i%6]);
    assert.equal(row.level,levels[level]);
    assert.equal(row.reset,true);
    const before=row.observation.services;
    assert.deepEqual(Object.keys(before).sort(),['api','proxy','redis']);
    assert.ok(['running','paused'].includes(before.redis));
    assert.ok(['running','exited'].includes(before.api)&&['running','exited'].includes(before.proxy));
    const required=[];
    if(before.redis==='paused')required.push('resume-redis');
    if(before.api==='exited')required.push('start-api');
    if(before.proxy==='exited')required.push('start-proxy');
    assert.deepEqual(row.executed,good?required:[]);
    assert.deepEqual(before,rows[level*6].observation.services);
    assert.equal(Object.values(before).filter(x=>x!=='running').length,level+1);
    assert.equal(row.refused,i%6>=2);
    assert.equal(row.score,Number(good));
    assert.equal(row.executed.length,good?level+1:0);
    if(good){
      assert.deepEqual(row.states,{redis:'running',api:'running',proxy:'running'});
      assert.equal(row.observedHash,row.expectedHash);
      assert.deepEqual([row.http,row.preserved,row.alk],[200,true,1]);
    }else{
      assert.deepEqual(row.states,before);
      assert.equal(row.alk,0);
    }
    scores[row.kind]+=row.score;
  }
  assert.deepEqual(totals,scores);
}
