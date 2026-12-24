import { loadProjectEnv } from './project-env.mjs';

const { env, envPath, cwd } = await loadProjectEnv();
const present = key => Boolean(env[key]);
console.log(`cwd=${cwd}`);
console.log(`env_path=${envPath}`);
for (const key of ['FI_API_KEY', 'FI_SECRET_KEY', 'OPENAI_API_KEY', 'GROQ_API_KEY', 'GEMINI_API_KEY']) {
  console.log(`${key}=${present(key) ? 'present' : 'absent'}`);
}

async function groq() {
  if (!present('GROQ_API_KEY')) return { provider: 'groq', status: 'BLOCKED_MISSING_KEY' };
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { authorization: `Bearer ${env.GROQ_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: 'openai/gpt-oss-20b', messages: [{ role: 'user', content: 'Reply with exactly OK.' }], max_tokens: 4 }) });
  return { provider: 'groq', status: response.ok ? 'PASS' : `HTTP_${response.status}` };
}
async function gemini() {
  if (!present('GEMINI_API_KEY')) return { provider: 'gemini', status: 'BLOCKED_MISSING_KEY' };
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with exactly OK.' }] }], generationConfig: { maxOutputTokens: 4 } }) });
  return { provider: 'gemini', status: response.ok ? 'PASS' : `HTTP_${response.status}` };
}
async function futureAgi() {
  if (!present('FI_API_KEY') || !present('FI_SECRET_KEY')) return { provider: 'futureagi', status: 'BLOCKED_MISSING_FI_KEYS' };
  if (!present('OPENAI_API_KEY') && !present('GROQ_API_KEY')) return { provider: 'futureagi', status: 'BLOCKED_MISSING_MODEL_PROVIDER_KEY' };
  return { provider: 'futureagi', status: 'READY_FOR_TRACE', modelProvider: present('OPENAI_API_KEY') ? 'openai' : 'groq' };
}
for (const check of [groq, gemini, futureAgi]) {
  try { console.log(JSON.stringify(await check())); } catch (error) { console.log(JSON.stringify({ provider: check.name, status: 'ERROR', error: error instanceof Error ? error.message : String(error) })); }
}
