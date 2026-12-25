import { appendFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

export interface TraceEvent {
  traceId: string;
  spanId: string;
  name: string;
  startedAt: string;
  endedAt: string;
  status: 'ok' | 'blocked_missing_keys' | 'error';
  attributes: Record<string, string | number | boolean>;
}

function containsSensitiveAttribute(value: unknown, key = '', seen = new WeakSet<object>()): boolean {
  if (/(key|secret|token|password|credential|authorization|cookie)/i.test(key)) return true;
  if (typeof value === 'string' && /(?:bearer\s+|(?:sk|gho|xox[baprs])-)[A-Za-z0-9._-]{8,}/i.test(value)) return true;
  if (value && typeof value === 'object') { if (seen.has(value)) return true; seen.add(value); if (Array.isArray(value)) return value.some(item => containsSensitiveAttribute(item, '', seen)); return Object.entries(value).some(([childKey, childValue]) => containsSensitiveAttribute(childValue, childKey, seen)); }
  return false;
}

export class TraceWriter {
  readonly traceId = randomUUID();
  private readonly started = new Map<string, string>();
  constructor(private readonly file: string) {}

  async start(name: string, attributes: Record<string, string | number | boolean> = {}): Promise<string> {
    if (containsSensitiveAttribute(attributes)) throw new Error('sensitive trace attributes are not allowed');
    const spanId = randomUUID();
    this.started.set(spanId, new Date().toISOString());
    await mkdir(path.dirname(this.file), { recursive: true });
    return spanId;
  }

  async end(spanId: string, name: string, status: TraceEvent['status'], attributes: Record<string, string | number | boolean> = {}): Promise<void> {
    if (containsSensitiveAttribute(attributes)) throw new Error('sensitive trace attributes are not allowed');
    const startedAt = this.started.get(spanId) ?? new Date().toISOString();
    const event: TraceEvent = { traceId: this.traceId, spanId, name, startedAt, endedAt: new Date().toISOString(), status, attributes };
    await appendFile(this.file, JSON.stringify(event) + '\n', 'utf8');
    this.started.delete(spanId);
  }

  futureAgiStatus(): 'configured_keys_only' | 'blocked_missing_keys' {
    return process.env.FI_API_KEY && process.env.FI_SECRET_KEY ? 'configured_keys_only' : 'blocked_missing_keys';
  }
}
