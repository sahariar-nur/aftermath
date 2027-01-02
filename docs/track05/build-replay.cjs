// Pipe the six-policy practice result on stdin. --check compares without writing.
const fs = require('node:fs');
const path = require('node:path');
const panel = JSON.parse(fs.readFileSync(0,'utf8'));
if (panel.mode !== 'simulation' || panel.timelines.length !== 60) throw Error('Expected the documented five-task panel');
const snapshots = ['browser-29','capacity','browser-recovery'].map(name=>require('./'+name+'.json'));
for(const {task,trial,policy,outcome,turns} of panel.timelines){
  if(!/^[a-z0-9:+-]+$/.test(task) || ![1,2].includes(trial) ||
    !["good","local","local-memory","baseline","local-prereq-v1","local-prereq-v1-memory"].includes(policy) ||
    !["RECOVERED","FAILED"].includes(outcome) ||
    !turns.every(t=>[t.action,t.result].every(s=>typeof s==="string" && /^[a-z-]+$/.test(s))))
    throw Error("Invalid panel row");
}
// The accompanying text describes this exact task panel. Refuse a partial
// matrix or changed outcomes until the editorial comparison is reviewed.
const tasks = ['redis-api-proxy','api-capacity','redis-missing','proxy-capacity-missing','judge:api+proxy+missing:3'];
const wins = {good:10, baseline:2, local:8, 'local-memory':8, 'local-prereq-v1':8, 'local-prereq-v1-memory':10};
for (const [policy, count] of Object.entries(wins)) {
  const rows = panel.timelines.filter(t=>t.policy===policy);
  for (const task of tasks) for (const trial of [1,2]) {
    if (rows.filter(t=>t.task===task && t.trial===trial).length !== 1)
      throw Error('Missing or duplicate policy/task/trial');
  }
  if (rows.filter(t=>t.outcome==='RECOVERED').length !== count)
    throw Error('Review comparison copy before changing panel outcomes');
}
if (panel.paired.local.changedSequences !== 2 || panel.paired.local.deltaWins !== 0 ||
    panel.paired['local-prereq-v1'].deltaWins !== 2) throw Error('Review memory comparison');
const trials = panel.timelines.map(({task,policy,trial,outcome,turns})=>({
  task,policy,trial,outcome,steps:turns.map(({action,result})=>[action,result])
}));
const output = 'const archive = '+JSON.stringify({snapshots,trials},null,2)+';\n';
const target = path.join(__dirname, 'evidence.js');
if (process.argv[2] === '--check') {
  if (fs.readFileSync(target, 'utf8').replaceAll('\r\n', '\n') !== output)
    throw Error('The explorer does not match the supplied simulation or recorded receipts');
} else if (process.argv.length === 2) {
  fs.writeFileSync(target, output);
} else {
  throw Error('Expected no option or --check');
}
