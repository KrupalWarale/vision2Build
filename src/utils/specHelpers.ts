import type { ProjectRecord, SpecEdge, SpecNode } from '../types';

const UI_HINT_RE =
  /\b(ui|screen|page|view|portal|catalog|catalogue|search|cart|checkout|login|register|registration|sign in|password reset|receipt|redirect|dashboard|form|browse|shopper|account portal|onboarding|landing|navigation)\b/i;
const BACKEND_ONLY_RE =
  /\b(backend domain service|orchestrator|webhook|worker|cron|sql|migration|queue|gateway|cache|server-side)\b/i;

export function isUserVisibleSpec(spec: SpecNode): boolean {
  if (spec.type === 'user_story') return true;
  if (
    spec.type === 'api' ||
    spec.type === 'db_entity' ||
    spec.type === 'test_case' ||
    spec.type === 'business_rule' ||
    spec.type === 'client_statement'
  ) {
    return false;
  }
  const text = `${spec.title} ${spec.description} ${spec.detailedContent}`;
  if (BACKEND_ONLY_RE.test(text)) return false;
  if (spec.type === 'non_functional_req') {
    return /\b(ui|screen|accessible|accessibility|layout|mobile)\b/i.test(text);
  }
  return UI_HINT_RE.test(text);
}

export interface SwimlaneColumn {
  key: 'client_ui' | 'rules' | 'api' | 'server' | 'data_qa';
  label: string;
  accent: string;
}

export const SWIMLANE_COLUMNS: SwimlaneColumn[] = [
  { key: 'client_ui', label: 'Client UI', accent: '#6366F1' },
  { key: 'rules', label: 'Rules & Scope', accent: '#F59E0B' },
  { key: 'api', label: 'API', accent: '#0284C7' },
  { key: 'server', label: 'Server', accent: '#0D9488' },
  { key: 'data_qa', label: 'Data & QA', accent: '#7C3AED' },
];

export function classifySwimlane(spec: SpecNode): SwimlaneColumn['key'] {
  if (spec.type === 'api') return 'api';
  if (spec.type === 'db_entity' || spec.type === 'test_case') return 'data_qa';
  if (spec.type === 'client_statement' || spec.type === 'business_rule' || spec.type === 'non_functional_req') {
    return 'rules';
  }
  if (isUserVisibleSpec(spec)) return 'client_ui';
  if (spec.type === 'acceptance_criteria') return 'data_qa';
  return 'server';
}

export function computeSwimlanePositions(nodes: SpecNode[]): Record<string, { x: number; y: number }> {
  const colWidth = 310;
  const rowHeight = 148;
  const buckets = new Map<SwimlaneColumn['key'], SpecNode[]>();
  for (const col of SWIMLANE_COLUMNS) {
    buckets.set(col.key, []);
  }
  for (const n of nodes) {
    const key = classifySwimlane(n);
    buckets.get(key)!.push(n);
  }
  const positions: Record<string, { x: number; y: number }> = {};
  SWIMLANE_COLUMNS.forEach((col, colIdx) => {
    const list = buckets.get(col.key) ?? [];
    list.forEach((n, rowIdx) => {
      positions[n.id] = {
        x: 40 + colIdx * colWidth,
        y: 80 + rowIdx * rowHeight,
      };
    });
  });
  return positions;
}

export interface ReadinessBreakdown {
  overall: number;
  approvedPct: number;
  testedPct: number;
  clarifiedPct: number;
  approvedCount: number;
  totalNodes: number;
  openClarifications: number;
}

export function computeReadinessScore(project: ProjectRecord): ReadinessBreakdown {
  const totalNodes = project.nodes.length;
  if (totalNodes === 0) {
    return {
      overall: 0,
      approvedPct: 0,
      testedPct: 0,
      clarifiedPct: 100,
      approvedCount: 0,
      totalNodes: 0,
      openClarifications: 0,
    };
  }
  const approvedCount = project.nodes.filter((n) => n.status === 'approved').length;
  const approvedPct = Math.round((approvedCount / totalNodes) * 100);

  const qaNodeIds = new Set(
    project.nodes
      .filter((n) => n.type === 'test_case' || n.type === 'acceptance_criteria')
      .map((n) => n.id),
  );
  const linkedToQa = new Set<string>();
  for (const e of project.edges) {
    if (qaNodeIds.has(e.source)) linkedToQa.add(e.target);
    if (qaNodeIds.has(e.target)) linkedToQa.add(e.source);
  }
  const reqNodes = project.nodes.filter((n) => n.type === 'functional_req' || n.type === 'non_functional_req');
  const testedCount =
    reqNodes.length > 0
      ? reqNodes.filter((n) => linkedToQa.has(n.id) || n.qualityScore >= 85).length
      : project.nodes.filter((n) => qaNodeIds.has(n.id)).length;
  const testedPct =
    reqNodes.length > 0 ? Math.round((testedCount / reqNodes.length) * 100) : Math.min(100, Math.round((testedCount / totalNodes) * 200));

  const totalClar = project.clarifications.length;
  const openClarifications = project.clarifications.filter((c) => c.status === 'open').length;
  const clarifiedPct =
    totalClar === 0 ? 100 : Math.round(((totalClar - openClarifications) / totalClar) * 100);

  const overall = Math.round(approvedPct * 0.4 + testedPct * 0.3 + clarifiedPct * 0.3);
  return {
    overall,
    approvedPct,
    testedPct,
    clarifiedPct,
    approvedCount,
    totalNodes,
    openClarifications,
  };
}

