import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  ChatActionItem,
  ChatMessage,
  ClarificationQuestion,
  EnrichmentSuggestion,
  ExternalReference,
  ImpactedNodeProposal,
  ProjectRecord,
  ProjectScope,
  SpecEdge,
  SpecNode,
  SpecNodeType,
  ValidationIssue,
} from '../src/types.ts';
import type { DependencyPathResult } from '../src/utils/graphEngine.ts';
import {
  getCachedEnrichment,
  getCachedNodeQueries,
  getCachedTechIdentification,
  getNodeContentHash,
  hashText,
  setCachedEnrichment,
  setCachedNodeQueries,
  setCachedTechIdentification,
} from './cache.ts';

// Lightest free-tier model (defaults to ThinkingLevel.MINIMAL = 0 thinking tokens)
const LITE_MODEL = process.env.GEMINI_LITE_MODEL || 'gemini-3.5-flash-lite';
// Standard free-tier flash model used only for complex structural extraction/write-planning
const STANDARD_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Please check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRetryableError(err: unknown): { retryable: boolean; isRateLimit: boolean } {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  const isRateLimit = status === 429 || /\b429\b|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg);
  const isTransient = status === 503 || status === 502 || /\b(503|502)\b|UNAVAILABLE|overloaded/i.test(msg);
  return { retryable: isRateLimit || isTransient, isRateLimit };
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: {
    model: string;
    contents: string;
    config: Record<string, unknown>;
  },
) {
  let currentModel = params.model;
  let currentConfig = { ...params.config };

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await ai.models.generateContent({
        model: currentModel,
        contents: params.contents,
        config: currentConfig,
      });
    } catch (err) {
      const { retryable, isRateLimit } = isRetryableError(err);
      if (!retryable || attempt === 2) throw err;

      // If standard model hits free-tier rate/quota limit, downgrade to lighter model
      if (isRateLimit && currentModel !== LITE_MODEL) {
        currentModel = LITE_MODEL;
        delete currentConfig.thinkingConfig;
      }

      const delayMs = 1200 * (attempt + 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw new Error('Failed to generate Gemini response.');
}

function clip(text: string | undefined, max: number): string {
  if (!text) return '';
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    try {
      const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      return JSON.parse(cleaned) as T;
    } catch {
      return fallback;
    }
  }
}

export interface ExtractionResult {
  nodes: Array<{
    id: string;
    type: SpecNodeType;
    title: string;
    description: string;
    detailedContent: string;
    priority: 'critical' | 'high' | 'medium' | 'low';
    status: 'draft' | 'confirmed' | 'proposed' | 'needs_review';
    source: {
      documentName: string;
      section?: string;
      page?: string;
      originalStatement: string;
      isInferred: boolean;
    };
  }>;
  edges: Array<{
    source: string;
    target: string;
    label: SpecEdge['label'];
    isInferred: boolean;
    description?: string;
  }>;
  clarifications: Array<{
    targetNodeId: string;
    category: ClarificationQuestion['category'];
    priority: ClarificationQuestion['priority'];
    question: string;
    context: string;
    suggestedOptions: string[];
  }>;
}

const SCOPE_PROMPT_LABEL: Record<ProjectScope, string> = {
  auto: 'Auto-detect from description (never over-engineer simple apps)',
  frontend_only: 'Frontend/Prototype only (UI, flows, mock state; no backend/DB)',
  mvp: 'Functional MVP (essential UI + minimal needed API/storage)',
  full_stack: 'Full-stack (UI, backend, DB, integrations)',
  production: 'Production/Enterprise (security, scale, reliability, observability)',
};

