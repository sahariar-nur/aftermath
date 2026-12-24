export type EvidenceKind = 'compose_service' | 'depends_on' | 'environment' | 'source_reference' | 'config_reference' | 'unknown_reference';

export interface Evidence {
  path: string;
  lineStart: number;
  lineEnd: number;
  kind: EvidenceKind;
  relation: string;
  snippetHash: string;
  sourceHash: string;
  snippetRedacted: string;
  confidence: 'observed' | 'unknown';
  extractorVersion: string;
}

export interface GraphNode { id: string; type: 'service' | 'file' | 'unknown'; file: string; lineStart: number; lineEnd: number; hash: string; }
export interface GraphEdge { from: string; to: string; relation: string; impact: 'crashes' | 'degraded' | 'unknown'; confidence: 'observed' | 'unknown'; evidence: Evidence; }
export interface DependencyGraph { snapshotId: string; root: string; nodes: GraphNode[]; edges: GraphEdge[]; warnings: string[]; }
