import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, symlink } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { analyzeRepository, affectedServices } from '../dist/engine.js';

const tempRoot = path.join(process.cwd(), 'test-tmp');
const execFileAsync = promisify(execFile);
async function tempFixture(prefix) {
  await mkdir(tempRoot, { recursive: true });
  return mkdtemp(path.join(tempRoot, prefix));
}

test('builds compose and source dependency evidence with hashes and lines', async () => {
  const root = await tempFixture('aftermath-fixture-');
  await mkdir(path.join(root, 'app'));
  await writeFile(path.join(root, 'compose.yaml'), 'services:\n  app:\n    depends_on:\n      - redis\n    environment:\n      REDIS_HOST: redis\n  redis:\n    image: redis:7\n');
  await writeFile(path.join(root, 'app', 'client.js'), 'const host = "redis";\n');
  const graph = await analyzeRepository(root, path.join(root, 'artifacts', 'traces.jsonl'));
  assert.ok(graph.nodes.some(n => n.id === 'service:app'));
  assert.ok(graph.edges.some(e => e.from === 'service:app' && e.to === 'service:redis' && e.evidence.lineStart > 0));
  assert.ok(graph.edges.some(e => e.evidence.kind === 'source_reference' && e.evidence.snippetHash.startsWith('sha256:')));
  assert.ok(graph.nodes.every(n => n.file && n.lineStart > 0 && n.lineEnd >= n.lineStart && n.hash.startsWith('sha256:')));
  assert.ok(graph.edges.every(e => e.evidence.path && e.evidence.lineStart > 0 && e.evidence.lineEnd >= e.evidence.lineStart));
  assert.equal(affectedServices(graph, 'redis')[0].service, 'app');
  const trace = await readFile(path.join(root, 'artifacts', 'traces.jsonl'), 'utf8');
  assert.match(trace, /dependency_analyze/);
});

test('does not guess an undeclared dependency', async () => {
  const root = await tempFixture('aftermath-unknown-');
  await writeFile(path.join(root, 'compose.yml'), 'services:\n  app:\n    depends_on:\n      - missing\n');
  const graph = await analyzeRepository(root);
  const edge = graph.edges.find(e => e.to === 'unknown:missing');
  assert.ok(edge);
  assert.equal(edge?.confidence, 'unknown');
  const unknown = graph.nodes.find(n => n.id === 'unknown:missing');
  assert.ok(unknown?.file && unknown.lineStart > 0 && unknown.hash.startsWith('sha256:'));
});

test('skips comments and similar service names, and labels text matches unknown', async () => {
  const root = await tempFixture('aftermath-negative-');
  await writeFile(path.join(root, 'compose.yml'), 'services:\n  redis-cache:\n    image: redis:7\n  app:\n    build: ./app\n');
  await mkdir(path.join(root, 'app'));
  await writeFile(path.join(root, 'app', 'server.js'), '// redis-cache should not count\nconst host = "redis-cache-extra";\nconst actual = "redis-cache";\n');
  const graph = await analyzeRepository(root);
  const refs = graph.edges.filter(e => e.evidence.kind === 'source_reference');
  assert.equal(refs.length, 1);
  assert.equal(refs[0].impact, 'unknown');
  assert.equal(refs[0].evidence.lineStart, 3);
});

test('does not treat an unrelated unused package as a service reference', async () => {
  const root = await tempFixture('aftermath-unused-package-');
  await writeFile(path.join(root, 'compose.yml'), 'services:\n  redis:\n    image: redis:7\n  app:\n    build: ./app\n');
  await mkdir(path.join(root, 'app'));
  await writeFile(path.join(root, 'app', 'package.json'), '{"dependencies":{"lodash":"^4.17.21"}}\n');
  const graph = await analyzeRepository(root);
  assert.equal(graph.edges.filter(e => e.evidence.kind === 'source_reference').length, 0);
  assert.equal(graph.nodes.some(n => n.id === 'service:lodash'), false);
});

test('records missing build context and terminates on dependency cycles', async () => {
  const root = await tempFixture('aftermath-cycle-');
  await writeFile(path.join(root, 'compose.yml'), 'services:\n  a:\n    depends_on: [b]\n    build: ./missing\n  b:\n    depends_on: [a]\n');
  const graph = await analyzeRepository(root);
  assert.ok(graph.warnings.some(w => w.includes('Build context')));
  const affected = affectedServices(graph, 'a');
  assert.ok(affected.some(x => x.service === 'b'));
  assert.ok(affected.length < 5);
});

test('rejects trace output outside the repository root', async () => {
  const root = await tempFixture('aftermath-path-');
  await writeFile(path.join(root, 'compose.yml'), 'services:\n  app:\n    image: node:22\n');
  await assert.rejects(() => analyzeRepository(root, path.join(root, '..', 'outside-traces.jsonl')), /inside repository root/);
});

test('rejects a trace output symlink that resolves outside the repository root', async () => {
  const root = await tempFixture('aftermath-symlink-path-');
  const outside = await tempFixture('aftermath-symlink-outside-');
  await writeFile(path.join(root, 'compose.yml'), 'services:\n  app:\n    image: node:22\n');
  const link = path.join(root, 'trace-link.jsonl');
  await symlink(path.join(outside, 'trace.jsonl'), link);
  await assert.rejects(() => analyzeRepository(root, link), /inside repository root/);
});

test('rejects a graph edge whose cited evidence file is missing', async () => {
  const root = await tempFixture('aftermath-missing-evidence-');
  await mkdir(path.join(root, 'artifacts'));
  await writeFile(path.join(root, 'artifacts', 'graph.json'), JSON.stringify({
    snapshotId: 'sha256:test',
    nodes: [],
    edges: [{ evidence: { path: 'missing.yaml', lineStart: 1, lineEnd: 1, snippetHash: 'sha256:test', sourceHash: 'sha256:test' } }]
  }));
  await assert.rejects(
    () => execFileAsync(process.execPath, ['scripts/verify-graph.mjs', root], { cwd: process.cwd() }),
    /evidence file missing: missing\.yaml/
  );
});
