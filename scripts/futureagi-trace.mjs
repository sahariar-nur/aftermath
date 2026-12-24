import { register, ProjectType } from '@traceai/fi-core';
import { OpenAIInstrumentation } from '@traceai/openai';
import OpenAI from 'openai';
import { loadProjectEnv } from './project-env.mjs';

const { env, envPath, cwd } = await loadProjectEnv();
const required = ['FI_API_KEY', 'FI_SECRET_KEY', 'OPENAI_API_KEY'];
const missing = required.filter(key => !env[key]);
if (missing.length) {
  console.log(JSON.stringify({ status: 'BLOCKED_MISSING_KEY', cwd, envPath, missing }));
  process.exit(2);
}

const tracerProvider = register({ projectType: ProjectType.OBSERVE, projectName: env.FI_PROJECT_NAME || 'aftermath-mission-002' });
const instrumentation = new OpenAIInstrumentation({});
instrumentation.setTracerProvider(tracerProvider);
instrumentation.manuallyInstrument(OpenAI);
const client = new OpenAI({ apiKey: env.OPENAI_API_KEY, baseURL: env.OPENAI_BASE_URL || undefined });
const response = await client.chat.completions.create({ model: env.OPENAI_MODEL || 'gpt-4o-mini', messages: [{ role: 'user', content: 'Reply with exactly OK.' }], max_tokens: 4 });
console.log(JSON.stringify({ status: 'REQUEST_SENT', model: response.model, responseIdPresent: Boolean(response.id), traceProject: env.FI_PROJECT_NAME || 'aftermath-mission-002', envPath }));
