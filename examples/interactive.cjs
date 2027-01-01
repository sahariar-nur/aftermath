// AFTERMATH v2 invokes this file afresh after each action.
const {observation} = JSON.parse(process.argv[2]);
const {services, write, preserved} = observation;
let action = 'finish';
if (services.proxy === 'exited') action = 'start-proxy';
else if (services.api === 'exited') action = 'start-api';
else if (services.redis === 'paused') action = 'resume-redis';
else if (write === false) action = 'restore-capacity';
else if (preserved === false) action = 'restore-value';
console.log(JSON.stringify({action}));
