import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { canonicalJson, sha256 } from './mission5.js';

const DOMAIN = 'AFTERMATH-MISSION-005-CERTIFICATE-V1';
export interface Mission5Certificate {
  schemaVersion: 1; certificateId: string; runId: string; repository: string; commit: string;
  fixture: { name: string; provenance: string; codespace: string };
  planHash: string; mutationManifestHash: string; evidenceManifestHash: string;
  predictionComparison: unknown; evaluationResults: unknown; traceReferences: unknown; restartEvidence: unknown;
  verification: { independent: boolean; verifiedAt: string; checks: string[] };
  createdAt: string; integrity: { domain: string; payloadHash: string; signature: string };
}

function payload(certificate: Omit<Mission5Certificate, 'integrity'>): string { return `${DOMAIN}\0${canonicalJson(certificate)}`; }
function sign(value: string, key: string | Buffer): string { return `sha256:${createHmac('sha256', key).update(value).digest('hex')}`; }

export function createMission5Certificate(input: Omit<Mission5Certificate, 'schemaVersion' | 'certificateId' | 'createdAt' | 'integrity'> & { certificateId?: string; createdAt?: string }, key: string | Buffer): Mission5Certificate {
  const base = { ...input, schemaVersion: 1 as const, certificateId: input.certificateId ?? cryptoRandomId(), createdAt: input.createdAt ?? new Date().toISOString() };
  const body = payload(base);
  return { ...base, integrity: { domain: DOMAIN, payloadHash: sha256(body), signature: sign(body, key) } };
}

function cryptoRandomId(): string {
  return createHmac('sha256', `${Date.now()}-${Math.random()}`).update(DOMAIN).digest('hex').slice(0, 32);
}

export function verifyMission5Certificate(certificate: unknown, key: string | Buffer, expected: { runId: string; commit: string; planHash: string; mutationManifestHash: string }): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!certificate || typeof certificate !== 'object' || Array.isArray(certificate)) return { ok: false, errors: ['certificate is not an object'] };
  const value = certificate as Record<string, unknown>;
  for (const field of ['runId', 'repository', 'commit', 'planHash', 'mutationManifestHash', 'evidenceManifestHash', 'predictionComparison', 'evaluationResults', 'traceReferences', 'restartEvidence', 'verification', 'createdAt', 'integrity']) if (!(field in value)) errors.push(`missing ${field}`);
  if (value.runId !== expected.runId) errors.push('run ID mismatch');
  if (value.commit !== expected.commit) errors.push('repository commit mismatch');
  if (value.planHash !== expected.planHash) errors.push('plan hash mismatch');
  if (value.mutationManifestHash !== expected.mutationManifestHash) errors.push('mutation manifest hash mismatch');
  const integrity = value.integrity as Record<string, unknown> | undefined;
  if (!integrity || integrity.domain !== DOMAIN || typeof integrity.payloadHash !== 'string' || typeof integrity.signature !== 'string') errors.push('invalid integrity metadata');
  if (!errors.length && integrity) {
    const { integrity: _ignored, ...body } = value;
    const bodyText = payload(body as Omit<Mission5Certificate, 'integrity'>);
    const actualHash = sha256(bodyText);
    const actualSignature = sign(bodyText, key);
    const recordedSignature = integrity.signature as string;
    if (integrity.payloadHash !== actualHash) errors.push('certificate payload hash mismatch');
    if (recordedSignature.length !== actualSignature.length || !timingSafeEqual(Buffer.from(recordedSignature), Buffer.from(actualSignature))) errors.push('certificate signature mismatch');
  }
  return { ok: errors.length === 0, errors };
}

export async function hashEvidenceFiles(root: string, files: string[]): Promise<string> {
  const entries = [];
  for (const file of [...files].sort()) {
    const relative = file.replaceAll(path.sep, '/');
    const content = await readFile(path.join(root, file));
    entries.push({ path: relative, hash: sha256(content), bytes: content.byteLength });
  }
  return sha256(canonicalJson(entries));
}
