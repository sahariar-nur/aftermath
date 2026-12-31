import fs from 'node:fs/promises';
import { parseEnv } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const envPath = path.join(projectRoot, '.env');

export async function loadProjectEnv({ localOnly = false } = {}) {
  let fileValues = {};
  try { fileValues = parseEnv(await fs.readFile(envPath, 'utf8')); } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  return { env: localOnly ? fileValues : { ...process.env, ...fileValues }, envPath, cwd: process.cwd() };
}
