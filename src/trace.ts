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

export class TraceWriter {
  readonly traceId = randomUUID();
  private readonly started = new Map<string, string>();
  constructor(private readonly file: string) {}

  async start(name: string, attributes: Record<string, string | number | boolean> = {}): Promise<string> {
    const spanId = randomUUID();
    this.started.set(spanId, new Date().toISOString());
    await mkdir(path.dirname(this.file), { recursive: true });
    return spanId;
  }

  async end(spanId: string, name: string, status: TraceEvent['status'], attributes: Record<string, string | number | boolean> = {}): Promise<void> {
    const startedAt = this.started.get(spanId) ?? new Date().toISOString();
    const event: TraceEvent = { traceId: this.traceId, spanId, name, startedAt, endedAt: new Date().toISOString(), status, attributes };
    await appendFile(this.file, JSON.stringify(event) + '\n', 'utf8');
    this.started.delete(spanId);
  }

  futureAgiStatus(): 'configured_keys_only' | 'blocked_missing_keys' {
    return process.env.FI_API_KEY && process.env.FI_SECRET_KEY ? 'configured_keys_only' : 'blocked_missing_keys';
  }
}
