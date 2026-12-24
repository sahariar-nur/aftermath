#!/usr/bin/env node
import path from 'node:path';
import { analyzeRepository, affectedServices } from './engine.js';

const [command = 'analyze', arg1 = '.', ...rest] = process.argv.slice(2);
const root = path.resolve(command === 'stop' ? (rest[0] ?? '.') : arg1);

try {
  const graph = await analyzeRepository(root);
  if (command === 'stop') {
    const service = arg1;
    const affected = affectedServices(graph, service);
    console.log(JSON.stringify({ command: `stop ${service}`, affected, warnings: graph.warnings, traceId: 'see artifacts/traces.jsonl' }, null, 2));
  } else {
    console.log(JSON.stringify({ snapshotId: graph.snapshotId, root: graph.root, nodes: graph.nodes.length, edges: graph.edges.length, warnings: graph.warnings, traceId: 'see artifacts/traces.jsonl' }, null, 2));
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