export async function extractRequirementsWithGemini(params: {
  projectName: string;
  projectDescription: string;
  scope?: ProjectScope;
  documents: Array<{ name: string; text: string }>;
}): Promise<ExtractionResult> {
  const ai = getClient();
  const scope: ProjectScope = params.scope || 'auto';

  // Cap combined source material to 14,000 chars and compact whitespace to save input tokens
  let budget = 14000;
  const docChunks: string[] = [];
  for (let i = 0; i < params.documents.length && budget > 0; i++) {
    const d = params.documents[i];
    const cleanText = d.text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    const slice = cleanText.slice(0, budget);
    budget -= slice.length;
    docChunks.push(`--- DOC ${i + 1}: ${d.name} ---\n${slice}`);
  }
  const docContext = docChunks.join('\n\n');
  const totalInputLen = params.projectDescription.length + docContext.length;

  // Use lite model for simple scopes or short briefs; standard flash with LOW thinking for complex specs
  const useLite = scope === 'frontend_only' || scope === 'mvp' || totalInputLen < 1000;

  const prompt = `Transform the project brief and documents into a concise, accurate, connected software specification graph.

PROJECT: ${params.projectName}
SCOPE: ${SCOPE_PROMPT_LABEL[scope]}
DESCRIPTION: ${params.projectDescription}

SOURCES:
${docContext}

RULES:
1. Respect SCOPE. Never force queues, RBAC, DBs, or APIs into frontend/simple apps. Distinguish client vs server clearly.
2. Node types: client_statement, user_story, functional_req, non_functional_req, business_rule, component, api, db_entity, acceptance_criteria, test_case.
3. Generate only meaningful, non-filler nodes with concise description (1-2 sentences) and actionable detailedContent.
4. Connect valid workflows with edges: derives, depends_on, implements, constrained_by, reads_writes, verifies, exposes, triggers, relates_to. Every edge must reference generated node IDs.
5. Preserve source.documentName, source.originalStatement, and set source.isInferred=true only for AI-inferred items.`;

  const config: Record<string, unknown> = {
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        nodes: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              type: {
                type: Type.STRING,
                enum: [
                  'client_statement',
                  'functional_req',
                  'non_functional_req',
                  'user_story',
                  'business_rule',
                  'component',
                  'api',
                  'db_entity',
                  'acceptance_criteria',
                  'test_case',
                ],
              },
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              detailedContent: { type: Type.STRING },
              priority: { type: Type.STRING, enum: ['critical', 'high', 'medium', 'low'] },
              status: { type: Type.STRING, enum: ['draft', 'confirmed', 'proposed', 'needs_review'] },
              source: {
                type: Type.OBJECT,
                properties: {
                  documentName: { type: Type.STRING },
                  section: { type: Type.STRING },
                  page: { type: Type.STRING },
                  originalStatement: { type: Type.STRING },
                  isInferred: { type: Type.BOOLEAN },
                },
                required: ['documentName', 'originalStatement', 'isInferred'],
              },
            },
            required: ['id', 'type', 'title', 'description', 'detailedContent', 'priority', 'status', 'source'],
          },
        },
        edges: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              source: { type: Type.STRING },
              target: { type: Type.STRING },
              label: {
                type: Type.STRING,
                enum: [
                  'derives',
                  'depends_on',
                  'implements',
                  'constrained_by',
                  'reads_writes',
                  'verifies',
                  'exposes',
                  'triggers',
                  'relates_to',
                ],
              },
              isInferred: { type: Type.BOOLEAN },
              description: { type: Type.STRING },
            },
            required: ['source', 'target', 'label', 'isInferred'],
          },
        },
      },
      required: ['nodes', 'edges'],
    },
  };

  if (!useLite) {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  }

  const response = await generateWithFallback(ai, {
    model: useLite ? LITE_MODEL : STANDARD_MODEL,
    contents: prompt,
    config,
  });

  const parsed = safeJsonParse<Partial<ExtractionResult>>(response.text, { nodes: [], edges: [] });
  return {
    nodes: parsed.nodes ?? [],
    edges: parsed.edges ?? [],
    clarifications: [],
  };
}

export async function generateClarificationsWithGemini(
  nodes: SpecNode[],
  edges: SpecEdge[],
  existingQuestions: string[] = [],
): Promise<Array<Omit<ClarificationQuestion, 'id' | 'status'>>> {
  if (nodes.length === 0) return [];
  const ai = getClient();

  const nodeDigest = nodes
    .map((n) => `${n.id}|${n.type}|${n.status}|${n.priority}: ${n.title} — ${clip(n.description, 110)}`)
    .join('\n');
  const edgeDigest = edges.map((e) => `${e.source}->${e.target}`).join(', ');
  const existingDigest = existingQuestions.slice(0, 12).map((q) => `- ${clip(q, 90)}`).join('\n');

  const response = await generateWithFallback(ai, {
    model: LITE_MODEL,
    contents: `Find up to 5 highest-impact unresolved gaps (missing business rules, ambiguity, conflicts, security/performance, missing AC) in this spec graph. Skip minor filler and do NOT repeat existing questions. Return [] if none are needed.

Nodes:
${nodeDigest}

Edges: ${edgeDigest || 'None'}
${existingDigest ? `\nExisting Questions (do not repeat):\n${existingDigest}` : ''}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            targetNodeId: { type: Type.STRING },
            category: {
              type: Type.STRING,
              enum: [
                'missing_business_rule',
                'ambiguous',
                'conflict',
                'incomplete_workflow',
                'security_performance',
                'missing_ac',
              ],
            },
            priority: { type: Type.STRING, enum: ['critical', 'high', 'medium', 'low'] },
            question: { type: Type.STRING },
            context: { type: Type.STRING },
            suggestedOptions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['targetNodeId', 'category', 'priority', 'question', 'context', 'suggestedOptions'],
        },
      },
    },
  });

  return safeJsonParse(response.text, []);
}

export async function enhanceValidationWithGemini(
  nodes: SpecNode[],
  deterministicIssues: ValidationIssue[],
): Promise<ValidationIssue[]> {
  if (nodes.length === 0) return [];
  const ai = getClient();

  const flaggedIds = new Set(deterministicIssues.map((i) => i.nodeId));
  const nodeDigest = nodes
    .map((n) => {
      const needsDetail = flaggedIds.has(n.id) || n.status === 'draft' || n.status === 'needs_review';
      const detail = needsDetail ? ` | ${clip(n.detailedContent, 120)}` : '';
      return `${n.id}|${n.type}|${n.status}: ${n.title} — ${clip(n.description, 110)}${detail}`;
    })
    .join('\n');

  const issueDigest = deterministicIssues
    .slice(0, 8)
    .map((i) => `- (${i.nodeId}) [${i.category}] ${clip(i.reason, 110)}`)
    .join('\n');

  const response = await generateWithFallback(ai, {
    model: LITE_MODEL,
    contents: `Audit this software specification for genuine contradictions, untestable wording, missing dependencies, or upgrades to existing findings. Return concise, actionable findings with concrete suggestedFix improvements (no filler, no invented business decisions).

Nodes:
${nodeDigest}

Existing findings:
${issueDigest || 'None'}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            nodeId: { type: Type.STRING },
            category: {
              type: Type.STRING,
              enum: [
                'duplicate',
                'contradiction',
                'ambiguous',
                'missing_dependency',
                'incomplete_ac',
                'untestable',
                'missing_functional',
                'missing_nfr',
                'unlinked',
                'missing_traceability',
              ],
            },
            severity: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
            reason: { type: Type.STRING },
            suggestedFix: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                detailedContent: { type: Type.STRING },
                rationale: { type: Type.STRING },
              },
              required: ['title', 'description', 'detailedContent', 'rationale'],
            },
          },
          required: ['nodeId', 'category', 'severity', 'reason', 'suggestedFix'],
        },
      },
    },
  });

  const aiItems = safeJsonParse<
    Array<{
      nodeId: string;
      category: ValidationIssue['category'];
      severity: ValidationIssue['severity'];
      reason: string;
      suggestedFix: ValidationIssue['suggestedFix'];
    }>
  >(response.text, []);

  return aiItems.map((item, idx) => ({
    id: `val-ai-${Date.now()}-${idx}`,
    nodeId: item.nodeId,
    category: item.category,
    severity: item.severity,
    reason: item.reason,
    suggestedFix: item.suggestedFix,
    status: 'open',
  }));
}

