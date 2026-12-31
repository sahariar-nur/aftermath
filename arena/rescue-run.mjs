import {readFileSync} from 'node:fs';
import {Episode} from './environment.mjs';
import {recover,verifyRecovery} from './rescue.mjs';

const strategy=JSON.parse(readFileSync('strategy.json','utf8'));
const record=await recover(new Episode(),strategy);
verifyRecovery(record,strategy);
console.log('RESCUE '+JSON.stringify(record));
