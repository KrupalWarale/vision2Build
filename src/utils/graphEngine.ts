import dagre from 'dagre';
import {
  NODE_TYPE_META,
  EDGE_RELATION_LABELS,
  STATUS_LABELS,
  type ProjectRecord,
  type ProjectScope,
  type ProjectVersionSnapshot,
  type QualityStatus,
  type SpecEdge,
  type SpecNode,
  type SpecNodeType,
  type ValidationIssue,
} from '../types.ts';

export interface DependencyPathResult {
  nodeId: string;
  depth: number;
  path: string[];
  edgeLabels: string[];
  isInferredPath: boolean;
}

export function getNeighborhood(
  nodeId: string,
  edges: SpecEdge[],
): { incomingIds: Set<string>; outgoingIds: Set<string>; connectedEdgeIds: Set<string> } {
  const incomingIds = new Set<string>();
  const outgoingIds = new Set<string>();
  const connectedEdgeIds = new Set<string>();

  for (const edge of edges) {
    if (edge.target === nodeId) {
      incomingIds.add(edge.source);
      connectedEdgeIds.add(edge.id);
    }
    if (edge.source === nodeId) {
      outgoingIds.add(edge.target);
      connectedEdgeIds.add(edge.id);
    }
  }

  return { incomingIds, outgoingIds, connectedEdgeIds };
}

export function findDownstreamDependencies(
  startNodeId: string,
  edges: SpecEdge[],
  maxDepth = 6,
): DependencyPathResult[] {
  const outgoing = new Map<string, SpecEdge[]>();
  for (const edge of edges) {
    const list = outgoing.get(edge.source) ?? [];
    list.push(edge);
    outgoing.set(edge.source, list);
  }

  const visited = new Set<string>([startNodeId]);
  const results: DependencyPathResult[] = [];
  const queue: Array<{
    nodeId: string;
    depth: number;
    path: string[];
    edgeLabels: string[];
    isInferredPath: boolean;
  }> = [
    {
      nodeId: startNodeId,
      depth: 0,
      path: [startNodeId],
      edgeLabels: [],
      isInferredPath: false,
    },
  ];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.depth >= maxDepth) continue;

    const nextEdges = outgoing.get(current.nodeId) ?? [];
    for (const edge of nextEdges) {
      if (visited.has(edge.target)) continue;
      visited.add(edge.target);
      const next = {
        nodeId: edge.target,
        depth: current.depth + 1,
        path: [...current.path, edge.target],
        edgeLabels: [...current.edgeLabels, edge.label],
        isInferredPath: current.isInferredPath || Boolean(edge.isInferred),
      };
      results.push(next);
      queue.push(next);
    }
  }

  return results;
}

export function findUpstreamDependencies(
  startNodeId: string,
  edges: SpecEdge[],
  maxDepth = 6,
): DependencyPathResult[] {
  const incoming = new Map<string, SpecEdge[]>();
  for (const edge of edges) {
    const list = incoming.get(edge.target) ?? [];
    list.push(edge);
    incoming.set(edge.target, list);
  }

  const visited = new Set<string>([startNodeId]);
  const results: DependencyPathResult[] = [];
  const queue: Array<{
    nodeId: string;
    depth: number;
    path: string[];
    edgeLabels: string[];
    isInferredPath: boolean;
  }> = [
    {
      nodeId: startNodeId,
      depth: 0,
      path: [startNodeId],
      edgeLabels: [],
      isInferredPath: false,
    },
  ];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.depth >= maxDepth) continue;

    const prevEdges = incoming.get(current.nodeId) ?? [];
    for (const edge of prevEdges) {
      if (visited.has(edge.source)) continue;
      visited.add(edge.source);
      const next = {
        nodeId: edge.source,
        depth: current.depth + 1,
        path: [edge.source, ...current.path],
        edgeLabels: [edge.label, ...current.edgeLabels],
        isInferredPath: current.isInferredPath || Boolean(edge.isInferred),
      };
      results.push(next);
      queue.push(next);
    }
  }

  return results;
}

