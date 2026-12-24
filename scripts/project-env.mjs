import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const envPath = path.join(projectRoot, '.env');

function parseDotEnv(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match) values[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
  return values;
}

export async function loadProjectEnv() {
  let fileValues = {};
  try { fileValues = parseDotEnv(await readFile(envPath, 'utf8')); } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  return { env: { ...process.env, ...fileValues }, envPath, cwd: process.cwd() };
}