export async function synthesizeEnrichmentWithGemini(params: {
  node: SpecNode;
  query: string;
  references: ExternalReference[];
  pageExcerpts: Array<{ url: string; excerpt: string }>;
}): Promise<EnrichmentSuggestion> {
  const enrichCacheKey = hashText(
    `${getNodeContentHash(params.node)}|${params.query.trim().toLowerCase()}|${params.references
      .slice(0, 4)
      .map((r) => r.url)
      .join(',')}`,
  );
  const cachedEnrich = getCachedEnrichment(enrichCacheKey);
  if (cachedEnrich) {
    return {
      ...cachedEnrich,
      id: `enr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      references: params.references,
      generatedAt: new Date().toISOString(),
      status: 'pending',
    };
  }

  const ai = getClient();
  const refText = params.references
    .slice(0, 4)
    .map((r, i) => `[${i + 1}] ${r.title} (${r.url}): ${clip(r.snippet, 180)}`)
    .join('\n');
  const excerptText = params.pageExcerpts
    .slice(0, 1)
    .map((e) => `Excerpt (${e.url}): ${clip(e.excerpt, 450)}`)
    .join('\n');

  const response = await generateWithFallback(ai, {
    model: LITE_MODEL,
    contents: `Enrich this spec node using retrieved docs. Keep client requirements intact. Be concise (max 3 bullets per list).

Node: ${params.node.id} [${params.node.type}] — ${params.node.title}
Desc: ${clip(params.node.description, 160)}
Details: ${clip(params.node.detailedContent, 350)}

Query: ${params.query}
Refs:
${refText}
${excerptText ? `\n${excerptText}` : ''}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          technicalDetails: { type: Type.ARRAY, items: { type: Type.STRING } },
          securityConsiderations: { type: Type.ARRAY, items: { type: Type.STRING } },
          constraintsAndLimits: { type: Type.ARRAY, items: { type: Type.STRING } },
          testingRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
          suggestedDependencies: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'summary',
          'technicalDetails',
          'securityConsiderations',
          'constraintsAndLimits',
          'testingRecommendations',
          'suggestedDependencies',
        ],
      },
    },
  });

  const parsed = safeJsonParse<{
    summary: string;
    technicalDetails: string[];
    securityConsiderations: string[];
    constraintsAndLimits: string[];
    testingRecommendations: string[];
    suggestedDependencies: string[];
  }>(response.text, {
    summary: 'External references retrieved for manual review.',
    technicalDetails: [],
    securityConsiderations: [],
    constraintsAndLimits: [],
    testingRecommendations: [],
    suggestedDependencies: [],
  });

  const suggestion: EnrichmentSuggestion = {
    id: `enr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    query: params.query,
    ...parsed,
    references: params.references,
    generatedAt: new Date().toISOString(),
    status: 'pending',
  };
  setCachedEnrichment(enrichCacheKey, suggestion);
  return suggestion;
}

export async function analyzeImpactWithGemini(params: {
  triggerNode: SpecNode;
  proposedNodeContent: { title: string; description: string; detailedContent: string };
  proposedChangeSummary: string;
  downstream: DependencyPathResult[];
  allNodes: SpecNode[];
}): Promise<{
  overallRisk: 'critical' | 'high' | 'medium' | 'low';
  riskExplanation: string;
  recommendedActions: string[];
  impacts: ImpactedNodeProposal[];
}> {
  const ai = getClient();
  const nodeMap = new Map(params.allNodes.map((n) => [n.id, n]));

  const candidateList = params.downstream.slice(0, 10).map((d) => {
    const n = nodeMap.get(d.nodeId);
    return {
      nodeId: d.nodeId,
      type: n?.type ?? 'functional_req',
      title: n?.title ?? d.nodeId,
      description: clip(n?.description, 140),
      detailedContent: clip(n?.detailedContent, 180),
      path: d.path,
      isInferredPath: d.isInferredPath,
    };
  });

  const useLite = candidateList.length <= 4;
  const config: Record<string, unknown> = {
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        overallRisk: { type: Type.STRING, enum: ['critical', 'high', 'medium', 'low'] },
        riskExplanation: { type: Type.STRING },
        recommendedActions: { type: Type.ARRAY, items: { type: Type.STRING } },
        impacts: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              nodeId: { type: Type.STRING },
              severity: { type: Type.STRING, enum: ['critical', 'high', 'medium', 'low'] },
              reason: { type: Type.STRING },
              afterTitle: { type: Type.STRING },
              afterDescription: { type: Type.STRING },
              afterDetailedContent: { type: Type.STRING },
            },
            required: ['nodeId', 'severity', 'reason', 'afterTitle', 'afterDescription', 'afterDetailedContent'],
          },
        },
      },
      required: ['overallRisk', 'riskExplanation', 'recommendedActions', 'impacts'],
    },
  };
  if (!useLite) {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  }

  const response = await generateWithFallback(ai, {
    model: useLite ? LITE_MODEL : STANDARD_MODEL,
    contents: `Change Impact Analysis. Only include candidate nodes that genuinely require updates/review.

TRIGGER: ${params.triggerNode.id} [${params.triggerNode.type}]
BEFORE: ${params.triggerNode.title} | ${clip(params.triggerNode.description, 160)} | ${clip(params.triggerNode.detailedContent, 360)}
AFTER (${params.proposedChangeSummary}): ${params.proposedNodeContent.title} | ${clip(params.proposedNodeContent.description, 160)} | ${clip(params.proposedNodeContent.detailedContent, 360)}

CANDIDATES:
${JSON.stringify(candidateList)}`,
    config,
  });

  const parsed = safeJsonParse<{
    overallRisk: 'critical' | 'high' | 'medium' | 'low';
    riskExplanation: string;
    recommendedActions: string[];
    impacts: Array<{
      nodeId: string;
      severity: 'critical' | 'high' | 'medium' | 'low';
      reason: string;
      afterTitle: string;
      afterDescription: string;
      afterDetailedContent: string;
    }>;
  }>(response.text, {
    overallRisk: 'medium',
    riskExplanation: 'Review downstream dependent nodes manually.',
    recommendedActions: [],
    impacts: [],
  });

  const downMap = new Map(params.downstream.map((d) => [d.nodeId, d]));
  const impacts: ImpactedNodeProposal[] = parsed.impacts
    .filter((i) => nodeMap.has(i.nodeId))
    .map((i) => {
      const target = nodeMap.get(i.nodeId)!;
      const dep = downMap.get(i.nodeId);
      return {
        nodeId: target.id,
        nodeTitle: target.title,
        nodeType: target.type,
        relationshipKind: dep?.isInferredPath ? 'ai_inferred' : 'confirmed_dependency',
        severity: i.severity,
        dependencyPath: dep?.path ?? [params.triggerNode.id, target.id],
        reason: i.reason,
        before: {
          title: target.title,
          description: target.description,
          detailedContent: target.detailedContent,
        },
        after: {
          title: i.afterTitle,
          description: i.afterDescription,
          detailedContent: i.afterDetailedContent,
        },
        decision: 'pending',
      };
    });

  return {
    overallRisk: parsed.overallRisk,
    riskExplanation: parsed.riskExplanation,
    recommendedActions: parsed.recommendedActions,
    impacts,
  };
}

export async function runAssistantWithGemini(params: {
  mode: 'read' | 'write';
  message: string;
  history: ChatMessage[];
  project: ProjectRecord;
}): Promise<{
  reply: string;
  referencedNodeIds: string[];
  proposedPlan?: {
    summary: string;
    actions: ChatActionItem[];
  };
}> {
  const ai = getClient();
  const { project } = params;

  const nodesContext = (project.nodes ?? [])
    .map((n) => `${n.id}|${n.type}|${n.status}|${n.priority}: ${n.title} — ${clip(n.description, 95)}`)
    .join('\n');
  const edgesContext = (project.edges ?? [])
    .map((e) => `${e.source}-[${e.label}]->${e.target}`)
    .join(', ');
  const historyDigest = (params.history ?? [])
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'U' : 'A'}: ${clip(m.content, 180)}`)
    .join('\n');

  if (params.mode === 'read') {
    const openClarifications = (project.clarifications ?? [])
      .filter((c) => c.status === 'open')
      .slice(0, 6)
      .map((c) => `- (${c.targetNodeId}) ${clip(c.question, 90)}`)
      .join('\n');
    const openIssues = (project.validationIssues ?? [])
      .filter((i) => i.status === 'open')
      .slice(0, 6)
      .map((i) => `- (${i.nodeId}) ${clip(i.reason, 90)}`)
      .join('\n');

    const response = await generateWithFallback(ai, {
      model: LITE_MODEL,
      contents: `READ MODE assistant (read-only, never propose edits). Answer concisely using ONLY this graph and cite node IDs.

Project: ${project.name} (v${project.currentVersion})
Nodes (${project.nodes.length}):
${nodesContext}
Edges: ${edgesContext || 'None'}
${openClarifications ? `Clarifications:\n${openClarifications}` : ''}
${openIssues ? `Issues:\n${openIssues}` : ''}
${historyDigest ? `History:\n${historyDigest}` : ''}

Q: ${params.message}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            referencedNodeIds: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['reply', 'referencedNodeIds'],
        },
      },
    });
    return safeJsonParse(response.text, { reply: 'Unable to read project context.', referencedNodeIds: [] });
  }

  // WRITE MODE — generates structured modification plan requiring user approval
  const writeNodesContext = (project.nodes ?? [])
    .map(
      (n) =>
        `${n.id}|${n.type}|${n.status}|${n.priority}: ${n.title} — ${clip(n.description, 100)} [details: ${clip(n.detailedContent, 95)}]`,
    )
    .join('\n');

  const response = await generateWithFallback(ai, {
    model: STANDARD_MODEL,
    contents: `WRITE MODE assistant. Generate an approval-gated modification plan (do NOT claim changes are already saved).

RULES:
1. MODIFY OVER CREATE: Inspect existing Nodes first. When the user asks to change, restrict, enhance, fix, or add behavior to an existing feature/flow/API/rule, use nodesToUpdate on the relevant existing nodeId(s) with complete updated title, description, and detailedContent. Only use nodesToCreate for a genuinely distinct missing entity (e.g. a new rule/API/entity/test).
2. ALWAYS CONNECT NEW NODES: Every item in nodesToCreate MUST have a unique tempId (e.g. "NEW-1") AND at least one edge in edgesToCreate linking it to existing node IDs or other tempIds using valid labels (derives, depends_on, implements, constrained_by, reads_writes, verifies, exposes, triggers, relates_to). Never leave a created node disconnected.
3. NO STUBS: Every nodesToCreate and nodesToUpdate item must contain real, concrete title, description, and detailedContent (never placeholders).
4. CLEAN WIRING: Use edgesToCreate to connect nodes and edgesToDelete to remove wrong/stale edges. Do not duplicate existing edges.

Project: ${project.name} (v${project.currentVersion})
Nodes (${project.nodes.length}):
${writeNodesContext}
Existing Edges: ${edgesContext || 'None'}
${historyDigest ? `History:\n${historyDigest}` : ''}

Instruction: ${params.message}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          referencedNodeIds: { type: Type.ARRAY, items: { type: Type.STRING } },
          planSummary: { type: Type.STRING },
          nodesToUpdate: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                nodeId: { type: Type.STRING },
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                detailedContent: { type: Type.STRING },
                priority: { type: Type.STRING, enum: ['critical', 'high', 'medium', 'low'] },
                status: {
                  type: Type.STRING,
                  enum: ['draft', 'confirmed', 'proposed', 'needs_review', 'approved', 'deprecated'],
                },
                summary: { type: Type.STRING },
              },
              required: ['nodeId', 'title', 'description', 'detailedContent', 'summary'],
            },
          },
          nodesToCreate: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                tempId: { type: Type.STRING },
                type: {
                  type: Type.STRING,
                  enum: [
                    'client_statement',
                    'functional_req',
                    'non_functional_req',
                    'user_story',
                    'business_rule',
                    'component',
                    'api',
                    'db_entity',
                    'acceptance_criteria',
                    'test_case',
                  ],
                },
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                detailedContent: { type: Type.STRING },
                priority: { type: Type.STRING, enum: ['critical', 'high', 'medium', 'low'] },
                status: {
                  type: Type.STRING,
                  enum: ['draft', 'confirmed', 'proposed', 'needs_review', 'approved', 'deprecated'],
                },
                summary: { type: Type.STRING },
              },
              required: ['tempId', 'type', 'title', 'description', 'detailedContent', 'priority', 'status', 'summary'],
            },
          },
          nodesToDelete: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                nodeId: { type: Type.STRING },
                summary: { type: Type.STRING },
              },
              required: ['nodeId', 'summary'],
            },
          },
          edgesToCreate: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                source: { type: Type.STRING },
                target: { type: Type.STRING },
                label: {
                  type: Type.STRING,
                  enum: [
                    'derives',
                    'depends_on',
                    'implements',
                    'constrained_by',
                    'reads_writes',
                    'verifies',
                    'exposes',
                    'triggers',
                    'relates_to',
                  ],
                },
                summary: { type: Type.STRING },
              },
              required: ['source', 'target', 'label', 'summary'],
            },
          },
          edgesToDelete: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                source: { type: Type.STRING },
                target: { type: Type.STRING },
                summary: { type: Type.STRING },
              },
              required: ['source', 'target', 'summary'],
            },
          },
          nodeIdsToEnrich: { type: Type.ARRAY, items: { type: Type.STRING } },
          impactSimulation: {
            type: Type.OBJECT,
            properties: {
              nodeId: { type: Type.STRING },
              summary: { type: Type.STRING },
              proposedTitle: { type: Type.STRING },
              proposedDescription: { type: Type.STRING },
              proposedDetailedContent: { type: Type.STRING },
            },
            required: ['nodeId', 'summary', 'proposedTitle', 'proposedDescription', 'proposedDetailedContent'],
          },
        },
        required: [
          'reply',
          'referencedNodeIds',
          'planSummary',
          'nodesToUpdate',
          'nodesToCreate',
          'nodesToDelete',
          'edgesToCreate',
          'edgesToDelete',
        ],
      },
    },
  });

  const parsed = safeJsonParse<{
    reply: string;
    referencedNodeIds: string[];
    planSummary: string;
    nodesToUpdate?: Array<{
      nodeId: string;
      title: string;
      description: string;
      detailedContent: string;
      priority?: string;
      status?: string;
      summary: string;
    }>;
    nodesToCreate?: Array<{
      tempId: string;
      type: SpecNodeType;
      title: string;
      description: string;
      detailedContent: string;
      priority: string;
      status: string;
      summary: string;
    }>;
    nodesToDelete?: Array<{ nodeId: string; summary: string }>;
    edgesToCreate?: Array<{ source: string; target: string; label: SpecEdge['label']; summary: string }>;
    edgesToDelete?: Array<{ source: string; target: string; summary: string }>;
    nodeIdsToEnrich?: string[];
    impactSimulation?: {
      nodeId: string;
      summary: string;
      proposedTitle: string;
      proposedDescription: string;
      proposedDetailedContent: string;
    };
  }>(response.text, {
    reply: 'Could not construct a modification plan.',
    referencedNodeIds: [],
    planSummary: '',
  });

  const canonicalIdByLower = new Map(project.nodes.map((n) => [n.id.toLowerCase(), n.id]));
  const existingEdgeKeys = new Set(
    project.edges.map((e) => `${e.source.toLowerCase()}->${e.target.toLowerCase()}:${e.label}`),
  );
  const createdTempIds = new Set<string>();
  const createdTempList: Array<{ tempId: string; type: SpecNodeType }> = [];
  const mappedActions: ChatActionItem[] = [];
  let actIdx = 0;
  const nowTs = Date.now();

  const resolveRef = (raw: unknown): string | null => {
    if (!raw) return null;
    const s = String(raw).trim();
    if (!s) return null;
    const lower = s.toLowerCase();
    if (canonicalIdByLower.has(lower)) return canonicalIdByLower.get(lower)!;
    if (createdTempIds.has(lower)) return s;
    return null;
  };

  for (const n of parsed.nodesToCreate ?? []) {
    const tid = String(n.tempId || `NEW-${createdTempList.length + 1}`).trim();
    const title = String(n.title || '').trim();
    const description = String(n.description || '').trim();
    const detailedContent = String(n.detailedContent || '').trim();
    if (!title) continue;
    createdTempIds.add(tid.toLowerCase());
    createdTempList.push({ tempId: tid, type: n.type || 'functional_req' });
    mappedActions.push({
      id: `act-${nowTs}-${actIdx++}`,
      action: 'create_node',
      summary: n.summary || `Create ${title}`,
      payload: {
        tempId: tid,
        type: n.type || 'functional_req',
        title,
        description: description || title,
        detailedContent: detailedContent || description || title,
        priority: n.priority || 'medium',
        status: n.status || 'proposed',
      },
    });
  }

  const updatedIds: string[] = [];
  for (const u of parsed.nodesToUpdate ?? []) {
    const nodeId = resolveRef(u.nodeId);
    if (!nodeId || createdTempIds.has(nodeId.toLowerCase())) continue;
    updatedIds.push(nodeId);
    mappedActions.push({
      id: `act-${nowTs}-${actIdx++}`,
      action: 'update_node',
      summary: u.summary || `Update ${nodeId}`,
      payload: {
        nodeId,
        title: String(u.title || '').trim(),
        description: String(u.description || '').trim(),
        detailedContent: String(u.detailedContent || '').trim(),
        ...(u.priority ? { priority: u.priority } : {}),
        ...(u.status ? { status: u.status } : {}),
      },
    });
  }

  for (const d of parsed.nodesToDelete ?? []) {
    const nodeId = resolveRef(d.nodeId);
    if (!nodeId || createdTempIds.has(nodeId.toLowerCase())) continue;
    mappedActions.push({
      id: `act-${nowTs}-${actIdx++}`,
      action: 'delete_node',
      summary: d.summary || `Delete ${nodeId}`,
      payload: { nodeId },
    });
  }

  for (const ed of parsed.edgesToDelete ?? []) {
    const src = resolveRef(ed.source);
    const tgt = resolveRef(ed.target);
    if (!src || !tgt) continue;
    mappedActions.push({
      id: `act-${nowTs}-${actIdx++}`,
      action: 'delete_edge',
      summary: ed.summary || `Disconnect ${src} → ${tgt}`,
      payload: { source: src, target: tgt },
    });
  }

  const wiredTempIds = new Set<string>();
  for (const ec of parsed.edgesToCreate ?? []) {
    const src = resolveRef(ec.source);
    const tgt = resolveRef(ec.target);
    if (!src || !tgt || src.toLowerCase() === tgt.toLowerCase()) continue;
    const lbl = ec.label || 'relates_to';
    const edgeKey = `${src.toLowerCase()}->${tgt.toLowerCase()}:${lbl}`;
    if (existingEdgeKeys.has(edgeKey)) continue;
    existingEdgeKeys.add(edgeKey);
    if (createdTempIds.has(src.toLowerCase())) wiredTempIds.add(src.toLowerCase());
    if (createdTempIds.has(tgt.toLowerCase())) wiredTempIds.add(tgt.toLowerCase());
    mappedActions.push({
      id: `act-${nowTs}-${actIdx++}`,
      action: 'create_edge',
      summary: ec.summary || `Link ${src} → ${tgt}`,
      payload: { source: src, target: tgt, label: lbl },
    });
  }

  // Safety fallback: ensure no created node is ever left disconnected
  const fallbackAnchor =
    updatedIds[0] ??
    (parsed.referencedNodeIds ?? []).map((id) => resolveRef(id)).find((id) => id && !createdTempIds.has(id.toLowerCase())) ??
    project.nodes[0]?.id;
  if (fallbackAnchor) {
    for (const created of createdTempList) {
      if (wiredTempIds.has(created.tempId.toLowerCase())) continue;
      const defaultLabel: SpecEdge['label'] =
        created.type === 'business_rule' || created.type === 'non_functional_req'
          ? 'constrained_by'
          : created.type === 'test_case' || created.type === 'acceptance_criteria'
            ? 'verifies'
            : 'relates_to';
      const src = defaultLabel === 'constrained_by' ? fallbackAnchor : created.tempId;
      const tgt = defaultLabel === 'constrained_by' ? created.tempId : fallbackAnchor;
      mappedActions.push({
        id: `act-${nowTs}-${actIdx++}`,
        action: 'create_edge',
        summary: `Connect ${src} → ${tgt}`,
        payload: { source: src, target: tgt, label: defaultLabel },
      });
    }
  }

  const enrichIds = (parsed.nodeIdsToEnrich ?? [])
    .map((id) => resolveRef(id))
    .filter((id): id is string => Boolean(id && !createdTempIds.has(id.toLowerCase())));
  if (enrichIds.length > 0) {
    mappedActions.push({
      id: `act-${nowTs}-${actIdx++}`,
      action: 'enrich_nodes',
      summary: `Enrich ${enrichIds.join(', ')}`,
      payload: { nodeIds: enrichIds },
    });
  }

  if (parsed.impactSimulation?.nodeId) {
    const simTarget = resolveRef(parsed.impactSimulation.nodeId);
    if (simTarget && !createdTempIds.has(simTarget.toLowerCase())) {
      mappedActions.push({
        id: `act-${nowTs}-${actIdx++}`,
        action: 'simulate_impact',
        summary: parsed.impactSimulation.summary || `Simulate impact on ${simTarget}`,
        payload: {
          nodeId: simTarget,
          summary: parsed.impactSimulation.summary,
          proposedTitle: parsed.impactSimulation.proposedTitle,
          proposedDescription: parsed.impactSimulation.proposedDescription,
          proposedDetailedContent: parsed.impactSimulation.proposedDetailedContent,
        },
      });
    }
  }

  return {
    reply: parsed.reply,
    referencedNodeIds: parsed.referencedNodeIds,
    proposedPlan:
      mappedActions.length > 0
        ? {
            summary: parsed.planSummary || 'Proposed specification updates',
            actions: mappedActions,
          }
        : undefined,
  };
}

