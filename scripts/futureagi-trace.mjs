import { register, ProjectType } from '@traceai/fi-core';
import { OpenAIInstrumentation } from '@traceai/openai';
import OpenAI from 'openai';

const required = ['FI_API_KEY', 'FI_SECRET_KEY', 'OPENAI_API_KEY'];
const missing = required.filter(key => !process.env[key]);
if (missing.length) {
  console.log(JSON.stringify({ status: 'BLOCKED_MISSING_KEY', missing }));
  process.exit(2);
}

const tracerProvider = register({ projectType: ProjectType.OBSERVE, projectName: process.env.FI_PROJECT_NAME || 'aftermath-mission-002' });
const instrumentation = new OpenAIInstrumentation({});
instrumentation.setTracerProvider(tracerProvider);
instrumentation.manuallyInstrument(OpenAI);
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, baseURL: process.env.OPENAI_BASE_URL || undefined });
const response = await client.chat.completions.create({ model: process.env.OPENAI_MODEL || 'gpt-4o-mini', messages: [{ role: 'user', content: 'Reply with exactly OK.' }], max_tokens: 4 });
console.log(JSON.stringify({ status: 'REQUEST_SENT', model: response.model, responseIdPresent: Boolean(response.id), traceProject: process.env.FI_PROJECT_NAME || 'aftermath-mission-002' }));
