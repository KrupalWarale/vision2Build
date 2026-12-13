export type SpecNodeType =
  | 'client_statement'
  | 'functional_req'
  | 'non_functional_req'
  | 'user_story'
  | 'business_rule'
  | 'component'
  | 'api'
  | 'db_entity'
  | 'acceptance_criteria'
  | 'test_case';

export type NodePriority = 'critical' | 'high' | 'medium' | 'low';

export type NodeStatus =
  | 'draft'
  | 'confirmed'
  | 'proposed'
  | 'needs_review'
  | 'approved'
  | 'deprecated';

export type QualityStatus =
  | 'excellent'
  | 'good'
  | 'needs_review'
  | 'incomplete'
  | 'conflicting';

export type EnrichmentStatus =
  | 'not_enriched'
  | 'enrichment_available'
  | 'enriched'
  | 'needs_verification'
  | 'outdated';

export type EdgeRelationType =
  | 'derives'
  | 'depends_on'
  | 'implements'
  | 'constrained_by'
  | 'reads_writes'
  | 'verifies'
  | 'exposes'
  | 'triggers'
  | 'relates_to';

export interface SourceReference {
  documentName: string;
  section?: string;
  page?: string;
  originalStatement: string;
  isInferred?: boolean;
}

export interface ExternalReference {
  id: string;
  title: string;
  url: string;
  source: string;
  snippet: string;
  retrievedAt: string;
  category: 'official_docs' | 'api_reference' | 'standard' | 'security' | 'article';
}

export interface NodeTechnology {
  id: string;
  name: string;
  category?: string;
  url?: string;
  domain?: string;
  iconUrl?: string;
  snippet?: string;
  source: 'serper' | 'serper_kg';
  fetchedAt: string;
}

