import { createHash } from 'node:crypto';

const CLASSIFICATIONS = new Map([
  ['ECONNREFUSED', 'connection_refused'], ['ECONNRESET', 'connection_reset'], ['EHOSTUNREACH', 'connection_unreachable'],
  ['ENOTFOUND', 'dns_resolution'], ['EAI_AGAIN', 'dns_resolution'], ['ETIMEDOUT', 'timeout'],
  ['NOAUTH', 'authorization'], ['WRONGPASS', 'authorization'], ['NOPERM', 'authorization'],
  ['READONLY', 'topology'], ['MOVED', 'topology'], ['ASK', 'topology']
]);

export function classifyRedisError(error) {
  const code = typeof error?.code === 'string' ? error.code.toUpperCase() : '';
  return CLASSIFICATIONS.get(code) ?? 'redis_client_error';
}

export function safeRedisDiagnostic(error, now = new Date()) {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const rawCode = typeof error?.code === 'string' ? error.code.toUpperCase() : '';
  const code = /^[A-Z0-9_]{1,32}$/.test(rawCode) ? rawCode : 'UNKNOWN';
  const rawName = error && typeof error.name === 'string' ? error.name : 'Error';
  const errorName = /^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(rawName) ? rawName : 'Error';
  return {
    timestamp: now.toISOString(), component: 'redis-client', classification: classifyRedisError(error), code, errorName,
    messageLength: raw.length, messageFingerprint: createHash('sha256').update(raw).digest('hex').slice(0, 16)
  };
}

export const redisDiagnosticsSource = `
const { createHash } = require('crypto');
const REDIS_ERROR_CLASSES = new Map([
  ['ECONNREFUSED', 'connection_refused'], ['ECONNRESET', 'connection_reset'], ['EHOSTUNREACH', 'connection_unreachable'],
  ['ENOTFOUND', 'dns_resolution'], ['EAI_AGAIN', 'dns_resolution'], ['ETIMEDOUT', 'timeout'],
  ['NOAUTH', 'authorization'], ['WRONGPASS', 'authorization'], ['NOPERM', 'authorization'],
  ['READONLY', 'topology'], ['MOVED', 'topology'], ['ASK', 'topology']
]);
function recordRedisError(error) {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const rawCode = typeof error?.code === 'string' ? error.code.toUpperCase() : '';
  const code = /^[A-Z0-9_]{1,32}$/.test(rawCode) ? rawCode : 'UNKNOWN';
  const rawName = error && typeof error.name === 'string' ? error.name : 'Error';
  const errorName = /^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(rawName) ? rawName : 'Error';
  const classification = REDIS_ERROR_CLASSES.get(code) || 'redis_client_error';
  console.error(JSON.stringify({ timestamp: new Date().toISOString(), component: 'redis-client', classification, code, errorName, messageLength: raw.length, messageFingerprint: createHash('sha256').update(raw).digest('hex').slice(0, 16) }));
}
redisClient.on('error', recordRedisError);
`.trim();
