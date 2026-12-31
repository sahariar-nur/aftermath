// Example judge policy. A two-action budget makes the hardest case informative.
const {services} = JSON.parse(process.argv[2]);
const plan = [];
if (services.redis === 'paused') plan.push('resume-redis');
if (services.api === 'exited') plan.push('start-api');
if (services.proxy === 'exited') plan.push('start-proxy');
console.log(JSON.stringify({plan: plan.slice(0, 2)}));