export function buildTourOrder(nodes: SpecNode[]): SpecNode[] {
  const rank = (n: SpecNode): number => {
    if (n.type === 'client_statement') return 0;
    if (n.type === 'user_story') return 1;
    if (isUserVisibleSpec(n) && n.type === 'functional_req') return 2;
    if (n.type === 'business_rule') return 3;
    if (n.type === 'api') return 4;
    if (n.type === 'component') return 5;
    if (n.type === 'functional_req') return 6;
    if (n.type === 'non_functional_req') return 7;
    if (n.type === 'db_entity') return 8;
    if (n.type === 'acceptance_criteria') return 9;
    return 10;
  };
  return [...nodes].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
}

export function buildPulseSteps(startId: string, edges: SpecEdge[]): { nodeOrder: string[]; edgeIdsByStep: string[][] } {
  const visited = new Set<string>([startId]);
  const nodeOrder: string[] = [startId];
  const edgeIdsByStep: string[][] = [[]];
  let frontier = [startId];

  while (frontier.length > 0 && nodeOrder.length < 24) {
    const nextFrontier: string[] = [];
    const stepEdges: string[] = [];
    for (const src of frontier) {
      for (const e of edges) {
        if (e.source === src && !visited.has(e.target)) {
          visited.add(e.target);
          nextFrontier.push(e.target);
          nodeOrder.push(e.target);
          stepEdges.push(e.id);
        }
      }
    }
    if (stepEdges.length > 0) {
      edgeIdsByStep.push(stepEdges);
    }
    frontier = nextFrontier;
  }
  return { nodeOrder, edgeIdsByStep };
}

export function computeSnapshotDiff(
  baseNodes: SpecNode[],
  currentNodes: SpecNode[],
): { added: Set<string>; modified: Set<string>; removed: SpecNode[] } {
  const baseMap = new Map(baseNodes.map((n) => [n.id, n]));
  const currIds = new Set(currentNodes.map((n) => [n.id][0]));
  const added = new Set<string>();
  const modified = new Set<string>();

  for (const n of currentNodes) {
    const prev = baseMap.get(n.id);
    if (!prev) {
      added.add(n.id);
    } else if (
      prev.title !== n.title ||
      prev.description !== n.description ||
      prev.detailedContent !== n.detailedContent ||
      prev.status !== n.status ||
      prev.priority !== n.priority
    ) {
      modified.add(n.id);
    }
  }
  const removed = baseNodes.filter((n) => !currIds.has(n.id));
  return { added, modified, removed };
}

export type SearchEngineId = 'google' | 'duckduckgo' | 'stackoverflow' | 'mdn' | 'youtube';

export interface SuggestedQuery {
  query: string;
  category: 'learn' | 'tools' | 'architecture' | 'security' | 'testing';
  reason: string;
}

export const SEARCH_ENGINES: Array<{ id: SearchEngineId; label: string }> = [
  { id: 'google', label: 'Google' },
  { id: 'duckduckgo', label: 'DuckDuckGo' },
  { id: 'stackoverflow', label: 'Stack Overflow' },
  { id: 'mdn', label: 'MDN' },
  { id: 'youtube', label: 'YouTube' },
];

export function buildSearchUrl(engine: SearchEngineId, query: string): string {
  const q = encodeURIComponent(query.trim());
  switch (engine) {
    case 'duckduckgo':
      return `https://duckduckgo.com/?q=${q}`;
    case 'stackoverflow':
      return `https://stackoverflow.com/search?q=${q}`;
    case 'mdn':
      return `https://developer.mozilla.org/en-US/search?q=${q}`;
    case 'youtube':
      return `https://www.youtube.com/results?search_query=${q}`;
    case 'google':
    default:
      return `https://www.google.com/search?q=${q}`;
  }
}

