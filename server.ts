import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import mammoth from 'mammoth';
import {
  deleteProjectById,
  getProjectById,
  readAllProjects,
  upsertProject,
} from './server/store.ts';
import { getProjectFingerprint, setProjectFingerprint } from './server/cache.ts';
import {
  analyzeImpactWithGemini,
  enhanceValidationWithGemini,
  extractRequirementsWithGemini,
  generateClarificationsWithGemini,
  generateSearchQueriesWithGemini,
  identifyBatchTechnologiesWithGemini,
  identifyNodeTechnologiesWithGemini,
  runAssistantWithGemini,
  synthesizeEnrichmentWithGemini,
} from './server/ai.ts';
import {
  buildSearchQueriesForNode,
  discoverNodeTechnologiesWithSerper,
  runWithConcurrency,
  searchSerperWithCache,
  shouldSkipNodeForEnrichment,
} from './server/serper.ts';
import {
  computeAutoLayout,
  findDownstreamDependencies,
  runDeterministicValidation,
} from './src/utils/graphEngine.ts';
import type {
  ImpactSimulation,
  ProjectRecord,
  ProjectScope,
  SourceDocument,
  SpecEdge,
  SpecNode,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '15mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 10 },
});

// Simple per-IP in-memory rate limit for AI/Search endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMin = 40) {
  return (req: Request, res: Response, next: () => void) => {
    const key = req.ip || 'local';
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (bucket.count >= maxPerMin) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Unexpected server error.';
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function computeGraphFingerprint(nodes: SpecNode[], edges: SpecEdge[]): string {
  const nPart = nodes
    .map((n) => `${n.id}:${n.version}:${n.status}:${n.priority}:${n.title}:${n.description}`)
    .sort()
    .join('|');
  const ePart = edges
    .map((e) => `${e.source}->${e.target}:${e.label}`)
    .sort()
    .join('|');
  return simpleHash(`${nPart}##${ePart}`);
}

const querySuggestCache = new Map<string, Awaited<ReturnType<typeof generateSearchQueriesWithGemini>>>();
const simulationCache = new Map<string, Awaited<ReturnType<typeof analyzeImpactWithGemini>>>();

function setBoundedCache<K, V>(map: Map<K, V>, key: K, value: V, maxSize = 200): void {
  if (map.size >= maxSize) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  map.set(key, value);
}

async function parseUploadedFile(file: Express.Multer.File): Promise<SourceDocument> {
  const ext = path.extname(file.originalname).toLowerCase();
  let rawText = '';
  let docType: SourceDocument['type'] = 'text';

  if (ext === '.pdf' || file.mimetype === 'application/pdf') {
    docType = 'pdf';
    const mod = (await import('pdf-parse')) as unknown as {
      PDFParse?: new (opts: { data: Buffer }) => { getText: () => Promise<{ text: string }> };
      default?: (buf: Buffer) => Promise<{ text: string }>;
    };
    if (typeof mod.PDFParse === 'function') {
      const parser = new mod.PDFParse({ data: file.buffer });
      const parsed = await parser.getText();
      rawText = parsed.text || '';
    } else if (typeof mod.default === 'function') {
      const parsed = await mod.default(file.buffer);
      rawText = parsed.text || '';
    } else {
      rawText = file.buffer.toString('utf-8');
    }
  } else if (
    ext === '.docx' ||
    file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    docType = 'docx';
    const parsed = await mammoth.extractRawText({ buffer: file.buffer });
    rawText = parsed.value || '';
  } else {
    docType = 'text';
    rawText = file.buffer.toString('utf-8');
  }

  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: file.originalname,
    type: docType,
    size: file.size,
    uploadedAt: new Date().toISOString(),
    contentPreview: rawText.trim().slice(0, 220),
    rawText: rawText.trim(),
  };
}

// Health check (never exposes secret values)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    serperConfigured: Boolean(process.env.SERPER_API_KEY),
  });
});

// List all projects
app.get('/api/projects', (_req: Request, res: Response) => {
  const projects = readAllProjects();
  res.json({ projects });
});

// Get single project
app.get('/api/projects/:id', (req: Request, res: Response) => {
  const project = getProjectById(String(req.params.id));
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  res.json({ project });
});