export async function generateSearchQueriesWithGemini(node: SpecNode): Promise<
  Array<{
    query: string;
    category: 'learn' | 'tools' | 'architecture' | 'security' | 'testing';
    reason: string;
  }>
> {
  const contentHash = getNodeContentHash(node);
  const cached = getCachedNodeQueries(contentHash);
  if (cached) return cached;

  const ai = getClient();
  const response = await generateWithFallback(ai, {
    model: LITE_MODEL,
    contents: `Generate 3-5 concise web search queries (3-6 words each) to implement or understand this spec node across relevant categories (learn, tools, architecture, security, testing).

Node: ${node.id} [${node.type}] — ${node.title}
Desc: ${clip(node.description, 140)}
Details: ${clip(node.detailedContent, 220)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            query: { type: Type.STRING },
            category: {
              type: Type.STRING,
              enum: ['learn', 'tools', 'architecture', 'security', 'testing'],
            },
            reason: { type: Type.STRING },
          },
          required: ['query', 'category', 'reason'],
        },
      },
    },
  });

  const queries = safeJsonParse<
    Array<{
      query: string;
      category: 'learn' | 'tools' | 'architecture' | 'security' | 'testing';
      reason: string;
    }>
  >(response.text, []);
  if (queries.length > 0) {
    setCachedNodeQueries(contentHash, queries);
  }
  return queries;
}

export interface IdentifiedTechnology {
  name: string;
  category: string;
  searchQuery: string;
}

export async function identifyNodeTechnologiesWithGemini(
  node: SpecNode,
): Promise<IdentifiedTechnology[]> {
  const contentHash = getNodeContentHash(node);
  const cached = getCachedTechIdentification(contentHash);
  if (cached) return cached;

  const ai = getClient();
  const response = await generateWithFallback(ai, {
    model: LITE_MODEL,
    contents: `Identify 0 to 4 concrete software technologies, frameworks, databases, protocols, APIs, testing tools, or technical standards mentioned in or directly needed to implement this specification node.
Return an empty array [] for purely non-technical high-level statements unless a specific technology is named.
Never return generic nouns like "Database", "API", or "Service" — only real named technologies/standards (e.g. Stripe, PostgreSQL, Redis, OpenAPI, Kubernetes, WCAG 2.2, Grafana k6, Argon2id, React, FastAPI).

Node: ${node.id} [${node.type}] — ${node.title}
Desc: ${clip(node.description, 180)}
Details: ${clip(node.detailedContent, 320)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            category: { type: Type.STRING },
            searchQuery: { type: Type.STRING },
          },
          required: ['name', 'category', 'searchQuery'],
        },
      },
    },
  });

  const list = safeJsonParse<IdentifiedTechnology[]>(response.text, [])
    .filter((t) => t.name && t.name.trim().length > 1)
    .slice(0, 4);
  setCachedTechIdentification(contentHash, list);
  return list;
}

