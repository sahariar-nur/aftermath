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
const trials = panel.timelines.map(({task,policy,trial,outcome,turns})=>({
  task,policy,trial,outcome,steps:turns.map(({action,result})=>[action,result])
}));
fs.writeFileSync('evidence.js','const archive = '+JSON.stringify({snapshots,trials},null,2)+';\n');
