// Run from this directory with a freshly generated offline practice result on stdin.
const fs = require('node:fs');
const panel = JSON.parse(fs.readFileSync(0,'utf8'));
if (panel.mode !== 'simulation' || panel.timelines.length !== 40) throw Error('Expected the documented five-task panel');
const snapshots = ['browser-29','capacity','browser-recovery'].map(name=>require('./'+name+'.json'));
for(const {task,trial,policy,outcome,turns} of panel.timelines){
  if(!/^[a-z0-9:+-]+$/.test(task) || ![1,2].includes(trial) ||
    !["good","local","local-memory","baseline"].includes(policy) ||
    !["RECOVERED","FAILED"].includes(outcome) ||
    !turns.every(t=>[t.action,t.result].every(s=>typeof s==="string" && /^[a-z-]+$/.test(s))))
    throw Error("Invalid panel row");
}
// The accompanying text describes this exact task panel. Refuse a partial
// matrix or changed outcomes until the editorial comparison is reviewed.
const tasks = ['redis-api-proxy','api-capacity','redis-missing','proxy-capacity-missing','judge:api+proxy+missing:3'];
const wins = {good:10, baseline:2, local:8, 'local-memory':8};
for (const [policy, count] of Object.entries(wins)) {
  const rows = panel.timelines.filter(t=>t.policy===policy);
  for (const task of tasks) for (const trial of [1,2]) {
    if (rows.filter(t=>t.task===task && t.trial===trial).length !== 1)
      throw Error('Missing or duplicate policy/task/trial');
  }
  if (rows.filter(t=>t.outcome==='RECOVERED').length !== count)
    throw Error('Review comparison copy before changing panel outcomes');
}
if (panel.paired.local.changedSequences !== 2) throw Error('Review memory comparison');
const trials = panel.timelines.map(({task,policy,trial,outcome,turns})=>({
  task,policy,trial,outcome,steps:turns.map(({action,result})=>[action,result])
}));
fs.writeFileSync('evidence.js','const archive = '+JSON.stringify({snapshots,trials},null,2)+';\n');