export function computeAutoLayout(
  nodes: SpecNode[],
  edges: SpecEdge[],
  direction: 'LR' | 'TB' = 'LR',
): SpecNode[] {
  if (nodes.length === 0) return [];

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction,
    nodesep: 56,
    ranksep: 115,
    marginx: 40,
    marginy: 40,
  });

  const nodeWidth = 264;
  const nodeHeight = 112;

  for (const node of nodes) {
    g.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  }
  for (const edge of edges) {
    if (g.hasNode(edge.source) && g.hasNode(edge.target)) {
      g.setEdge(edge.source, edge.target);
    }
  }

  dagre.layout(g);

  return nodes.map((node) => {
    const pos = g.node(node.id);
    if (!pos) return node;
    return {
      ...node,
      position: {
        x: Math.round(pos.x - nodeWidth / 2),
        y: Math.round(pos.y - nodeHeight / 2),
      },
    };
  });
}

export function generateNextNodeId(type: SpecNodeType, nodes: SpecNode[]): string {
  const prefix = NODE_TYPE_META[type].prefix;
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  for (const node of nodes) {
    const match = node.id.match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

const AMBIGUOUS_TERMS = [
  'fast',
  'quickly',
  'soon',
  'easy',
  'simple',
  'user-friendly',
  'scalable',
  'flexible',
  'appropriate',
  'adequate',
  'reasonable',
  'tbd',
  'etc.',
  'as needed',
  'somehow',
  'robust',
  'seamless',
];

export function scoreToQualityStatus(score: number, hasConflict = false): QualityStatus {
  if (hasConflict) return 'conflicting';
  if (score >= 90) return 'excellent';
  if (score >= 75) return 'good';
  if (score >= 55) return 'needs_review';
  return 'incomplete';
}

export function runDeterministicValidation(
  nodes: SpecNode[],
  edges: SpecEdge[],
  scope?: ProjectScope,
): {
  issues: ValidationIssue[];
  nodeScores: Record<string, { qualityScore: number; qualityStatus: QualityStatus }>;
} {
  const issues: ValidationIssue[] = [];
  const connectedCount = new Map<string, number>();
  const outgoingByType = new Map<string, Set<SpecNodeType>>();
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  for (const n of nodes) {
    connectedCount.set(n.id, 0);
    outgoingByType.set(n.id, new Set());
  }

  for (const edge of edges) {
    connectedCount.set(edge.source, (connectedCount.get(edge.source) ?? 0) + 1);
    connectedCount.set(edge.target, (connectedCount.get(edge.target) ?? 0) + 1);
    const targetNode = nodeMap.get(edge.target);
    if (targetNode) {
      outgoingByType.get(edge.source)?.add(targetNode.type);
    }
  }

  // Check duplicate titles
  const seenTitles = new Map<string, string>();
  for (const node of nodes) {
    const normalized = node.title.trim().toLowerCase();
    if (seenTitles.has(normalized)) {
      const existingId = seenTitles.get(normalized)!;
      issues.push({
        id: `val-dup-${node.id}`,
        nodeId: node.id,
        category: 'duplicate',
        severity: 'medium',
        reason: `Title duplicates existing node ${existingId} ("${node.title}"). Consider merging or clarifying scope.`,
        status: 'open',
      });
    } else {
      seenTitles.set(normalized, node.id);
    }
  }

  const hasNfr = nodes.some((n) => n.type === 'non_functional_req');
  const nodeScores: Record<string, { qualityScore: number; qualityStatus: QualityStatus }> = {};

  for (const node of nodes) {
    let score = 95;
    const text = `${node.title} ${node.description} ${node.detailedContent}`.toLowerCase();

    // Unlinked node check
    if ((connectedCount.get(node.id) ?? 0) === 0 && nodes.length > 1) {
      score -= 22;
      issues.push({
        id: `val-unlinked-${node.id}`,
        nodeId: node.id,
        category: 'unlinked',
        severity: 'high',
        reason: `${node.id} has no incoming or outgoing relationships in the specification graph.`,
        status: 'open',
      });
    }

    // Missing source traceability
    if (!node.source?.documentName || !node.source?.originalStatement?.trim()) {
      score -= 15;
      issues.push({
        id: `val-src-${node.id}`,
        nodeId: node.id,
        category: 'missing_traceability',
        severity: 'medium',
        reason: `${node.id} lacks a source document name or original client statement reference.`,
        status: 'open',
      });
    }

    // Ambiguous language check
    const matchedTerms = AMBIGUOUS_TERMS.filter((term) => text.includes(term));
    if (matchedTerms.length > 0 && node.type !== 'client_statement') {
      score -= Math.min(20, matchedTerms.length * 8);
      issues.push({
        id: `val-amb-${node.id}`,
        nodeId: node.id,
        category: 'ambiguous',
        severity: 'medium',
        reason: `Contains vague or non-measurable language (${matchedTerms.slice(0, 3).map((t) => `"${t}"`).join(', ')}). Replace with concrete thresholds or criteria.`,
        status: 'open',
      });
    }

    // Description completeness
    if (node.description.trim().length < 24 || node.detailedContent.trim().length < 40) {
      score -= 18;
      issues.push({
        id: `val-inc-${node.id}`,
        nodeId: node.id,
        category: 'incomplete_ac',
        severity: 'medium',
        reason: `${node.id} has a brief description or sparse detailed content. Expand preconditions, behavior, and edge cases.`,
        status: 'open',
      });
    }

    // Functional req testability check
    if (node.type === 'functional_req') {
      const downstream = findDownstreamDependencies(node.id, edges, 4);
      const hasAc = downstream.some((d) => nodeMap.get(d.nodeId)?.type === 'acceptance_criteria');
      const hasTc = downstream.some((d) => nodeMap.get(d.nodeId)?.type === 'test_case');
      if (!hasAc && !hasTc) {
        score -= 20;
        issues.push({
          id: `val-test-${node.id}`,
          nodeId: node.id,
          category: 'untestable',
          severity: 'high',
          reason: `Functional requirement ${node.id} has no downstream acceptance criteria or test case linked.`,
          status: 'open',
        });
      }
    }

    // NFR coverage note only when project scope expects NFRs (skip for frontend_only prototypes)
    if (!hasNfr && node === nodes[0] && scope !== 'frontend_only') {
      issues.push({
        id: `val-nfr-project`,
        nodeId: node.id,
        category: 'missing_nfr',
        severity: 'medium',
        reason: `Project currently contains no Non-Functional Requirements (latency, availability, security, compliance).`,
        status: 'open',
      });
    }

    score = Math.max(25, Math.min(100, score));
    nodeScores[node.id] = {
      qualityScore: score,
      qualityStatus: scoreToQualityStatus(score),
    };
  }

  return { issues, nodeScores };
}

export interface ProjectDiffResult {
  addedNodes: SpecNode[];
  removedNodes: SpecNode[];
  modifiedNodes: Array<{ before: SpecNode; after: SpecNode }>;
  addedEdges: SpecEdge[];
  removedEdges: SpecEdge[];
}

export function computeProjectDiff(
  baseSnapshot: Pick<ProjectVersionSnapshot, 'nodes' | 'edges'>,
  currentNodes: SpecNode[],
  currentEdges: SpecEdge[],
): ProjectDiffResult {
  const baseNodeMap = new Map(baseSnapshot.nodes.map((n) => [n.id, n]));
  const currNodeMap = new Map(currentNodes.map((n) => [n.id, n]));

  const addedNodes: SpecNode[] = [];
  const removedNodes: SpecNode[] = [];
  const modifiedNodes: Array<{ before: SpecNode; after: SpecNode }> = [];

  for (const node of currentNodes) {
    const prev = baseNodeMap.get(node.id);
    if (!prev) {
      addedNodes.push(node);
    } else if (
      prev.title !== node.title ||
      prev.description !== node.description ||
      prev.detailedContent !== node.detailedContent ||
      prev.status !== node.status ||
      prev.priority !== node.priority
    ) {
      modifiedNodes.push({ before: prev, after: node });
    }
  }

  for (const node of baseSnapshot.nodes) {
    if (!currNodeMap.has(node.id)) {
      removedNodes.push(node);
    }
  }

  const baseEdgeMap = new Map(baseSnapshot.edges.map((e) => [e.id, e]));
  const currEdgeMap = new Map(currentEdges.map((e) => [e.id, e]));

  const addedEdges = currentEdges.filter((e) => !baseEdgeMap.has(e.id));
  const removedEdges = baseSnapshot.edges.filter((e) => !currEdgeMap.has(e.id));

  return { addedNodes, removedNodes, modifiedNodes, addedEdges, removedEdges };
}

export function generateBlueprintMarkdown(project: ProjectRecord): string {
  const byType = (type: SpecNodeType) => project.nodes.filter((n) => n.type === type);
  const labelForNode = (n: SpecNode) =>
    n.status === 'proposed' || n.status === 'draft' || n.status === 'needs_review'
      ? ` [${STATUS_LABELS[n.status].toUpperCase()}]`
      : '';

  const renderSectionNodes = (type: SpecNodeType) => {
    const list = byType(type);
    if (list.length === 0) return '_None defined yet._\n';
    return list
      .map(
        (n) =>
          `### ${n.id}: ${n.title}${labelForNode(n)}\n` +
          `- **Priority:** ${n.priority} · **Status:** ${STATUS_LABELS[n.status]} · **Quality:** ${n.qualityScore}/100 · **Version:** v${n.version}\n` +
          `- **Source:** ${n.source.documentName}${n.source.section ? ` (${n.source.section})` : ''}${n.source.isInferred ? ' [Inferred]' : ''}\n\n` +
          `${n.description}\n\n` +
          `${n.detailedContent}\n`,
      )
      .join('\n');
  };

  const traceabilityRows = project.nodes
    .map((n) => {
      const downstream = project.edges
        .filter((e) => e.source === n.id)
        .map((e) => `${e.target} (${EDGE_RELATION_LABELS[e.label]})`)
        .join(', ');
      return `| ${n.id} | ${NODE_TYPE_META[n.type].shortLabel} | ${n.title} | ${STATUS_LABELS[n.status]} | ${n.source.documentName} | ${downstream || '—'} |`;
    })
    .join('\n');

  const refs = project.nodes.flatMap((n) =>
    n.externalReferences.map((r) => `- **${n.id}** — [${r.title}](${r.url}) (${r.source})`),
  );

  const openQuestions = project.clarifications.filter((q) => q.status !== 'answered');
  const openIssues = project.validationIssues.filter((i) => i.status === 'open');

  return `# ${project.name} — Software Specification Blueprint

> **Project Version:** v${project.currentVersion} · **Baseline:** ${project.approvedBaselineVersion ? `v${project.approvedBaselineVersion}` : 'Unset'} · **Generated:** ${new Date().toISOString()}
> ${project.isSample ? '**Note:** Contains clearly labeled sample demonstration data.\n' : ''}
---

## 1. Project Overview
${project.description}

Total nodes: **${project.nodes.length}** · Total relationships: **${project.edges.length}** · Source documents: **${project.sourceDocuments.length}**

## 2. Problem Statement & Client Objectives
${renderSectionNodes('client_statement')}

## 3. Functional Requirements
${renderSectionNodes('functional_req')}

## 4. Non-Functional Requirements
${renderSectionNodes('non_functional_req')}

## 5. User Roles & User Stories
${renderSectionNodes('user_story')}

## 6. Business Rules & Constraints
${renderSectionNodes('business_rule')}

## 7. System Components & Architecture
${renderSectionNodes('component')}

## 8. API Specifications & Integrations
${renderSectionNodes('api')}

## 9. Database Entities & Relationships
${renderSectionNodes('db_entity')}

## 10. Acceptance Criteria
${renderSectionNodes('acceptance_criteria')}

## 11. Test Cases & Testing Plan
${renderSectionNodes('test_case')}

## 12. Requirement Traceability Matrix
| ID | Type | Title | Status | Source | Downstream Links |
| --- | --- | --- | --- | --- | --- |
${traceabilityRows}

## 13. Dependency Graph Relationships
${project.edges
  .map((e) => `- \`${e.source}\` — **${EDGE_RELATION_LABELS[e.label]}** → \`${e.target}\`${e.isInferred ? ' _(AI-inferred)_' : ''}`)
  .join('\n') || '_No dependencies defined._'}

## 14. External Technical References
${refs.length > 0 ? refs.join('\n') : '_No external technical references attached yet. Use Serper Knowledge Enrichment to attach official docs and standards._'}

## 15. Known Gaps & Unresolved Questions
### Open Clarification Questions (${openQuestions.length})
${openQuestions.map((q) => `- **[${q.priority.toUpperCase()}] (${q.targetNodeId})** ${q.question} _(${q.status})_`).join('\n') || '_None open._'}

### Open Validation Findings (${openIssues.length})
${openIssues.map((i) => `- **[${i.severity.toUpperCase()}] (${i.nodeId})** ${i.reason}`).join('\n') || '_No open validation issues._'}

## 16. Change History & Version Information
${project.projectVersions
  .slice()
  .reverse()
  .map(
    (v) =>
      `- **v${v.versionNumber} — ${v.label}**${v.isBaseline ? ' [APPROVED BASELINE]' : ''} (${v.timestamp.slice(0, 16).replace('T', ' ')}) — ${v.description}`,
  )
  .join('\n')}
`;
}