// Create empty or pre-built project
app.post('/api/projects', (req: Request, res: Response) => {
  try {
    const body = req.body as Partial<ProjectRecord>;
    if (!body.name || !body.name.trim()) {
      res.status(400).json({ error: 'Project name is required.' });
      return;
    }
    const validScopes: ProjectScope[] = ['auto', 'frontend_only', 'mvp', 'full_stack', 'production'];
    const scope: ProjectScope = validScopes.includes(body.scope as ProjectScope)
      ? (body.scope as ProjectScope)
      : 'auto';
    const now = new Date().toISOString();
    const project: ProjectRecord = {
      id: body.id || `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: body.name.trim(),
      description: (body.description || '').trim(),
      scope,
      isSample: false,
      createdAt: now,
      updatedAt: now,
      currentVersion: 1,
      approvedBaselineVersion: 1,
      sourceDocuments: body.sourceDocuments ?? [],
      nodes: body.nodes ?? [],
      edges: body.edges ?? [],
      clarifications: body.clarifications ?? [],
      validationIssues: body.validationIssues ?? [],
      activeSimulation: null,
      projectVersions:
        body.projectVersions && body.projectVersions.length > 0
          ? body.projectVersions
          : [
              {
                id: `pv-${Date.now()}`,
                versionNumber: 1,
                label: 'Initial Project State',
                description: 'Created blank specification workspace.',
                timestamp: now,
                source: 'initial',
                isBaseline: true,
                changedNodeIds: [],
                nodes: body.nodes ?? [],
                edges: body.edges ?? [],
              },
            ],
      chatMessages: body.chatMessages ?? [],
      auditLog: [
        {
          id: `log-${Date.now()}`,
          timestamp: now,
          action: 'PROJECT_CREATED',
          actor: 'User',
          details: `Created project "${body.name.trim()}".`,
        },
      ],
      serperUsage: {
        searchesUsed: 0,
        budgetLimit: 2500,
        cacheHits: 0,
        cache: {},
      },
    };
    const saved = upsertProject(project);
    res.status(201).json({ project: saved });
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Save/update project atomically
app.put('/api/projects/:id', (req: Request, res: Response) => {
  try {
    const project = req.body as ProjectRecord;
    if (!project || project.id !== req.params.id) {
      res.status(400).json({ error: 'Invalid project payload or mismatched ID.' });
      return;
    }
    const saved = upsertProject(project);
    res.json({ project: saved });
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Delete project
app.delete('/api/projects/:id', (req: Request, res: Response) => {
  const ok = deleteProjectById(String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  res.json({ deleted: true });
});

interface ExtractionJob {
  status: 'running' | 'done' | 'error';
  startedAt: number;
  project?: ProjectRecord;
  error?: string;
}

const extractionJobs = new Map<string, ExtractionJob>();

function cleanupOldJobs() {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, job] of extractionJobs.entries()) {
    if (job.startedAt < cutoff) extractionJobs.delete(id);
  }
}

app.get('/api/projects/extract/:jobId', (req: Request, res: Response) => {
  cleanupOldJobs();
  const job = extractionJobs.get(String(req.params.jobId));
  if (!job) {
    res.status(404).json({ error: 'Extraction job not found or expired.' });
    return;
  }
  const elapsedSeconds = Math.max(1, Math.round((Date.now() - job.startedAt) / 1000));
  if (job.status === 'done' && job.project) {
    res.json({ status: 'done', elapsedSeconds, project: job.project });
    return;
  }
  if (job.status === 'error') {
    res.json({ status: 'error', elapsedSeconds, error: job.error || 'Extraction failed.' });
    return;
  }
  res.json({ status: 'running', elapsedSeconds });
});

// Extract requirements from text + PDF/DOCX uploads via Gemini (async job to prevent proxy timeouts on rich graphs)
app.post(
  '/api/projects/extract',
  rateLimit(20),
  upload.array('files', 10),
  async (req: Request, res: Response) => {
    try {
      const name = String(req.body.name || '').trim();
      const description = String(req.body.description || '').trim();
      const clientIdea = String(req.body.clientIdea || '').trim();
      const validScopes: ProjectScope[] = ['auto', 'frontend_only', 'mvp', 'full_stack', 'production'];
      const rawScope = String(req.body.scope || 'auto') as ProjectScope;
      const scope: ProjectScope = validScopes.includes(rawScope) ? rawScope : 'auto';

      if (!name) {
        res.status(400).json({ error: 'Project name is required.' });
        return;
      }

      const files = (req.files as Express.Multer.File[]) || [];
      const sourceDocuments: SourceDocument[] = [];

      if (clientIdea) {
        sourceDocuments.push({
          id: `doc-idea-${Date.now()}`,
          name: 'client_idea_input.txt',
          type: 'text',
          uploadedAt: new Date().toISOString(),
          contentPreview: clientIdea.slice(0, 220),
          rawText: clientIdea,
        });
      }

      for (const file of files) {
        const parsed = await parseUploadedFile(file);
        if (parsed.rawText) {
          sourceDocuments.push(parsed);
        }
      }

      if (sourceDocuments.length === 0) {
        res.status(400).json({ error: 'Provide a client idea description or upload at least one PDF/DOCX/TXT document.' });
        return;
      }

      const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const job: ExtractionJob = { status: 'running', startedAt: Date.now() };
      extractionJobs.set(jobId, job);

      // Respond immediately so reverse proxies never time out while Gemini extracts a full rich specification graph
      res.status(202).json({ jobId, status: 'running' });

      (async () => {
        try {
          const extracted = await extractRequirementsWithGemini({
            projectName: name,
            projectDescription: description || name,
            scope,
            documents: sourceDocuments.map((d) => ({ name: d.name, text: d.rawText })),
          });

          const now = new Date().toISOString();
          const rawNodes: SpecNode[] = extracted.nodes.map((n) => ({
            id: n.id,
            type: n.type,
            title: n.title,
            description: n.description,
            detailedContent: n.detailedContent,
            source: n.source,
            priority: n.priority,
            status: n.status,
            qualityScore: 85,
            qualityStatus: 'good',
            enrichmentStatus: 'not_enriched',
            externalReferences: [],
            position: { x: 0, y: 0 },
            createdAt: now,
            updatedAt: now,
            version: 1,
            versions: [
              {
                version: 1,
                title: n.title,
                description: n.description,
                detailedContent: n.detailedContent,
                status: n.status,
                priority: n.priority,
                timestamp: now,
                changeDescription: `Extracted from ${n.source.documentName}`,
                changeSource: 'initial_extraction',
                approvalStatus: 'approved',
              },
            ],
          }));

          const nodeIds = new Set(rawNodes.map((n) => n.id));
          const edges: SpecEdge[] = extracted.edges
            .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target) && e.source !== e.target)
            .map((e, idx) => ({
              id: `e-ext-${idx}-${Date.now()}`,
              source: e.source,
              target: e.target,
              label: e.label,
              description: e.description,
              isInferred: e.isInferred,
            }));

          const laidOut = computeAutoLayout(rawNodes, edges, 'LR');
          const { issues, nodeScores } = runDeterministicValidation(laidOut, edges, scope);
          const finalNodes = laidOut.map((n) => ({
            ...n,
            qualityScore: nodeScores[n.id]?.qualityScore ?? 85,
            qualityStatus: nodeScores[n.id]?.qualityStatus ?? 'good',
          }));

          const project: ProjectRecord = {
            id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name,
            description: description || clientIdea.slice(0, 180),
            scope,
            isSample: false,
            createdAt: now,
            updatedAt: now,
            currentVersion: 1,
            approvedBaselineVersion: 1,
            sourceDocuments,
            nodes: finalNodes,
            edges,
            clarifications: extracted.clarifications.map((q, idx) => ({
              id: `clar-${Date.now()}-${idx}`,
              targetNodeId: nodeIds.has(q.targetNodeId) ? q.targetNodeId : finalNodes[0]?.id ?? 'CS-001',
              category: q.category,
              priority: q.priority,
              question: q.question,
              context: q.context,
              suggestedOptions: q.suggestedOptions,
              status: 'open',
            })),
            validationIssues: issues,
            activeSimulation: null,
            projectVersions: [
              {
                id: `pv-${Date.now()}`,
                versionNumber: 1,
                label: 'Initial AI Extraction',
                description: `Extracted ${finalNodes.length} nodes and ${edges.length} relationships from ${sourceDocuments.length} source document(s).`,
                timestamp: now,
                source: 'initial',
                isBaseline: true,
                changedNodeIds: finalNodes.map((n) => n.id),
                nodes: finalNodes,
                edges,
              },
            ],
            chatMessages: [
              {
                id: `msg-${Date.now()}`,
                role: 'assistant',
                mode: 'read',
                content: `Extracted **${finalNodes.length} specification nodes** and **${edges.length} relationships** from ${sourceDocuments.map((d) => `\`${d.name}\``).join(', ')}. Clarifications, AI validation, enrichment, and search queries run only when you open those sections and trigger them.`,
                timestamp: now,
                referencedNodeIds: finalNodes.slice(0, 4).map((n) => n.id),
              },
            ],
            auditLog: [
              {
                id: `log-${Date.now()}`,
                timestamp: now,
                action: 'AI_EXTRACTION_COMPLETED',
                actor: 'Gemini Extractor',
                details: `Extracted ${finalNodes.length} nodes and ${edges.length} relationships.`,
              },
            ],
            serperUsage: {
              searchesUsed: 0,
              budgetLimit: 2500,
              cacheHits: 0,
              cache: {},
            },
          };

          const saved = upsertProject(project);
          job.project = saved;
          job.status = 'done';
        } catch (err) {
          console.error('Extraction job error:', err);
          job.error = errorMessage(err);
          job.status = 'error';
        }
      })();
    } catch (err) {
      console.error('Extraction start error:', err);
      res.status(500).json({ error: errorMessage(err) });
    }
  },
);

// Generate fresh clarification questions
app.post('/api/projects/:id/clarify/generate', rateLimit(20), async (req: Request, res: Response) => {
  try {
    const project = getProjectById(String(req.params.id));
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (project.nodes.length === 0) {
      res.json({ project, addedCount: 0, skipped: true });
      return;
    }

    const fingerprint = computeGraphFingerprint(project.nodes, project.edges);
    if (getProjectFingerprint('clarify', project.id) === fingerprint) {
      res.json({ project, addedCount: 0, skipped: true });
      return;
    }

    const existingQuestions = project.clarifications.map((q) => q.question);
    const questions = await generateClarificationsWithGemini(
      project.nodes,
      project.edges,
      existingQuestions,
    );
    setProjectFingerprint('clarify', project.id, fingerprint);

    const existingText = new Set(project.clarifications.map((q) => q.question.trim().toLowerCase()));
    const fresh = questions
      .filter((q) => !existingText.has(q.question.trim().toLowerCase()))
      .map((q, idx) => ({
        ...q,
        id: `clar-${Date.now()}-${idx}`,
        status: 'open' as const,
      }));
    project.clarifications = [...fresh, ...project.clarifications];
    if (fresh.length > 0) {
      project.auditLog.unshift({
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action: 'CLARIFICATIONS_GENERATED',
        actor: 'Gemini Clarifier',
        details: `Generated ${fresh.length} new clarification question(s).`,
      });
    }
    const saved = upsertProject(project);
    res.json({ project: saved, addedCount: fresh.length });
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Validate project requirements (deterministic + Gemini AI fixes)
app.post('/api/projects/:id/validate', rateLimit(25), async (req: Request, res: Response) => {
  try {
    const project = getProjectById(String(req.params.id));
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const useAI = req.body?.useAI !== false && project.nodes.length > 0;
    const { issues: detIssues, nodeScores } = runDeterministicValidation(project.nodes, project.edges, project.scope);

    let aiIssues = detIssues;
    let skippedAI = false;
    if (useAI && process.env.GEMINI_API_KEY) {
      const fingerprint = computeGraphFingerprint(project.nodes, project.edges);
      const cachedAiIssues = project.validationIssues.filter((i) => i.id.startsWith('val-ai-'));
      if (getProjectFingerprint('validate', project.id) === fingerprint && cachedAiIssues.length > 0) {
        skippedAI = true;
        const seenKeys = new Set(cachedAiIssues.map((i) => `${i.nodeId}:${i.category}`));
        aiIssues = [...cachedAiIssues, ...detIssues.filter((d) => !seenKeys.has(`${d.nodeId}:${d.category}`))];
      } else {
        const enhanced = await enhanceValidationWithGemini(project.nodes, detIssues);
        setProjectFingerprint('validate', project.id, fingerprint);
        const seenKeys = new Set(enhanced.map((i) => `${i.nodeId}:${i.category}`));
        aiIssues = [...enhanced, ...detIssues.filter((d) => !seenKeys.has(`${d.nodeId}:${d.category}`))];
      }
    }

    project.nodes = project.nodes.map((n) => ({
      ...n,
      qualityScore: nodeScores[n.id]?.qualityScore ?? n.qualityScore,
      qualityStatus: nodeScores[n.id]?.qualityStatus ?? n.qualityStatus,
    }));
    project.validationIssues = aiIssues;
    project.auditLog.unshift({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'VALIDATION_EXECUTED',
      actor: useAI ? (skippedAI ? 'Cached AI + Rule Validator' : 'AI Validation Engine') : 'Deterministic Validator',
      details: `Detected ${aiIssues.length} validation finding(s) across ${project.nodes.length} nodes.`,
    });
    const saved = upsertProject(project);
    res.json({ project: saved, skippedAI });
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Post-generation Knowledge Enrichment using Serper API + Gemini synthesis
app.post('/api/projects/:id/enrich', rateLimit(20), async (req: Request, res: Response) => {
  try {
    const project = getProjectById(String(req.params.id));
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!process.env.SERPER_API_KEY) {
      res.status(400).json({
        error: 'SERPER_API_KEY is not configured on the server. Add it in Settings > Secrets (or .env) to enable live web enrichment.',
      });
      return;
    }

    const scope = String(req.body?.scope || 'single') as 'single' | 'selected' | 'all' | 'outdated';
    const requestedIds = Array.isArray(req.body?.nodeIds) ? (req.body.nodeIds as string[]) : [];

    let targets: SpecNode[] = [];
    if (scope === 'single' || scope === 'selected') {
      const idSet = new Set(requestedIds);
      targets = project.nodes.filter((n) => idSet.has(n.id));
    } else if (scope === 'outdated') {
      targets = project.nodes.filter(
        (n) => n.enrichmentStatus === 'outdated' || n.enrichmentStatus === 'needs_verification',
      );
    } else {
      // Skip already-enriched or pending nodes and cap batch to 4 to save free-tier tokens
      targets = project.nodes
        .filter(
          (n) =>
            !shouldSkipNodeForEnrichment(n) &&
            n.enrichmentStatus !== 'enriched' &&
            n.pendingEnrichment?.status !== 'pending',
        )
        .slice(0, 4);
    }

    if (targets.length === 0) {
      res.status(400).json({ error: 'No eligible unenriched nodes found for the selected scope.' });
      return;
    }

    const cache = { ...(project.serperUsage.cache || {}) };
    let searchesExecuted = 0;
    let cacheHits = 0;
    const enrichedNodeIds: string[] = [];
    const errors: Array<{ nodeId: string; error: string }> = [];

    await runWithConcurrency(targets, 2, async (node) => {
      try {
        const queries = buildSearchQueriesForNode(node);
        const primaryQuery = queries[0];
        const allRefs: SpecNode['externalReferences'] = [];
        const allExcerpts: Array<{ url: string; excerpt: string }> = [];
        const seenUrls = new Set<string>();

        const primaryRes = await searchSerperWithCache(primaryQuery, cache, 5);
        if (primaryRes.fromCache) cacheHits += 1;
        else searchesExecuted += 1;
        for (const ref of primaryRes.references) {
          if (!seenUrls.has(ref.url)) {
            seenUrls.add(ref.url);
            allRefs.push(ref);
          }
        }
        allExcerpts.push(...primaryRes.pageExcerpts);

        // Only run a second Serper query in single mode if primary yielded fewer than 3 refs
        if (scope === 'single' && queries[1] && allRefs.length < 3) {
          const secondaryRes = await searchSerperWithCache(queries[1], cache, 4);
          if (secondaryRes.fromCache) cacheHits += 1;
          else searchesExecuted += 1;
          for (const ref of secondaryRes.references) {
            if (!seenUrls.has(ref.url)) {
              seenUrls.add(ref.url);
              allRefs.push(ref);
            }
          }
          allExcerpts.push(...secondaryRes.pageExcerpts);
        }

        // Skip Gemini synthesis if Serper returned no references
        if (allRefs.length === 0) {
          errors.push({ nodeId: node.id, error: `No external references found for ${node.id}; skipped AI synthesis.` });
          return;
        }

        const suggestion = await synthesizeEnrichmentWithGemini({
          node,
          query: primaryQuery,
          references: allRefs.slice(0, 4),
          pageExcerpts: allExcerpts.slice(0, 1),
        });

        let techList = node.technologies;
        let techVersion = node.technologiesVersion;
        if (techList === undefined || techVersion !== node.version) {
          try {
            const identified = process.env.GEMINI_API_KEY
              ? await identifyNodeTechnologiesWithGemini(node)
              : undefined;
            const techRes = await discoverNodeTechnologiesWithSerper(node, cache, identified);
            techList = techRes.technologies;
            techVersion = node.version;
            searchesExecuted += techRes.searchesExecuted;
            cacheHits += techRes.cacheHits;
          } catch {
            // Keep enrichment flowing even if tech discovery fails
          }
        }

        const idx = project.nodes.findIndex((n) => n.id === node.id);
        if (idx >= 0) {
          project.nodes[idx] = {
            ...project.nodes[idx],
            enrichmentStatus: 'enrichment_available',
            pendingEnrichment: suggestion,
            ...(techList !== undefined ? { technologies: techList, technologiesVersion: techVersion } : {}),
            updatedAt: new Date().toISOString(),
          };
          enrichedNodeIds.push(node.id);
        }
      } catch (err) {
        errors.push({ nodeId: node.id, error: errorMessage(err) });
      }
    });

    project.serperUsage = {
      searchesUsed: project.serperUsage.searchesUsed + searchesExecuted,
      budgetLimit: project.serperUsage.budgetLimit || 2500,
      cacheHits: (project.serperUsage.cacheHits || 0) + cacheHits,
      cache,
    };

    if (enrichedNodeIds.length > 0) {
      project.auditLog.unshift({
        id: `log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action: 'SERPER_ENRICHMENT_FETCHED',
        actor: 'Serper + Gemini',
        details: `Generated enrichment suggestions for ${enrichedNodeIds.join(', ')} (${searchesExecuted} live searches, ${cacheHits} cache hits).`,
        nodeIds: enrichedNodeIds,
      });
    }

    const saved = upsertProject(project);
    res.json({
      project: saved,
      enrichedNodeIds,
      searchesExecuted,
      cacheHits,
      errors,
    });
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Change Impact & What-If Simulator
app.post('/api/projects/:id/simulate', rateLimit(25), async (req: Request, res: Response) => {
  try {
    const project = getProjectById(String(req.params.id));
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    const { triggerNodeId, mode, proposedChangeSummary, proposedNodeContent } = req.body as {
      triggerNodeId: string;
      mode: 'what_if' | 'direct_edit';
      proposedChangeSummary: string;
      proposedNodeContent: { title: string; description: string; detailedContent: string };
    };

    const triggerNode = project.nodes.find((n) => n.id === triggerNodeId);
    if (!triggerNode) {
      res.status(404).json({ error: `Trigger node ${triggerNodeId} not found.` });
      return;
    }

    const downstream = findDownstreamDependencies(triggerNodeId, project.edges, 6);

    let analysis: Awaited<ReturnType<typeof analyzeImpactWithGemini>>;
    if (downstream.length === 0) {
      // No downstream dependencies exist — skip Gemini completely
      analysis = {
        overallRisk: 'low',
        riskExplanation: 'No downstream dependent nodes are linked from this node in the graph.',
        recommendedActions: ['Commit this change directly or add dependency links if needed.'],
        impacts: [],
      };
    } else {
      const simKey = simpleHash(
        `${project.id}|${triggerNode.id}|${triggerNode.version}|${proposedChangeSummary}|${proposedNodeContent.title}|${proposedNodeContent.description}|${proposedNodeContent.detailedContent}|${downstream.map((d) => d.nodeId).join(',')}`,
      );
      const cachedSim = simulationCache.get(simKey);
      if (cachedSim) {
        analysis = {
          ...cachedSim,
          impacts: cachedSim.impacts.map((imp) => ({ ...imp, decision: 'pending' as const })),
        };
      } else {
        analysis = await analyzeImpactWithGemini({
          triggerNode,
          proposedNodeContent,
          proposedChangeSummary,
          downstream,
          allNodes: project.nodes,
        });
        setBoundedCache(simulationCache, simKey, analysis, 100);
      }
    }

    const simulation: ImpactSimulation = {
      id: `sim-${Date.now()}`,
      mode: mode || 'what_if',
      triggerNodeId: triggerNode.id,
      triggerNodeTitle: triggerNode.title,
      proposedChangeSummary,
      proposedNodeContent,
      overallRisk: analysis.overallRisk,
      riskExplanation: analysis.riskExplanation,
      recommendedActions: analysis.recommendedActions,
      impacts: analysis.impacts,
      createdAt: new Date().toISOString(),
      status: 'active',
    };

    project.activeSimulation = simulation;
    project.auditLog.unshift({
      id: `log-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: mode === 'direct_edit' ? 'IMPACT_ANALYSIS_STARTED' : 'WHAT_IF_SIMULATION_RUN',
      actor: 'Impact Simulator',
      details: `Analyzed "${proposedChangeSummary}" on ${triggerNode.id}; identified ${analysis.impacts.length} impacted node(s) (${analysis.overallRisk} risk).`,
      nodeIds: [triggerNode.id, ...analysis.impacts.map((i) => i.nodeId)],
    });

    const saved = upsertProject(project);
    res.json({ project: saved, simulation });
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

interface ChatJob {
  status: 'running' | 'done' | 'error';
  startedAt: number;
  project?: ProjectRecord;
  assistantMessage?: Record<string, unknown>;
  error?: string;
}

const chatJobs = new Map<string, ChatJob>();

function cleanupOldChatJobs() {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, job] of chatJobs.entries()) {
    if (job.startedAt < cutoff) chatJobs.delete(id);
  }
}

app.get('/api/projects/chat/:jobId', (req: Request, res: Response) => {
  cleanupOldChatJobs();
  const job = chatJobs.get(String(req.params.jobId));
  if (!job) {
    res.status(404).json({ error: 'Chat job not found or expired.' });
    return;
  }
  const elapsedSeconds = Math.max(1, Math.round((Date.now() - job.startedAt) / 1000));
  if (job.status === 'done' && job.project) {
    res.json({
      status: 'done',
      elapsedSeconds,
      project: job.project,
      assistantMessage: job.assistantMessage,
    });
    return;
  }
  if (job.status === 'error') {
    res.json({ status: 'error', elapsedSeconds, error: job.error || 'Assistant request failed.' });
    return;
  }
  res.json({ status: 'running', elapsedSeconds });
});

// AI Chatbot (READ / WRITE modes) — async job so proxies never drop long-running Gemini replies
app.post('/api/projects/:id/chat', rateLimit(35), async (req: Request, res: Response) => {
  try {
    const projectId = String(req.params.id);
    const project = getProjectById(projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const mode = req.body?.mode === 'write' ? 'write' : 'read';
    const message = String(req.body?.message || '').trim();
    if (!message) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    // Short-circuit trivial greetings/acknowledgements in read mode to save tokens
    if (mode === 'read' && /^(hi|hello|hey|thanks|thank you|ok|okay|cool|got it)[!.]*$/i.test(message)) {
      const userMsg = {
        id: `msg-u-${Date.now()}`,
        role: 'user' as const,
        mode: 'read' as const,
        content: message,
        timestamp: new Date().toISOString(),
      };
      const assistantMsg = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant' as const,
        mode: 'read' as const,
        content: `Ready to help with "${project.name}" (${project.nodes.length} nodes, ${project.edges.length} edges). Ask a question about any requirement or switch to Write mode to propose edits.`,
        timestamp: new Date().toISOString(),
        referencedNodeIds: [],
      };
      project.chatMessages = [...(project.chatMessages ?? []), userMsg, assistantMsg];
      const saved = upsertProject(project);
      res.json({ project: saved, assistantMessage: assistantMsg });
      return;
    }

    const jobId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const job: ChatJob = { status: 'running', startedAt: Date.now() };
    chatJobs.set(jobId, job);
    cleanupOldChatJobs();

    res.status(202).json({ jobId, status: 'running' });

    (async () => {
      try {
        const latestProject = getProjectById(projectId) || project;
        const userMsg = {
          id: `msg-u-${Date.now()}`,
          role: 'user' as const,
          mode: mode as 'read' | 'write',
          content: message,
          timestamp: new Date().toISOString(),
        };

        const result = await runAssistantWithGemini({
          mode,
          message,
          history: latestProject.chatMessages ?? [],
          project: latestProject,
        });

        const assistantMsg = {
          id: `msg-a-${Date.now()}`,
          role: 'assistant' as const,
          mode: mode as 'read' | 'write',
          content: result.reply,
          timestamp: new Date().toISOString(),
          referencedNodeIds: result.referencedNodeIds,
          toolActions: [
            {
              name: mode === 'read' ? 'inspect_graph_context' : 'generate_modification_plan',
              status: 'done' as const,
              detail:
                mode === 'read'
                  ? `Scanned ${latestProject.nodes.length} nodes & ${latestProject.edges.length} edges (read-only).`
                  : result.proposedPlan
                    ? `Prepared ${result.proposedPlan.actions.length} approval-gated action(s).`
                    : 'No graph changes required.',
            },
          ],
          proposedPlan: result.proposedPlan
            ? {
                id: `plan-${Date.now()}`,
                summary: result.proposedPlan.summary,
                actions: result.proposedPlan.actions,
                status: 'pending' as const,
              }
            : undefined,
        };

        latestProject.chatMessages = [...(latestProject.chatMessages ?? []), userMsg, assistantMsg];
        const saved = upsertProject(latestProject);
        job.project = saved;
        job.assistantMessage = assistantMsg;
        job.status = 'done';
      } catch (err) {
        console.error('Chat job error:', err);
        job.error = errorMessage(err);
        job.status = 'error';
      }
    })();
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Generate smart browser search query suggestions for a node (device-level execution; no search API called)
app.post('/api/projects/:id/nodes/:nodeId/queries', rateLimit(30), async (req: Request, res: Response) => {
  try {
    const project = getProjectById(String(req.params.id));
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const node = project.nodes.find((n) => n.id === String(req.params.nodeId));
    if (!node) {
      res.status(404).json({ error: 'Node not found.' });
      return;
    }
    const cacheKey = `${project.id}|${node.id}|${node.version}|${node.title}`;
    const cached = querySuggestCache.get(cacheKey);
    if (cached) {
      res.json({ queries: cached, cached: true });
      return;
    }
    const queries = await generateSearchQueriesWithGemini(node);
    setBoundedCache(querySuggestCache, cacheKey, queries, 200);
    res.json({ queries });
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Discover technology names, logos, and official links for a node via Serper (cached per node version + query)
app.post('/api/projects/:id/nodes/:nodeId/technologies', rateLimit(45), async (req: Request, res: Response) => {
  try {
    const project = getProjectById(String(req.params.id));
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const nodeIdx = project.nodes.findIndex((n) => n.id === String(req.params.nodeId));
    if (nodeIdx < 0) {
      res.status(404).json({ error: 'Node not found.' });
      return;
    }

    const node = project.nodes[nodeIdx];
    const force = Boolean(req.body?.force);

    if (!force && node.technologies !== undefined && node.technologiesVersion === node.version) {
      res.json({
        project,
        nodeId: node.id,
        technologies: node.technologies,
        technologiesVersion: node.technologiesVersion,
        searchesExecuted: 0,
        cacheHits: 0,
        fromNodeCache: true,
        serperConfigured: Boolean(process.env.SERPER_API_KEY),
      });
      return;
    }

    if (!process.env.SERPER_API_KEY) {
      res.json({
        project,
        nodeId: node.id,
        technologies: node.technologies ?? [],
        technologiesVersion: node.technologiesVersion,
        searchesExecuted: 0,
        cacheHits: 0,
        serperConfigured: false,
        message: 'SERPER_API_KEY is not configured on the server. Add it in Settings > Secrets to look up technology links and logos.',
      });
      return;
    }

    const cache = { ...(project.serperUsage.cache || {}) };
    const identified = process.env.GEMINI_API_KEY
      ? await identifyNodeTechnologiesWithGemini(node)
      : undefined;
    const result = await discoverNodeTechnologiesWithSerper(node, cache, identified);

    project.nodes[nodeIdx] = {
      ...node,
      technologies: result.technologies,
      technologiesVersion: node.version,
    };
    project.serperUsage = {
      searchesUsed: project.serperUsage.searchesUsed + result.searchesExecuted,
      budgetLimit: project.serperUsage.budgetLimit || 2500,
      cacheHits: (project.serperUsage.cacheHits || 0) + result.cacheHits,
      cache,
    };

    const saved = upsertProject(project);
    res.json({
      project: saved,
      nodeId: node.id,
      technologies: result.technologies,
      technologiesVersion: node.version,
      searchesExecuted: result.searchesExecuted,
      cacheHits: result.cacheHits,
      fromNodeCache: false,
      serperConfigured: true,
    });
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Batch-scan un-scanned project nodes for technology names, logos, and official links via Serper
app.post('/api/projects/:id/technologies/scan', rateLimit(20), async (req: Request, res: Response) => {
  try {
    const project = getProjectById(String(req.params.id));
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (!process.env.SERPER_API_KEY) {
      res.status(400).json({
        error: 'SERPER_API_KEY is not configured on the server. Add it in Settings > Secrets (or .env) to scan technologies via Serper.',
      });
      return;
    }

    const requestedIds = Array.isArray(req.body?.nodeIds) ? (req.body.nodeIds as string[]) : null;
    const priorityOrder: Record<string, number> = {
      api: 0,
      db_entity: 1,
      component: 2,
      non_functional_req: 3,
      functional_req: 4,
      test_case: 5,
      acceptance_criteria: 6,
      business_rule: 7,
      user_story: 8,
      client_statement: 9,
    };

    const force = Boolean(req.body?.force);
    const targets = (
      requestedIds
        ? project.nodes.filter((n) => requestedIds.includes(n.id))
        : project.nodes
            .filter((n) => force || n.technologies === undefined || n.technologiesVersion !== n.version)
            .sort((a, b) => (priorityOrder[a.type] ?? 9) - (priorityOrder[b.type] ?? 9))
            .slice(0, 15)
    );

    if (targets.length === 0) {
      res.json({
        project,
        scannedNodeIds: [],
        searchesExecuted: 0,
        cacheHits: 0,
        serperConfigured: true,
      });
      return;
    }

    const cache = { ...(project.serperUsage.cache || {}) };
    const identifiedByNode = process.env.GEMINI_API_KEY
      ? await identifyBatchTechnologiesWithGemini(targets)
      : {};
    let searchesExecuted = 0;
    let cacheHits = 0;
    const scannedNodeIds: string[] = [];

    // Run sequentially so shared tech queries (e.g. Stripe, PostgreSQL) hit cache immediately across nodes
    for (const node of targets) {
      try {
        const identified = process.env.GEMINI_API_KEY
          ? (identifiedByNode[node.id] ?? [])
          : undefined;
        const result = await discoverNodeTechnologiesWithSerper(node, cache, identified);
        searchesExecuted += result.searchesExecuted;
        cacheHits += result.cacheHits;
        const idx = project.nodes.findIndex((n) => n.id === node.id);
        if (idx >= 0) {
          project.nodes[idx] = {
            ...project.nodes[idx],
            technologies: result.technologies,
            technologiesVersion: node.version,
          };
          scannedNodeIds.push(node.id);
        }
      } catch (err) {
        console.error(`Tech scan skipped for ${node.id}:`, err);
      }
    }

    project.serperUsage = {
      searchesUsed: project.serperUsage.searchesUsed + searchesExecuted,
      budgetLimit: project.serperUsage.budgetLimit || 2500,
      cacheHits: (project.serperUsage.cacheHits || 0) + cacheHits,
      cache,
    };

    const saved = upsertProject(project);
    res.json({
      project: saved,
      scannedNodeIds,
      searchesExecuted,
      cacheHits,
      serperConfigured: true,
    });
  } catch (err) {
    res.status(500).json({ error: errorMessage(err) });
  }
});

// Return JSON for unknown /api routes and API middleware errors (e.g. multer limits)
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err: Error, req: Request, res: Response, next: () => void) => {
  if (req.path.startsWith('/api')) {
    res.status(500).json({ error: err.message || 'Internal server error.' });
    return;
  }
  next();
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vision2Build server running on http://localhost:${PORT}`);
  });
}

export default app;

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
