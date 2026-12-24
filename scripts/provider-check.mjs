import { readFile } from 'node:fs/promises';

function loadDotEnv(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) values[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return values;
}
const env = { ...process.env };
try { Object.assign(env, loadDotEnv(await readFile('.env', 'utf8'))); } catch {}
const present = key => Boolean(env[key]);
for (const key of ['FI_API_KEY', 'FI_SECRET_KEY', 'OPENAI_API_KEY', 'GROQ_API_KEY', 'GEMINI_API_KEY']) {
  console.log(`${key}=${present(key) ? 'present' : 'absent'}`);
}

async function groq() {
  if (!present('GROQ_API_KEY')) return { provider: 'groq', status: 'BLOCKED_MISSING_KEY' };
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { authorization: `Bearer ${env.GROQ_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages: [{ role: 'user', content: 'Reply with exactly OK.' }], max_tokens: 4 }) });
  return { provider: 'groq', status: response.ok ? 'PASS' : `HTTP_${response.status}` };
}
async function gemini() {
  if (!present('GEMINI_API_KEY')) return { provider: 'gemini', status: 'BLOCKED_MISSING_KEY' };
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with exactly OK.' }] }], generationConfig: { maxOutputTokens: 4 } }) });
  return { provider: 'gemini', status: response.ok ? 'PASS' : `HTTP_${response.status}` };
}
async function futureAgi() {
  if (!present('FI_API_KEY') || !present('FI_SECRET_KEY') || !present('OPENAI_API_KEY')) return { provider: 'futureagi', status: 'BLOCKED_MISSING_FI_OR_OPENAI_KEY' };
  return { provider: 'futureagi', status: 'BLOCKED_MISSING_TRACEAI_SDK', note: 'Install the official traceAI package in Codespaces, then run the documented traced OpenAI call.' };
}
for (const check of [groq, gemini, futureAgi]) {
  try { console.log(JSON.stringify(await check())); } catch (error) { console.log(JSON.stringify({ provider: check.name, status: 'ERROR', error: error instanceof Error ? error.message : String(error) })); }
}
