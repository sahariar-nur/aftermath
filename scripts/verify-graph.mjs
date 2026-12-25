import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
const sha = data => createHash('sha256').update(data).digest('hex');
const roots = process.argv.slice(2);
if (!roots.length) throw new Error('usage: node scripts/verify-graph.mjs <repo> [repo...]');
for (const input of roots) {
  const root = await realpath(path.resolve(input)); const graph = JSON.parse(await readFile(path.join(root, 'artifacts', 'graph.json'), 'utf8')); let checked = 0;
  for (const edge of graph.edges) {
    const ev = edge.evidence; const file = path.resolve(root, ev.path);
    if (!file.startsWith(root + path.sep)) throw new Error(`path escape: ${ev.path}`);
    let realFile;
    try {
      realFile = await realpath(file);
    } catch (error) {
      if (error?.code === 'ENOENT') throw new Error(`evidence file missing: ${ev.path}`);
      throw error;
    }
    if (!realFile.startsWith(root + path.sep)) throw new Error(`symlink escape: ${ev.path}`);
    const text = await readFile(realFile, 'utf8'); const lines = text.split(/\r?\n/);
    if (ev.lineStart < 1 || ev.lineEnd < ev.lineStart || ev.lineEnd > lines.length) throw new Error(`line range invalid: ${ev.path}:${ev.lineStart}-${ev.lineEnd}`);
    const snippet = lines.slice(ev.lineStart - 1, ev.lineEnd).join('\n');
    if (`sha256:${sha(snippet)}` !== ev.snippetHash) throw new Error(`snippet hash mismatch: ${ev.path}:${ev.lineStart}`);
    if (`sha256:${sha(lines.join('\n'))}` !== ev.sourceHash) throw new Error(`source hash mismatch: ${ev.path}`);
    checked++;
  }
  console.log(JSON.stringify({ root, snapshotId: graph.snapshotId, nodes: graph.nodes.length, edgesChecked: checked, status: 'PASS' }));
}