export interface EnrichmentSuggestion {
  id: string;
  query: string;
  summary: string;
  technicalDetails: string[];
  securityConsiderations: string[];
  constraintsAndLimits: string[];
  testingRecommendations: string[];
  suggestedDependencies: string[];
  references: ExternalReference[];
  generatedAt: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface NodeVersion {
  version: number;
  title: string;
  description: string;
  detailedContent: string;
  status: NodeStatus;
  priority: NodePriority;
  timestamp: string;
  changeDescription: string;
  changeSource: 'initial_extraction' | 'user_edit' | 'clarification' | 'enrichment' | 'validation_fix' | 'impact_propagation' | 'ai_assistant' | 'restore';
  triggerNodeId?: string;
  approvalStatus: 'approved' | 'pending' | 'rejected';
  previousSnapshot?: {
    title: string;
    description: string;
    detailedContent: string;
  };
}

export interface ValidationIssue {
  id: string;
  nodeId: string;
  category:
    | 'duplicate'
    | 'contradiction'
    | 'ambiguous'
    | 'missing_dependency'
    | 'incomplete_ac'
    | 'untestable'
    | 'missing_functional'
    | 'missing_nfr'
    | 'unlinked'
    | 'missing_traceability';
  severity: 'high' | 'medium' | 'low';
  reason: string;
  suggestedFix?: {
    title: string;
    description: string;
    detailedContent: string;
    rationale: string;
  };
  status: 'open' | 'applied' | 'dismissed';
}

export interface SpecNode {
  id: string;
  type: SpecNodeType;
  title: string;
  description: string;
  detailedContent: string;
  source: SourceReference;
  priority: NodePriority;
  status: NodeStatus;
  qualityScore: number;
  qualityStatus: QualityStatus;
  enrichmentStatus: EnrichmentStatus;
  externalReferences: ExternalReference[];
  pendingEnrichment?: EnrichmentSuggestion;
  technologies?: NodeTechnology[];
  technologiesVersion?: number;
  evidenceNotes?: string[];
  position: { x: number; y: number };
  createdAt: string;
  updatedAt: string;
  version: number;
  versions: NodeVersion[];
}

export interface SpecEdge {
  id: string;
  source: string;
  target: string;
  label: EdgeRelationType;
  description?: string;
  isInferred?: boolean;
  confidence?: number;
}

export interface ClarificationQuestion {
  id: string;
  targetNodeId: string;
  category:
    | 'missing_business_rule'
    | 'ambiguous'
    | 'conflict'
    | 'incomplete_workflow'
    | 'security_performance'
    | 'missing_ac';
  priority: 'critical' | 'high' | 'medium' | 'low';
  question: string;
  context: string;
  suggestedOptions?: string[];
  status: 'open' | 'answered' | 'skipped';
  answer?: string;
  answeredAt?: string;
}

export interface ImpactedNodeProposal {
  nodeId: string;
  nodeTitle: string;
  nodeType: SpecNodeType;
  relationshipKind: 'confirmed_dependency' | 'ai_inferred';
  severity: 'critical' | 'high' | 'medium' | 'low';
  dependencyPath: string[];
  reason: string;
  before: {
    title: string;
    description: string;
    detailedContent: string;
  };
  after: {
    title: string;
    description: string;
    detailedContent: string;
  };
  decision: 'pending' | 'approved' | 'rejected';
}

export interface ImpactSimulation {
  id: string;
  mode: 'what_if' | 'direct_edit';
  triggerNodeId: string;
  triggerNodeTitle: string;
  proposedChangeSummary: string;
  proposedNodeContent: {
    title: string;
    description: string;
    detailedContent: string;
  };
  overallRisk: 'critical' | 'high' | 'medium' | 'low';
  riskExplanation: string;
  recommendedActions: string[];
  impacts: ImpactedNodeProposal[];
  createdAt: string;
  status: 'active' | 'committed' | 'discarded';
}

export interface ProjectVersionSnapshot {
  id: string;
  versionNumber: number;
  label: string;
  description: string;
  timestamp: string;
  source: 'initial' | 'edit' | 'clarification' | 'enrichment' | 'validation' | 'impact_commit' | 'ai_assistant' | 'restore' | 'baseline';
  isBaseline: boolean;
  changedNodeIds: string[];
  nodes: SpecNode[];
  edges: SpecEdge[];
}

export interface ChatActionItem {
  id: string;
  action: 'create_node' | 'update_node' | 'delete_node' | 'create_edge' | 'delete_edge' | 'enrich_nodes' | 'simulate_impact';
  summary: string;
  payload: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  mode: 'read' | 'write';
  content: string;
  timestamp: string;
  referencedNodeIds?: string[];
  toolActions?: Array<{ name: string; status: 'done' | 'pending' | 'error'; detail: string }>;
  proposedPlan?: {
    id: string;
    summary: string;
    actions: ChatActionItem[];
    status: 'pending' | 'approved' | 'rejected' | 'executed';
  };
}

export interface SourceDocument {
  id: string;
  name: string;
  type: 'text' | 'pdf' | 'docx';
  size?: number;
  uploadedAt: string;
  contentPreview: string;
  rawText: string;
}

export interface SerperCacheEntry {
  query: string;
  results: ExternalReference[];
  knowledgeGraph?: {
    title?: string;
    type?: string;
    website?: string;
    imageUrl?: string;
    description?: string;
  };
  fetchedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  details: string;
  nodeIds?: string[];
}

export type ProjectScope = 'auto' | 'frontend_only' | 'mvp' | 'full_stack' | 'production';

export const PROJECT_SCOPE_LABELS: Record<ProjectScope, string> = {
  auto: 'Auto-detect',
  frontend_only: 'Frontend / Prototype',
  mvp: 'Functional MVP',
  full_stack: 'Full-Stack',
  production: 'Production / Enterprise',
};

export interface ProjectRecord {
  id: string;
  name: string;
  description: string;
  scope?: ProjectScope;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
  currentVersion: number;
  approvedBaselineVersion?: number;
  sourceDocuments: SourceDocument[];
  nodes: SpecNode[];
  edges: SpecEdge[];
  clarifications: ClarificationQuestion[];
  validationIssues: ValidationIssue[];
  activeSimulation: ImpactSimulation | null;
  projectVersions: ProjectVersionSnapshot[];
  chatMessages: ChatMessage[];
  auditLog: AuditLogEntry[];
  serperUsage: {
    searchesUsed: number;
    budgetLimit: number;
    cacheHits: number;
    cache: Record<string, SerperCacheEntry>;
  };
}

export const NODE_TYPE_META: Record<
  SpecNodeType,
  { label: string; shortLabel: string; color: string; bgTint: string; prefix: string }
> = {
  client_statement: {
    label: 'Client Statement',
    shortLabel: 'Client',
    color: '#94A3B8',
    bgTint: 'rgba(148, 163, 184, 0.12)',
    prefix: 'CS',
  },
  functional_req: {
    label: 'Functional Requirement',
    shortLabel: 'Func Req',
    color: '#60A5FA',
    bgTint: 'rgba(96, 165, 250, 0.12)',
    prefix: 'FR',
  },
  non_functional_req: {
    label: 'Non-Functional Req',
    shortLabel: 'NFR',
    color: '#D946EF',
    bgTint: 'rgba(217, 70, 239, 0.14)',
    prefix: 'NFR',
  },
  user_story: {
    label: 'User Story',
    shortLabel: 'Story',
    color: '#818CF8',
    bgTint: 'rgba(129, 140, 248, 0.12)',
    prefix: 'US',
  },
  business_rule: {
    label: 'Business Rule',
    shortLabel: 'Rule',
    color: '#F59E0B',
    bgTint: 'rgba(245, 158, 11, 0.12)',
    prefix: 'BR',
  },
  component: {
    label: 'Software Component',
    shortLabel: 'Component',
    color: '#2DD4BF',
    bgTint: 'rgba(45, 212, 191, 0.12)',
    prefix: 'CMP',
  },
  api: {
    label: 'API & Integration',
    shortLabel: 'API',
    color: '#38BDF8',
    bgTint: 'rgba(56, 189, 248, 0.12)',
    prefix: 'API',
  },
  db_entity: {
    label: 'Database Entity',
    shortLabel: 'DB Entity',
    color: '#A78BFA',
    bgTint: 'rgba(167, 139, 250, 0.12)',
    prefix: 'DB',
  },
  acceptance_criteria: {
    label: 'Acceptance Criteria',
    shortLabel: 'AC',
    color: '#34D399',
    bgTint: 'rgba(52, 211, 153, 0.12)',
    prefix: 'AC',
  },
  test_case: {
    label: 'Test Case',
    shortLabel: 'Test',
    color: '#FB7185',
    bgTint: 'rgba(251, 113, 133, 0.12)',
    prefix: 'TC',
  },
};

export const EDGE_RELATION_LABELS: Record<EdgeRelationType, string> = {
  derives: 'derives',
  depends_on: 'depends on',
  implements: 'implements',
  constrained_by: 'constrained by',
  reads_writes: 'reads/writes',
  verifies: 'verifies',
  exposes: 'exposes',
  triggers: 'triggers',
  relates_to: 'relates to',
};

export const STATUS_LABELS: Record<NodeStatus, string> = {
  draft: 'Draft',
  confirmed: 'Confirmed',
  proposed: 'Proposed',
  needs_review: 'Needs Review',
  approved: 'Approved',
  deprecated: 'Deprecated',
};

export const ENRICHMENT_LABELS: Record<EnrichmentStatus, string> = {
  not_enriched: 'Not Enriched',
  enrichment_available: 'Enrichment Available',
  enriched: 'Enriched',
  needs_verification: 'Needs Verification',
  outdated: 'Outdated',
};

export const QUALITY_LABELS: Record<QualityStatus, string> = {
  excellent: 'Excellent',
  good: 'Good',
  needs_review: 'Needs Review',
  incomplete: 'Incomplete',
  conflicting: 'Conflicting',
};