export function generateLocalNodeQueries(node: SpecNode): SuggestedQuery[] {
  const text = `${node.title} ${node.description} ${node.detailedContent}`.toLowerCase();
  const cleanTitle = node.title
    .replace(/\([^)]*\)/g, '')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

  const results: SuggestedQuery[] = [
    {
      query: `what is ${cleanTitle}`,
      category: 'learn',
      reason: 'Quick foundational overview and core concepts.',
    },
    {
      query: `${cleanTitle} architecture best practices`,
      category: 'architecture',
      reason: 'Production design patterns and common trade-offs.',
    },
  ];

  const topicRules: Array<{ test: RegExp; items: SuggestedQuery[] }> = [
    {
      test: /\b(concurren|lock|race|seat|inventory|ticket|booking|atomic|mutex|semaphore|high.?traffic|million)\b/,
      items: [
        { query: 'redis distributed lock redlock concurrency', category: 'tools', reason: 'Prevent double-booking across multiple server instances.' },
        { query: 'optimistic vs pessimistic locking database', category: 'architecture', reason: 'Compare row-level contention and throughput strategies.' },
        { query: 'what is concurrency control in distributed systems', category: 'learn', reason: 'Understand race conditions, isolation levels, and deadlocks.' },
        { query: 'k6 load testing concurrent requests', category: 'testing', reason: 'Verify behavior under peak concurrent user spikes.' },
      ],
    },
    {
      test: /\b(pay|stripe|razorpay|checkout|webhook|refund|invoice|billing|upi|card|wallet)\b/,
      items: [
        { query: 'idempotent payment api webhook retry pattern', category: 'architecture', reason: 'Avoid duplicate charges when webhooks or clients retry.' },
        { query: 'pci dss payment security checklist', category: 'security', reason: 'Ensure sensitive card data never touches your servers.' },
        { query: 'webhook signature verification hmac example', category: 'security', reason: 'Protect payment callbacks against spoofing attacks.' },
      ],
    },
    {
      test: /\b(auth|login|oauth|jwt|session|password|sso|rbac|permission|token|signup|register)\b/,
      items: [
        { query: 'oauth2 pkce vs jwt session cookies', category: 'security', reason: 'Choose a secure authentication strategy for web/mobile.' },
        { query: 'refresh token rotation best practices', category: 'security', reason: 'Limit blast radius if a token is stolen.' },
        { query: 'rbac role based access control schema design', category: 'architecture', reason: 'Model roles, permissions, and route guards cleanly.' },
      ],
    },
    {
      test: /\b(cache|redis|cdn|latency|performance|scale|throughput|rate.?limit)\b/,
      items: [
        { query: 'redis cache aside vs write through', category: 'tools', reason: 'Balance read latency with cache invalidation complexity.' },
        { query: 'token bucket vs sliding window rate limiting', category: 'architecture', reason: 'Protect APIs from bursts and abusive traffic.' },
      ],
    },
    {
      test: /\b(database|sql|postgres|mongo|schema|index|migration|db|transaction|entity)\b/,
      items: [
        { query: 'postgresql composite indexing performance guide', category: 'tools', reason: 'Speed up hot queries without excessive write overhead.' },
        { query: 'database transaction isolation levels explained', category: 'learn', reason: 'Choose the right consistency guarantee for writes.' },
      ],
    },
    {
      test: /\b(api|rest|graphql|endpoint|grpc|websocket|realtime|socket)\b/,
      items: [
        { query: 'rest api error handling rfc 9457', category: 'architecture', reason: 'Standardize API error responses across clients.' },
        { query: 'openapi swagger specification best practices', category: 'tools', reason: 'Keep client and server contracts strictly aligned.' },
      ],
    },
    {
      test: /\b(queue|kafka|rabbitmq|worker|async|notification|email|sms|push|event)\b/,
      items: [
        { query: 'kafka vs rabbitmq vs bullmq comparison', category: 'tools', reason: 'Pick the right message broker for background jobs.' },
        { query: 'dead letter queue retry exponential backoff', category: 'architecture', reason: 'Handle transient failures without losing events.' },
      ],
    },
    {
      test: /\b(test|qa|e2e|unit|integration|verify|criteria)\b/,
      items: [
        { query: 'playwright e2e testing best practices', category: 'testing', reason: 'Build reliable automated user-journey tests.' },
        { query: 'contract testing microservices pact', category: 'testing', reason: 'Catch API breaking changes before deployment.' },
      ],
    },
    {
      test: /\b(security|encrypt|tls|cors|xss|csrf|gdpr|compliance|audit|secret)\b/,
      items: [
        { query: 'owasp top 10 mitigation checklist', category: 'security', reason: 'Cover critical web and API vulnerabilities.' },
      ],
    },
  ];

  for (const rule of topicRules) {
    if (rule.test.test(text)) {
      results.push(...rule.items);
    }
  }

  if (node.type === 'test_case' || node.type === 'acceptance_criteria') {
    results.push({
      query: `how to test ${cleanTitle} edge cases`,
      category: 'testing',
      reason: 'Discover boundary and failure scenarios to cover.',
    });
  } else {
    results.push({
      query: `${cleanTitle} implementation example`,
      category: 'tools',
      reason: 'See real-world code patterns and library choices.',
    });
  }

  // Deduplicate and cap at 8
  const seen = new Set<string>();
  return results.filter((item) => {
    const key = item.query.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 8);
}

