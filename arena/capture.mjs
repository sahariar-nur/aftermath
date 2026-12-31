import {readRegular} from '../dist/storage.js';
import {isUtf8} from 'node:buffer';
import {resolve} from 'node:path';

// Read once, never import. Only the captured bytes enter the approved manifest.
export async function capturePolicy(name){
  if(!/^(?:examples\/)?[A-Za-z0-9][A-Za-z0-9_-]{0,63}\.cjs$/.test(name))
    throw Error('Use a .cjs file in the checkout root or examples/');
  const bytes=await readRegular(resolve(name),16384);
  if(!bytes.length||!isUtf8(bytes)||bytes.includes(0))throw Error('Expected UTF-8 policy source');
  return bytes;
}
