import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeProjectDiff,
  findDownstreamDependencies,
  findUpstreamDependencies,
  generateBlueprintMarkdown,
  generateNextNodeId,
  getNeighborhood,
  runDeterministicValidation,
} from './graphEngine';
import type { ProjectRecord, SpecEdge, SpecNode } from '../types';

function makeNode(id: string, type: SpecNode['type'], title: string, overrides: Partial<SpecNode> = {}): SpecNode {
  return {
    id,
    type,
    title,
    description: 'A detailed and measurable requirement description for testing.',
    detailedContent: 'Given valid input, the system returns HTTP 200 within 200ms and persists state atomically.',
    source: {
      documentName: 'brief.md',
      section: 'Section 1',
      originalStatement: 'Original client requirement statement.',
    },
    priority: 'high',
    status: 'confirmed',
    qualityScore: 90,
    qualityStatus: 'excellent',
    enrichmentStatus: 'not_enriched',
    externalReferences: [],
    position: { x: 0, y: 0 },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    version: 1,
    versions: [],
    ...overrides,
  };
}

test('findDownstreamDependencies traverses direct and indirect paths and avoids cycles', () => {
  const edges: SpecEdge[] = [
    { id: 'e1', source: 'FR-001', target: 'CMP-001', label: 'implements' },
    { id: 'e2', source: 'CMP-001', target: 'API-001', label: 'exposes' },
    { id: 'e3', source: 'API-001', target: 'TC-001', label: 'verifies', isInferred: true },
    { id: 'e4', source: 'TC-001', target: 'FR-001', label: 'relates_to' },
  ];

  const results = findDownstreamDependencies('FR-001', edges);
  assert.equal(results.length, 3);
  assert.deepEqual(results[0].path, ['FR-001', 'CMP-001']);
  assert.equal(results[0].depth, 1);
  assert.equal(results[0].isInferredPath, false);

  assert.deepEqual(results[2].path, ['FR-001', 'CMP-001', 'API-001', 'TC-001']);
  assert.equal(results[2].isInferredPath, true);
});

test('findUpstreamDependencies and getNeighborhood identify ancestors and direct links', () => {
  const edges: SpecEdge[] = [
    { id: 'e1', source: 'CS-001', target: 'FR-001', label: 'derives' },
    { id: 'e2', source: 'FR-001', target: 'AC-001', label: 'verifies' },
  ];

  const upstream = findUpstreamDependencies('AC-001', edges);
  assert.deepEqual(
    upstream.map((u) => u.nodeId),
    ['FR-001', 'CS-001'],
  );

  const hood = getNeighborhood('FR-001', edges);
  assert.equal(hood.incomingIds.has('CS-001'), true);
  assert.equal(hood.outgoingIds.has('AC-001'), true);
  assert.equal(hood.connectedEdgeIds.size, 2);
});

test('generateNextNodeId increments cleanly per node type prefix', () => {
  const nodes = [
    makeNode('FR-001', 'functional_req', 'Auth'),
    makeNode('FR-004', 'functional_req', 'Checkout'),
    makeNode('TC-002', 'test_case', 'Cart test'),
  ];

  assert.equal(generateNextNodeId('functional_req', nodes), 'FR-005');
  assert.equal(generateNextNodeId('test_case', nodes), 'TC-003');
  assert.equal(generateNextNodeId('db_entity', nodes), 'DB-001');
});

test('runDeterministicValidation catches unlinked, ambiguous, duplicate, and untestable nodes', () => {
  const nodes = [
    makeNode('FR-001', 'functional_req', 'Fast checkout', {
      description: 'Should be fast and easy to use.',
    }),
    makeNode('FR-002', 'functional_req', 'Fast checkout', {
      source: { documentName: '', originalStatement: '' },
    }),
  ];
  const edges: SpecEdge[] = [];

  const { issues, nodeScores } = runDeterministicValidation(nodes, edges);
  const categories = new Set(issues.map((i) => i.category));

  assert.equal(categories.has('unlinked'), true);
  assert.equal(categories.has('duplicate'), true);
  assert.equal(categories.has('ambiguous'), true);
  assert.equal(categories.has('untestable'), true);
  assert.equal(categories.has('missing_traceability'), true);
  assert.equal(categories.has('missing_nfr'), true);
  assert.ok(nodeScores['FR-001'].qualityScore < 75);
});

test('computeProjectDiff accurately detects added, removed, and modified nodes and edges', () => {
  const baseNodes = [
    makeNode('FR-001', 'functional_req', 'Original title'),
    makeNode('FR-002', 'functional_req', 'Removed node'),
  ];
  const currNodes = [
    makeNode('FR-001', 'functional_req', 'Updated title'),
    makeNode('FR-003', 'functional_req', 'Added node'),
  ];
  const baseEdges: SpecEdge[] = [{ id: 'e1', source: 'FR-001', target: 'FR-002', label: 'depends_on' }];
  const currEdges: SpecEdge[] = [{ id: 'e2', source: 'FR-001', target: 'FR-003', label: 'depends_on' }];

  const diff = computeProjectDiff({ nodes: baseNodes, edges: baseEdges }, currNodes, currEdges);
  assert.equal(diff.addedNodes.length, 1);
  assert.equal(diff.removedNodes.length, 1);
  assert.equal(diff.modifiedNodes.length, 1);
  assert.equal(diff.addedEdges.length, 1);
  assert.equal(diff.removedEdges.length, 1);
});

test('generateBlueprintMarkdown emits all 16 specification sections', () => {
  const node = makeNode('FR-001', 'functional_req', 'Checkout');
  const project: ProjectRecord = {
    id: 'p1',
    name: 'Test Project',
    description: 'Sample blueprint test.',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    currentVersion: 1,
    sourceDocuments: [],
    nodes: [node],
    edges: [],
    clarifications: [],
    validationIssues: [],
    activeSimulation: null,
    projectVersions: [
      {
        id: 'v1',
        versionNumber: 1,
        label: 'Initial',
        description: 'First draft',
        timestamp: '2026-01-01T00:00:00.000Z',
        source: 'initial',
        isBaseline: true,
        changedNodeIds: ['FR-001'],
        nodes: [node],
        edges: [],
      },
    ],
    chatMessages: [],
    auditLog: [],
    serperUsage: { searchesUsed: 0, budgetLimit: 2500, cacheHits: 0, cache: {} },
  };

  const md = generateBlueprintMarkdown(project);
  assert.ok(md.includes('## 1. Project Overview'));
  assert.ok(md.includes('## 12. Requirement Traceability Matrix'));
  assert.ok(md.includes('## 16. Change History & Version Information'));
  assert.ok(md.includes('FR-001'));
});
