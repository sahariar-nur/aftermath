import { createHash } from 'node:crypto';
import { readFile, readdir, stat, lstat, realpath, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'yaml';
import type { DependencyGraph, Evidence, GraphEdge, GraphNode } from './types.js';
import { TraceWriter } from './trace.js';

const VERSION = '0.3.0';
const COMPOSE_NAMES = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml'];
const EXCLUDED_DIRS = new Set(['.git', 'node_modules', 'dist', '.pnpm-store', 'artifacts', 'graphify-out']);
const SECRET_NAMES = /^(\.env(?:\..*)?|.*(?:secret|credential|id_rsa).*$)|.*\.(pem|key)$/i;
const SOURCE_EXTENSIONS = new Set(['.js', '.ts', '.tsx', '.jsx', '.py', '.go', '.java', '.rb', '.sh']);
const CONFIG_EXTENSIONS = new Set(['.json', '.yaml', '.yml', '.toml', '.ini']);

const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const rel = (root: string, file: string) => path.relative(root, file).split(path.sep).join('/');
const escaped = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const within = (root: string, candidate: string) => {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
};
const redact = (line: string) => line.replace(/((?:PASSWORD|TOKEN|SECRET|API_KEY|AUTH|CREDENTIAL)[A-Z0-9_-]*)\s*[:=]\s*(['"]?)[^\s,'"]+\2/gi, '$1=<redacted>');
const isCommentOrDoc = (line: string) => /^\s*(\/\/|#|\/\*|\*|<!--|```)/.test(line);

async function nearestRealpath(candidate: string): Promise<string> {
  let current = candidate;
  while (true) {
    try { return await realpath(current); }
    catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error;
      const parent = path.dirname(current);
      if (parent === current) throw error;
      current = parent;
    }
  }
}

async function walk(root: string): Promise<string[]> {
  const result: string[] = [];
  async function visit(dir: string) {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      if (item.isDirectory() && !EXCLUDED_DIRS.has(item.name)) await visit(path.join(dir, item.name));
      else if (item.isFile() && !SECRET_NAMES.test(item.name)) result.push(path.join(dir, item.name));
    }
  }
  await visit(root);
  return result.sort();
}

function evidence(root: string, file: string, lines: string[], lineStart: number, lineEnd: number, kind: Evidence['kind'], relation: string, confidence: Evidence['confidence'] = 'observed'): Evidence {
  const snippet = lines.slice(lineStart - 1, lineEnd).join('\n');
  const content = lines.join('\n');
  return { path: rel(root, file), lineStart, lineEnd, kind, relation, snippetHash: `sha256:${sha(snippet)}`, sourceHash: `sha256:${sha(content)}`, snippetRedacted: redact(snippet), confidence, extractorVersion: VERSION };
}

function addNode(nodes: Map<string, GraphNode>, node: GraphNode) { if (!nodes.has(node.id)) nodes.set(node.id, node); }
function lineOf(lines: string[], service: string) {
  const index = lines.findIndex(line => new RegExp(`^\\s{2}${escaped(service)}:\\s*$`).test(line));
  return Math.max(1, index + 1);
}
function edgeImpact(): GraphEdge['impact'] { return 'unknown'; }

export async function analyzeRepository(rootInput: string, traceFile?: string): Promise<DependencyGraph> {
  const requestedRoot = path.resolve(rootInput);
  const rootStat = await stat(requestedRoot);
  const root = await realpath(requestedRoot);
  const outputTrace = path.resolve(traceFile ?? path.join(root, 'artifacts', 'traces.jsonl'));
  if (!within(root, outputTrace)) throw new Error(`Trace output must remain inside repository root: ${outputTrace}`);
  const realOutputParent = await nearestRealpath(path.dirname(outputTrace));
  if (!within(root, realOutputParent)) throw new Error(`Trace output must remain inside repository root: ${outputTrace}`);
  try {
    if ((await lstat(outputTrace)).isSymbolicLink()) throw new Error(`Trace output must remain inside repository root: ${outputTrace}`);
    const realOutput = await realpath(outputTrace);
    if (!within(root, realOutput)) throw new Error(`Trace output must remain inside repository root: ${outputTrace}`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error;
  }
  if (!rootStat.isDirectory()) throw new Error(`Repository is not a directory: ${root}`);
  const trace = new TraceWriter(outputTrace);
  const span = await trace.start('dependency_analyze', { root });
  try {
    const files = await walk(root);
    const fileHashes = new Map<string, string>();
    for (const file of files) fileHashes.set(file, `sha256:${sha(await readFile(file))}`);
    const nodes = new Map<string, GraphNode>();
    const edges: GraphEdge[] = [];
    const warnings: string[] = [];
    const composeFiles = files.filter(f => COMPOSE_NAMES.includes(path.basename(f).toLowerCase()));
    const snapshotId = `sha256:${sha(files.map(f => `${rel(root, f)}:${fileHashes.get(f)}`).join('\n'))}`;
    const serviceFiles = new Map<string, string>();
    const serviceBuildRoots = new Map<string, string>();
    const serviceNames = new Set<string>();

    for (const file of composeFiles) {
      const text = await readFile(file, 'utf8');
      const lines = text.split(/\r?\n/);
      const doc = parse(text) as { services?: Record<string, { depends_on?: unknown; build?: string | { context?: string } }> } | null;
      for (const [service, config] of Object.entries(doc?.services ?? {})) {
        serviceNames.add(service); serviceFiles.set(service, file);
        const serviceLine = lineOf(lines, service);
        const build = config?.build;
        const buildContext = typeof build === 'string' ? build : build?.context;
        if (buildContext) {
          const buildRoot = path.resolve(path.dirname(file), buildContext);
          if (within(root, buildRoot)) {
            serviceBuildRoots.set(service, buildRoot);
            if (!files.some(candidate => within(buildRoot, candidate))) warnings.push(`Build context is missing or empty for ${service}: ${buildContext}`);
          }
          else warnings.push(`Build context escapes repository root for ${service}`);
        }
        addNode(nodes, { id: `service:${service}`, type: 'service', file: rel(root, file), lineStart: serviceLine, lineEnd: serviceLine, hash: fileHashes.get(file) ?? `sha256:${sha(service)}` });
        addNode(nodes, { id: `file:${rel(root, file)}`, type: 'file', file: rel(root, file), lineStart: 1, lineEnd: lines.length, hash: fileHashes.get(file) ?? `sha256:${sha(text)}` });
        edges.push({ from: `file:${rel(root, file)}`, to: `service:${service}`, relation: 'declares', impact: edgeImpact(), confidence: 'observed', evidence: evidence(root, file, lines, serviceLine, serviceLine, 'compose_service', `compose->${service}`) });
        const deps = config?.depends_on;
        const depNames = Array.isArray(deps) ? deps : deps && typeof deps === 'object' ? Object.keys(deps as object) : [];
        for (const dep of depNames) {
          const depName = String(dep);
          const depLine = lines.findIndex((line, index) => index >= serviceLine - 1 && (new RegExp(`^\\s{4}${escaped(depName)}:`).test(line) || new RegExp(`^\\s*-\\s*${escaped(depName)}\\s*$`).test(line)));
          const ev = evidence(root, file, lines, serviceLine, depLine >= 0 ? depLine + 1 : serviceLine, 'depends_on', `${service}->${depName}`);
          if (serviceNames.has(depName) || Object.prototype.hasOwnProperty.call(doc?.services ?? {}, depName)) {
            edges.push({ from: `service:${service}`, to: `service:${depName}`, relation: 'depends_on', impact: edgeImpact(), confidence: 'observed', evidence: ev });
          } else {
            addNode(nodes, { id: `unknown:${depName}`, type: 'unknown', file: ev.path, lineStart: ev.lineStart, lineEnd: ev.lineEnd, hash: ev.snippetHash });
            edges.push({ from: `service:${service}`, to: `unknown:${depName}`, relation: 'depends_on', impact: edgeImpact(), confidence: 'unknown', evidence: { ...ev, confidence: 'unknown', kind: 'unknown_reference' } });
            warnings.push(`Unknown compose dependency ${service} -> ${depName}`);
          }
        }
      }
    }
    for (const [service, buildRoot] of serviceBuildRoots) {
      const composeFile = serviceFiles.get(service);
      if (!composeFile) continue;
      const composeText = await readFile(composeFile, 'utf8');
      const composeLines = composeText.split(/\r?\n/);
      const serviceLine = lineOf(composeLines, service);
      for (const file of files.filter(f => within(buildRoot, f))) {
        const fileId = `file:${rel(root, file)}`;
        edges.push({ from: `service:${service}`, to: fileId, relation: 'contains', impact: edgeImpact(), confidence: 'observed', evidence: evidence(root, composeFile, composeLines, serviceLine, serviceLine, 'config_reference', `${service}->${rel(root, file)}`) });
      }
    }
    for (const file of files.filter(f => SOURCE_EXTENSIONS.has(path.extname(f).toLowerCase()) || CONFIG_EXTENSIONS.has(path.extname(f).toLowerCase()))) {
      const text = await readFile(file, 'utf8'); const lines = text.split(/\r?\n/); const fileId = `file:${rel(root, file)}`;
      addNode(nodes, { id: fileId, type: 'file', file: rel(root, file), lineStart: 1, lineEnd: lines.length, hash: fileHashes.get(file) ?? `sha256:${sha(text)}` });
      for (let i = 0; i < lines.length; i++) {
        if (isCommentOrDoc(lines[i])) continue;
        for (const service of serviceNames) {
          if (composeFiles.includes(file) || !new RegExp(`(^|[^A-Za-z0-9_-])${escaped(service)}([^A-Za-z0-9_-]|$)`).test(lines[i])) continue;
          edges.push({ from: fileId, to: `service:${service}`, relation: 'references', impact: edgeImpact(), confidence: 'unknown', evidence: evidence(root, file, lines, i + 1, i + 1, 'source_reference', `${rel(root, file)}->${service}`, 'unknown') });
        }
      }
    }
    if (composeFiles.length === 0) warnings.push('No compose file found; graph contains only discovered file references.');
    const graph: DependencyGraph = { snapshotId, root, nodes: [...nodes.values()], edges, warnings: [...new Set(warnings)] };
    await mkdir(path.dirname(outputTrace), { recursive: true });
    await writeFile(path.join(path.dirname(outputTrace), 'graph.json'), JSON.stringify(graph, null, 2), 'utf8');
    await trace.end(span, 'dependency_analyze', 'ok', { nodes: graph.nodes.length, edges: graph.edges.length, futureAgi: trace.futureAgiStatus() });
    return graph;
  } catch (error) {
    await trace.end(span, 'dependency_analyze', 'error', { message: error instanceof Error ? error.message : String(error), futureAgi: trace.futureAgiStatus() });
    throw error;
  }
}

export function affectedServices(graph: DependencyGraph, service: string): { service: string; relation: string; impact: GraphEdge['impact']; evidence: Evidence }[] {
  const target = `service:${service}`;
  const results: { service: string; relation: string; impact: GraphEdge['impact']; evidence: Evidence }[] = [];
  const queue = [target]; const visited = new Set<string>();
  while (queue.length) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const edge of graph.edges.filter(e => e.to === current)) {
      if (edge.from.startsWith('service:')) {
        results.push({ service: edge.from.slice('service:'.length), relation: edge.relation, impact: edge.impact, evidence: edge.evidence });
        queue.push(edge.from);
      } else if (edge.from.startsWith('file:')) {
        for (const owner of graph.edges.filter(e => e.relation === 'contains' && e.to === edge.from && e.from.startsWith('service:'))) {
          results.push({ service: owner.from.slice('service:'.length), relation: 'source_reference', impact: edge.impact, evidence: edge.evidence });
          queue.push(owner.from);
        }
      }
    }
  }
  const seen = new Set<string>();
  return results.filter(r => { const key = `${r.service}:${r.evidence.path}:${r.evidence.lineStart}`; if (seen.has(key)) return false; seen.add(key); return true; });
}