export async function identifyBatchTechnologiesWithGemini(
  nodes: SpecNode[],
): Promise<Record<string, IdentifiedTechnology[]>> {
  if (nodes.length === 0) return {};

  const result: Record<string, IdentifiedTechnology[]> = {};
  const uncached: SpecNode[] = [];

  for (const n of nodes) {
    const cached = getCachedTechIdentification(getNodeContentHash(n));
    if (cached !== undefined) {
      result[n.id] = cached;
    } else {
      uncached.push(n);
    }
  }

  // All requested nodes were satisfied from content-hash cache — 0 Gemini tokens used!
  if (uncached.length === 0) {
    return result;
  }

  const ai = getClient();
  const compactNodes = uncached.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    desc: clip(n.description, 140),
    details: clip(n.detailedContent, 200),
  }));

  const response = await generateWithFallback(ai, {
    model: LITE_MODEL,
    contents: `For each specification node below, identify 0 to 4 concrete software technologies, frameworks, databases, protocols, APIs, testing tools, or standards mentioned in or directly needed to implement that node.
Return an empty technologies array [] for high-level non-technical statements unless a specific technology is named.
Never return generic nouns like "Database", "API", or "Table" — only real named technologies/standards.

NODES:
${JSON.stringify(compactNodes)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            nodeId: { type: Type.STRING },
            technologies: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  category: { type: Type.STRING },
                  searchQuery: { type: Type.STRING },
                },
                required: ['name', 'category', 'searchQuery'],
              },
            },
          },
          required: ['nodeId', 'technologies'],
        },
      },
    },
  });

  const rows = safeJsonParse<Array<{ nodeId: string; technologies: IdentifiedTechnology[] }>>(
    response.text,
    [],
  );
  const uncachedById = new Map(uncached.map((n) => [n.id, n]));
  for (const row of rows) {
    if (!row.nodeId) continue;
    const cleaned = (row.technologies ?? [])
      .filter((t) => t.name && t.name.trim().length > 1)
      .slice(0, 4);
    result[row.nodeId] = cleaned;
    const nodeObj = uncachedById.get(row.nodeId);
    if (nodeObj) {
      setCachedTechIdentification(getNodeContentHash(nodeObj), cleaned);
    }
  }
  for (const n of uncached) {
    if (result[n.id] === undefined) {
      result[n.id] = [];
      setCachedTechIdentification(getNodeContentHash(n), []);
    }
  }
  return result;
}

