import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { verifyDecisionCertificate } from '../dist/mission4.js';

function usage() { console.error('usage: npm run certificate:verify -- --file <certificate> [--repo <repository>] [--commit <commit>] [--root <directory>]'); }
const args = process.argv.slice(2); const fileIndex = args.indexOf('--file');
if (fileIndex < 0 || !args[fileIndex + 1]) { usage(); process.exitCode = 2; }
else {
  try {
    const valueAfter = (flag) => { const index = args.indexOf(flag); return index >= 0 ? args[index + 1] : undefined; };
    const file = path.resolve(args[fileIndex + 1]); const repo = valueAfter('--repo'); const commit = valueAfter('--commit'); const root = valueAfter('--root');
    const key = process.env.AFTERMATH_CERT_HMAC_KEY; const anchor = process.env.AFTERMATH_CERT_TRUST_ANCHOR;
    if (!key || !anchor) throw new Error('AFTERMATH_CERT_HMAC_KEY and AFTERMATH_CERT_TRUST_ANCHOR are required');
    const certificate = JSON.parse(await readFile(file, 'utf8'));
    const result = await verifyDecisionCertificate(certificate, key, { trustAnchorId: anchor, root, expectedRepository: repo, expectedCommit: commit });
    console.log(JSON.stringify({ status: result.ok ? 'PASS' : 'FAIL', file, errors: result.errors, evidence: result.evidence ? { ok: result.evidence.ok, verifiedEvidenceIds: result.evidence.verifiedEvidenceIds, errors: result.evidence.errors } : undefined }));
    if (!result.ok) process.exitCode = 1;
  } catch (error) { console.error(JSON.stringify({ status: 'FAIL', error: error instanceof Error ? error.message : String(error) })); process.exitCode = 1; }
}
