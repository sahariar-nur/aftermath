import { setTimeout as wait } from 'node:timers/promises';

export const models = {
  groq: 'openai/gpt-oss-20b',
  nvidia: 'nvidia/nemotron-3.5-lightning-30b-a3b',
} as const;
const bases = { groq: 'https://api.groq.com/openai/v1', nvidia: 'https://integrate.api.nvidia.com/v1' };
type Provider = keyof typeof models;
export type ProviderStatus = 'PASS' | 'BLOCKED_MISSING_KEY' | 'RATE_LIMIT' | 'TIMEOUT' | 'HTTP_ERROR' | 'UNAVAILABLE' | 'INVALID_RESPONSE';
export interface ProviderResult { provider: Provider; model: string; status: ProviderStatus; text?: string; error?: string }
export interface ProviderConfig {
  groqKey?: string; nvidiaKey?: string; timeoutMs?: number; fetchImpl?: typeof fetch;
  validate?: (text: string) => boolean;
}

export function completionText(reply: unknown): string | undefined {
  if (!reply || typeof reply !== 'object' || !('choices' in reply) ||
      !Array.isArray(reply.choices) || reply.choices.length !== 1) return;
  const choice = reply.choices[0];
  if (choice?.finish_reason !== 'stop' || typeof choice.message?.content !== 'string') return;
  return choice.message.content.trim() || undefined;
}

export async function callProviders(prompt: string, config: ProviderConfig) {
  const attempts: ProviderResult[] = [];
  for (const provider of ['groq', 'nvidia'] as const) {
    const key = (provider === 'groq' ? config.groqKey : config.nvidiaKey)?.trim();
    const model = models[provider];
    if (!key) {
      attempts.push({ provider, model, status: 'BLOCKED_MISSING_KEY' });
      continue;
    }
    const body = JSON.stringify({ model, messages: [{ role: 'user', content: prompt }],
      ...(provider === 'groq' ? { max_completion_tokens: 1024 } :
        { max_tokens: 2048, temperature: 0, chat_template_kwargs: { enable_thinking: false } }) });
    for (let n = 0; n < 2; n++) {
      let delay = 500;
      let failure: ProviderResult;
      const signal = AbortSignal.timeout(config.timeoutMs ?? 20000);
      try {
        const response = await (config.fetchImpl ?? fetch)(bases[provider] + '/chat/completions', {
          method: 'POST', redirect: 'error', signal, body,
          headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }
        });
        if (response.ok) {
          const reply = await response.json();
          const text = completionText(reply);
          if (text && reply.model === model && (!config.validate || config.validate(text))) {
            const result: ProviderResult = { provider, model, status: 'PASS', text };
            attempts.push({ provider, model, status: 'PASS' });
            return { result, attempts };
          }
          failure = { provider, model, status: 'INVALID_RESPONSE' };
        } else {
          const status = response.status === 429 ? 'RATE_LIMIT' : response.status === 408 ? 'TIMEOUT' : 'HTTP_ERROR';
          failure = { provider, model, status, error: 'HTTP_' + response.status };
          const after = response.headers?.get('retry-after');
          if (after) delay = /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now();
          await response.body?.cancel();
        }
      } catch (error) {
        const name = (error as Error)?.name;
        const timedOut = signal.aborted || name === 'AbortError' || name === 'TimeoutError';
        failure = { provider, model, status: timedOut ? 'TIMEOUT' : name === 'SyntaxError' ? 'INVALID_RESPONSE' : 'UNAVAILABLE' };
      }
      attempts.push(failure);
      // A missing model or a permanent error will not improve on immediate retry.
      if (n || !['RATE_LIMIT', 'TIMEOUT'].includes(failure.status) || !Number.isFinite(delay) || delay > 2000) break;
      await wait(Math.max(0, delay));
    }
  }
  return { result: undefined, attempts };
}
