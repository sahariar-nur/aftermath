import { register, ProjectType } from '@traceai/fi-core';
import { OpenAIInstrumentation } from '@traceai/openai';
import OpenAI from 'openai';
import { loadProjectEnv } from './project-env.mjs';

const { env, envPath, cwd } = await loadProjectEnv();
for (const key of ['FI_API_KEY', 'FI_SECRET_KEY', 'FI_PROJECT_NAME', 'FI_BASE_URL', 'FI_TRACES_URL', 'OPENAI_API_KEY', 'OPENAI_BASE_URL', 'OPENAI_MODEL']) {
  if (env[key] !== undefined) process.env[key] = env[key];
}
const required = ['FI_API_KEY', 'FI_SECRET_KEY'];
const missing = required.filter(key => !env[key]);
if (missing.length) {
  console.log(JSON.stringify({ status: 'BLOCKED_MISSING_KEY', cwd, envPath, missing }));
  process.exit(2);
}

const providerKey = env.OPENAI_API_KEY || env.GROQ_API_KEY;
if (!providerKey) {
  console.log(JSON.stringify({ status: 'BLOCKED_MISSING_MODEL_PROVIDER_KEY', cwd, envPath }));
  process.exit(2);
}
const baseURL = env.OPENAI_API_KEY ? (env.OPENAI_BASE_URL || undefined) : 'https://api.groq.com/openai/v1';
const model = env.OPENAI_API_KEY ? (env.OPENAI_MODEL || 'gpt-4o-mini') : (env.OPENAI_MODEL || 'openai/gpt-oss-20b');
const tracerProvider = register({ projectType: ProjectType.OBSERVE, projectName: env.FI_PROJECT_NAME || 'aftermath-mission-005' });
const instrumentation = new OpenAIInstrumentation({});
instrumentation.setTracerProvider(tracerProvider);
instrumentation.manuallyInstrument(OpenAI);
const client = new OpenAI({ apiKey: providerKey, baseURL });
const response = await client.chat.completions.create({ model, messages: [{ role: 'user', content: 'Reply with exactly OK.' }], max_tokens: 4 });
console.log(JSON.stringify({ status: 'REQUEST_SENT', model: response.model, responseIdPresent: Boolean(response.id), traceProject: env.FI_PROJECT_NAME || 'aftermath-mission-005', modelProvider: env.OPENAI_API_KEY ? 'openai' : 'groq', envPath }));
