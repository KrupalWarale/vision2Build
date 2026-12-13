import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { X } from 'lucide-react';
import { createDemoProject } from './data/demoProject';
import {
  computeAutoLayout,
  generateNextNodeId,
  runDeterministicValidation,
} from './utils/graphEngine';
import { TopBar } from './components/TopBar';
import { LeftToolbar, type GraphFilterState } from './components/LeftToolbar';
import { GraphWorkspace } from './components/GraphWorkspace';
import { NodeInspector, type InspectorTab } from './components/NodeInspector';
import { NewProjectModal } from './components/NewProjectModal';
import { AddNodeModal } from './components/AddNodeModal';
import { ClarificationDrawer } from './components/ClarificationDrawer';
import { EnrichmentModal } from './components/EnrichmentModal';
import { ValidationDrawer } from './components/ValidationDrawer';
import { VersionHistoryModal } from './components/VersionHistoryModal';
import { AssistantDrawer } from './components/AssistantDrawer';
import { BlueprintModal } from './components/BlueprintModal';
import type {
  ChatActionItem,
  EdgeRelationType,
  NodePriority,
  NodeStatus,
  NodeTechnology,
  ProjectRecord,
  SpecEdge,
  SpecNode,
  SpecNodeType,
} from './types';

interface GraphSnapshotPair {
  nodes: SpecNode[];
  edges: SpecEdge[];
}

export default function App() {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const [leftCollapsed, setLeftCollapsed] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('details');
  const [rightPane, setRightPane] = useState<'chat' | 'node'>('chat');
  const [fitTrigger, setFitTrigger] = useState(0);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('v2b-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('light', theme === 'light');
    try {
      localStorage.setItem('v2b-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Overlays
  const [showNewProject, setShowNewProject] = useState(false);
  const [showAddNode, setShowAddNode] = useState(false);
  const [showClarify, setShowClarify] = useState(false);
  const [showEnrich, setShowEnrich] = useState(false);
  const [showValidate, setShowValidate] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showBlueprint, setShowBlueprint] = useState(false);
  const [showAssistant, setShowAssistant] = useState(true);

  // Async action flags
  const [isGeneratingClarify, setIsGeneratingClarify] = useState(false);
  const [isEnriching, setIsEnriching] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [fetchingTechNodeIds, setFetchingTechNodeIds] = useState<Record<string, boolean>>({});
  const [isScanningTech, setIsScanningTech] = useState(false);
  const [techErrorByNode, setTechErrorByNode] = useState<Record<string, string>>({});

  // Undo / Redo stacks scoped per project
  const [undoStack, setUndoStack] = useState<GraphSnapshotPair[]>([]);
  const [redoStack, setRedoStack] = useState<GraphSnapshotPair[]>([]);

  // Filters
  const [filters, setFilters] = useState<GraphFilterState>({
    search: '',
    types: [],
    statuses: [],
    priorities: [],
    qualities: [],
  });

  // Toast
  const [toast, setToast] = useState<{ kind: 'info' | 'error' | 'success'; message: string } | null>(null);
  const showToast = useCallback((message: string, kind: 'info' | 'error' | 'success' = 'info') => {
    setToast({ kind, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const persistTimerRef = useRef<number | null>(null);

  // Initial load from backend API
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/projects');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { projects: ProjectRecord[] };
        if (!active) return;
        const list = data.projects?.length ? data.projects : [createDemoProject()];
        setProjects(list);
        setActiveProjectId(list[0].id);
      } catch (err) {
        if (!active) return;
        const fallback = createDemoProject();
        setProjects([fallback]);
        setActiveProjectId(fallback.id);
        showToast(
          `Loaded offline sample project (${err instanceof Error ? err.message : 'network error'}).`,
          'error',
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [showToast]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId],
  );

  const persistProject = useCallback(async (project: ProjectRecord) => {
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Save failed (${res.status})`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save project.', 'error');
    }
  }, [showToast]);

  const updateActiveProject = useCallback(
    (
      updater: (prev: ProjectRecord) => ProjectRecord,
      options?: { pushUndo?: boolean; debounceMs?: number },
    ) => {
      setProjects((prevList) =>
        prevList.map((p) => {
          if (p.id !== activeProjectId) return p;
          if (options?.pushUndo) {
            setUndoStack((s) => [...s.slice(-24), { nodes: p.nodes, edges: p.edges }]);
            setRedoStack([]);
          }
          const next = {
            ...updater(p),
            updatedAt: new Date().toISOString(),
          };
          if (options?.debounceMs) {
            if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
            persistTimerRef.current = window.setTimeout(() => {
              void persistProject(next);
            }, options.debounceMs);
          } else {
            void persistProject(next);
          }
          return next;
        }),
      );
    },
    [activeProjectId, persistProject],
  );

  const replaceActiveProjectFromServer = useCallback((updated: ProjectRecord) => {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }, []);

  // Filtered nodes
  const visibleNodes = useMemo(() => {
    if (!activeProject) return [];
    const q = filters.search.trim().toLowerCase();
    return activeProject.nodes.filter((n) => {
      if (filters.types.length > 0 && !filters.types.includes(n.type)) return false;
      if (filters.statuses.length > 0 && !filters.statuses.includes(n.status)) return false;
      if (filters.priorities.length > 0 && !filters.priorities.includes(n.priority)) return false;
      if (filters.qualities.length > 0 && !filters.qualities.includes(n.qualityStatus)) return false;
      if (q) {
        const hay = `${n.id} ${n.title} ${n.description} ${n.detailedContent}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeProject, filters]);

  const selectedNode = useMemo(
    () => activeProject?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [activeProject, selectedNodeId],
  );

  // Switch project handler
  const handleSelectProject = (id: string) => {
    setActiveProjectId(id);
    setSelectedNodeId(null);
    setUndoStack([]);
    setRedoStack([]);
    setFitTrigger((t) => t + 1);
  };

  const handleProjectCreated = (project: ProjectRecord) => {
    setProjects((prev) => [project, ...prev.filter((p) => p.id !== project.id)]);
    setActiveProjectId(project.id);
    setSelectedNodeId(null);
    setUndoStack([]);
    setRedoStack([]);
    setFitTrigger((t) => t + 1);
    showToast(`Created "${project.name}" with ${project.nodes.length} nodes.`, 'success');
  };

  const handleDeleteProject = async (id: string) => {
    try {
      await fetch(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== id);
        if (activeProjectId === id && next[0]) {
          setActiveProjectId(next[0].id);
        }
        return next;
      });
      setSelectedNodeId(null);
      showToast('Project deleted.', 'info');
    } catch {
      showToast('Failed to delete project.', 'error');
    }
  };

  // Undo / Redo
  const handleUndo = () => {
    if (!activeProject || undoStack.length === 0) return;
    const prevState = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, { nodes: activeProject.nodes, edges: activeProject.edges }]);
    updateActiveProject((p) => ({ ...p, nodes: prevState.nodes, edges: prevState.edges }));
  };

  const handleRedo = () => {
    if (!activeProject || redoStack.length === 0) return;
    const nextState = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, { nodes: activeProject.nodes, edges: activeProject.edges }]);
    updateActiveProject((p) => ({ ...p, nodes: nextState.nodes, edges: nextState.edges }));
  };

  // Move nodes on drag (debounced save)
  const handleMoveNodes = useCallback(
    (positions: Array<{ id: string; x: number; y: number }>) => {
      const posMap = new Map(positions.map((pt) => [pt.id, { x: pt.x, y: pt.y }]));
      updateActiveProject(
        (p) => ({
          ...p,
          nodes: p.nodes.map((n) => (posMap.has(n.id) ? { ...n, position: posMap.get(n.id)! } : n)),
        }),
        { debounceMs: 500 },
      );
    },
    [updateActiveProject],
  );

  // Auto-layout
  const handleAutoLayout = (dir: 'LR' | 'TB') => {
    updateActiveProject(
      (p) => ({
        ...p,
        nodes: computeAutoLayout(p.nodes, p.edges, dir),
      }),
      { pushUndo: true },
    );
    setFitTrigger((t) => t + 1);
  };

  // Create node
  const handleCreateNode = (payload: {
    type: SpecNodeType;
    title: string;
    description: string;
    detailedContent: string;
    priority: NodePriority;
    status: NodeStatus;
  }) => {
    if (!activeProject) return;
    const now = new Date().toISOString();
    const id = generateNextNodeId(payload.type, activeProject.nodes);
    const offset = activeProject.nodes.length % 5;
    const newNode: SpecNode = {
      id,
      type: payload.type,
      title: payload.title,
      description: payload.description,
      detailedContent: payload.detailedContent,
      source: {
        documentName: 'manual_authoring',
        section: 'Workspace',
        originalStatement: payload.description,
        isInferred: false,
      },
      priority: payload.priority,
      status: payload.status,
      qualityScore: 80,
      qualityStatus: 'good',
      enrichmentStatus: 'not_enriched',
      externalReferences: [],
      position: { x: 160 + offset * 60, y: 120 + offset * 50 },
      createdAt: now,
      updatedAt: now,
      version: 1,
      versions: [
        {
          version: 1,
          title: payload.title,
          description: payload.description,
          detailedContent: payload.detailedContent,
          status: payload.status,
          priority: payload.priority,
          timestamp: now,
          changeDescription: 'Node created manually in graph workspace.',
          changeSource: 'user_edit',
          approvalStatus: 'approved',
        },
      ],
    };

    updateActiveProject(
      (p) => {
        const nextNodes = [...p.nodes, newNode];
        const { issues } = runDeterministicValidation(nextNodes, p.edges);
        return {
          ...p,
          nodes: nextNodes,
          validationIssues: issues,
          auditLog: [
            {
              id: `log-${Date.now()}`,
              timestamp: now,
              action: 'NODE_CREATED',
              actor: 'User',
              details: `Created ${id}: ${payload.title}`,
              nodeIds: [id],
            },
            ...p.auditLog,
          ],
        };
      },
      { pushUndo: true },
    );
    setSelectedNodeId(id);
    setInspectorTab('details');
    showToast(`Created node ${id}.`, 'success');
  };

  // Save direct edit on a node (creates immutable node version)
  const handleSaveNode = (
    nodeId: string,
    updates: {
      title: string;
      description: string;
      detailedContent: string;
      priority: NodePriority;
      status: NodeStatus;
    },
    changeDescription: string,
  ) => {
    const now = new Date().toISOString();
    updateActiveProject(
      (p) => {
        const nextNodes = p.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const nextVer = n.version + 1;
          return {
            ...n,
            ...updates,
            version: nextVer,
            updatedAt: now,
            versions: [
              ...n.versions,
              {
                version: nextVer,
                ...updates,
                timestamp: now,
                changeDescription,
                changeSource: 'user_edit' as const,
                approvalStatus: 'approved' as const,
                previousSnapshot: {
                  title: n.title,
                  description: n.description,
                  detailedContent: n.detailedContent,
                },
              },
            ],
          };
        });
        const { issues, nodeScores } = runDeterministicValidation(nextNodes, p.edges);
        return {
          ...p,
          nodes: nextNodes.map((n) => ({
            ...n,
            qualityScore: nodeScores[n.id]?.qualityScore ?? n.qualityScore,
            qualityStatus: nodeScores[n.id]?.qualityStatus ?? n.qualityStatus,
          })),
          validationIssues: issues,
          auditLog: [
            {
              id: `log-${Date.now()}`,
              timestamp: now,
              action: 'NODE_UPDATED',
              actor: 'User',
              details: `Updated ${nodeId}: ${changeDescription}`,
              nodeIds: [nodeId],
            },
            ...p.auditLog,
          ],
        };
      },
      { pushUndo: true },
    );
    showToast(`Saved new version of ${nodeId}.`, 'success');
  };

  const handleDeleteNode = (nodeId: string) => {
    const now = new Date().toISOString();
    updateActiveProject(
      (p) => ({
        ...p,
        nodes: p.nodes.filter((n) => n.id !== nodeId),
        edges: p.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
        auditLog: [
          {
            id: `log-${Date.now()}`,
            timestamp: now,
            action: 'NODE_DELETED',
            actor: 'User',
            details: `Deleted node ${nodeId} and its connected links.`,
            nodeIds: [nodeId],
          },
          ...p.auditLog,
        ],
      }),
      { pushUndo: true },
    );
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
    showToast(`Deleted ${nodeId}.`, 'info');
  };

  const handleAddEdge = (source: string, target: string, label: EdgeRelationType = 'depends_on') => {
    updateActiveProject(
      (p) => {
        if (p.edges.some((e) => e.source === source && e.target === target)) return p;
        const edge: SpecEdge = {
          id: `e-${source}-${target}-${Date.now()}`,
          source,
          target,
          label,
        };
        return {
          ...p,
          edges: [...p.edges, edge],
          auditLog: [
            {
              id: `log-${Date.now()}`,
              timestamp: new Date().toISOString(),
              action: 'LINK_CREATED',
              actor: 'User',
              details: `Connected ${source} —[${label}]→ ${target}`,
              nodeIds: [source, target],
            },
            ...p.auditLog,
          ],
        };
      },
      { pushUndo: true },
    );
    showToast(`Linked ${source} → ${target}.`, 'success');
  };

  const handleDeleteEdge = (edgeId: string) => {
    updateActiveProject(
      (p) => ({ ...p, edges: p.edges.filter((e) => e.id !== edgeId) }),
      { pushUndo: true },
    );
  };

  // Node version restore (always creates a NEW version event)
  const handleRestoreNodeVersion = (nodeId: string, versionNumber: number) => {
    const now = new Date().toISOString();
    updateActiveProject(
      (p) => ({
        ...p,
        nodes: p.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const target = n.versions.find((v) => v.version === versionNumber);
          if (!target) return n;
          const nextVer = n.version + 1;
          return {
            ...n,
            title: target.title,
            description: target.description,
            detailedContent: target.detailedContent,
            status: target.status,
            priority: target.priority,
            version: nextVer,
            updatedAt: now,
            versions: [
              ...n.versions,
              {
                version: nextVer,
                title: target.title,
                description: target.description,
                detailedContent: target.detailedContent,
                status: target.status,
                priority: target.priority,
                timestamp: now,
                changeDescription: `Restored content from v${versionNumber}`,
                changeSource: 'restore' as const,
                approvalStatus: 'approved' as const,
                previousSnapshot: {
                  title: n.title,
                  description: n.description,
                  detailedContent: n.detailedContent,
                },
              },
            ],
          };
        }),
        auditLog: [
          {
            id: `log-${Date.now()}`,
            timestamp: now,
            action: 'NODE_VERSION_RESTORED',
            actor: 'User',
            details: `Restored ${nodeId} to snapshot v${versionNumber} as a new version.`,
            nodeIds: [nodeId],
          },
          ...p.auditLog,
        ],
      }),
      { pushUndo: true },
    );
    showToast(`Restored ${nodeId} from v${versionNumber}.`, 'success');
  };

  // Clarifications
  const handleGenerateClarifications = async () => {
    if (!activeProject) return;
    setIsGeneratingClarify(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(activeProject.id)}/clarify/generate`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate questions.');
      replaceActiveProjectFromServer(data.project);
      showToast(`Added ${data.addedCount} new clarification question(s).`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Clarification error.', 'error');
    } finally {
      setIsGeneratingClarify(false);
    }
  };

  const handleAnswerClarification = (questionId: string, answer: string) => {
    const now = new Date().toISOString();
    updateActiveProject((p) => {
      const q = p.clarifications.find((c) => c.id === questionId);
      if (!q) return p;
      const nextNodes = p.nodes.map((n) => {
        if (n.id !== q.targetNodeId) return n;
        const nextVer = n.version + 1;
        const note = `[Clarified ${now.slice(0, 10)}] ${q.question} → ${answer}`;
        const updatedDetail = `${n.detailedContent}\n\nClarification decision: ${answer}`;
        return {
          ...n,
          detailedContent: updatedDetail,
          evidenceNotes: [...(n.evidenceNotes ?? []), note],
          version: nextVer,
          updatedAt: now,
          versions: [
            ...n.versions,
            {
              version: nextVer,
              title: n.title,
              description: n.description,
              detailedContent: updatedDetail,
              status: n.status,
              priority: n.priority,
              timestamp: now,
              changeDescription: `Clarification answered: ${q.question.slice(0, 60)}`,
              changeSource: 'clarification' as const,
              approvalStatus: 'approved' as const,
              previousSnapshot: {
                title: n.title,
                description: n.description,
                detailedContent: n.detailedContent,
              },
            },
          ],
        };
      });
      const { issues, nodeScores } = runDeterministicValidation(nextNodes, p.edges);
      return {
        ...p,
        nodes: nextNodes.map((n) => ({
          ...n,
          qualityScore: nodeScores[n.id]?.qualityScore ?? n.qualityScore,
          qualityStatus: nodeScores[n.id]?.qualityStatus ?? n.qualityStatus,
        })),
        validationIssues: issues,
        clarifications: p.clarifications.map((c) =>
          c.id === questionId ? { ...c, status: 'answered' as const, answer, answeredAt: now } : c,
        ),
        auditLog: [
          {
            id: `log-${Date.now()}`,
            timestamp: now,
            action: 'CLARIFICATION_ANSWERED',
            actor: 'User',
            details: `Answered question on ${q.targetNodeId}; original client statement preserved.`,
            nodeIds: [q.targetNodeId],
          },
          ...p.auditLog,
        ],
      };
    });
    showToast('Answer recorded as new evidence version.', 'success');
  };

  // Validation
  const handleRunValidation = async (useAI: boolean) => {
    if (!activeProject) return;
    setIsValidating(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(activeProject.id)}/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ useAI }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Validation failed.');
      replaceActiveProjectFromServer(data.project);
      showToast(
        useAI ? 'AI validation completed with proposed fixes.' : 'Rule-based validation updated.',
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Validation failed.', 'error');
    } finally {
      setIsValidating(false);
    }
  };

  const handleApplyValidationFix = (issueId: string) => {
    const now = new Date().toISOString();
    updateActiveProject((p) => {
      const issue = p.validationIssues.find((i) => i.id === issueId);
      if (!issue?.suggestedFix) return p;
      const fix = issue.suggestedFix;
      const nextNodes = p.nodes.map((n) => {
        if (n.id !== issue.nodeId) return n;
        const nextVer = n.version + 1;
        return {
          ...n,
          title: fix.title,
          description: fix.description,
          detailedContent: fix.detailedContent,
          version: nextVer,
          updatedAt: now,
          versions: [
            ...n.versions,
            {
              version: nextVer,
              title: fix.title,
              description: fix.description,
              detailedContent: fix.detailedContent,
              status: n.status,
              priority: n.priority,
              timestamp: now,
              changeDescription: `Applied AI validation fix (${issue.category})`,
              changeSource: 'validation_fix' as const,
              approvalStatus: 'approved' as const,
              previousSnapshot: {
                title: n.title,
                description: n.description,
                detailedContent: n.detailedContent,
              },
            },
          ],
        };
      });
      const { nodeScores } = runDeterministicValidation(nextNodes, p.edges);
      return {
        ...p,
        nodes: nextNodes.map((n) => ({
          ...n,
          qualityScore: nodeScores[n.id]?.qualityScore ?? n.qualityScore,
          qualityStatus: nodeScores[n.id]?.qualityStatus ?? n.qualityStatus,
        })),
        validationIssues: p.validationIssues.map((i) =>
          i.id === issueId ? { ...i, status: 'applied' as const } : i,
        ),
        auditLog: [
          {
            id: `log-${Date.now()}`,
            timestamp: now,
            action: 'VALIDATION_FIX_APPLIED',
            actor: 'User + AI',
            details: `Applied fix to ${issue.nodeId} (${issue.category}).`,
            nodeIds: [issue.nodeId],
          },
          ...p.auditLog,
        ],
      };
    });
    showToast('AI validation fix applied as new version.', 'success');
  };

  // Enrichment (Serper API)
  const handleRunEnrich = async (scope: 'single' | 'all' | 'outdated', nodeIds?: string[]) => {
    if (!activeProject) return;
    setIsEnriching(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(activeProject.id)}/enrich`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, nodeIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Enrichment failed.');
      replaceActiveProjectFromServer(data.project);
      if (data.enrichedNodeIds?.length > 0) {
        showToast(
          `Prepared enrichment for ${data.enrichedNodeIds.length} node(s) (${data.searchesExecuted} live searches, ${data.cacheHits} cached).`,
          'success',
        );
      } else if (data.errors?.length > 0) {
        showToast(data.errors[0].error, 'error');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Enrichment failed.', 'error');
    } finally {
      setIsEnriching(false);
    }
  };

  const handleFetchNodeTechnologies = useCallback(
    async (nodeId: string, force = false) => {
      if (!activeProject) return;
      const key = `${activeProject.id}:${nodeId}`;
      setFetchingTechNodeIds((prev) => ({ ...prev, [key]: true }));
      setTechErrorByNode((prev) => {
        if (!prev[key]) return prev;
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
      try {
        const res = await fetch(
          `/api/projects/${encodeURIComponent(activeProject.id)}/nodes/${encodeURIComponent(nodeId)}/technologies`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ force }),
          },
        );
        const data = (await res.json()) as {
          project?: ProjectRecord;
          nodeId?: string;
          technologies?: NodeTechnology[];
          technologiesVersion?: number;
          serperConfigured?: boolean;
          message?: string;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || 'Failed to look up node technologies.');
        if (data.serperConfigured === false && data.message) {
          setTechErrorByNode((prev) => ({ ...prev, [key]: data.message! }));
        }
        if (data.project) {
          const updatedNodes = data.project.nodes;
          const updatedSerper = data.project.serperUsage;
          const updatedNode = updatedNodes.find((n) => n.id === nodeId);
          setProjects((prev) =>
            prev.map((p) => {
              if (p.id !== activeProject.id) return p;
              return {
                ...p,
                serperUsage: updatedSerper,
                nodes: p.nodes.map((n) =>
                  n.id === nodeId && updatedNode
                    ? {
                        ...n,
                        technologies: updatedNode.technologies,
                        technologiesVersion: updatedNode.technologiesVersion,
                      }
                    : n,
                ),
              };
            }),
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Serper technology lookup failed.';
        setTechErrorByNode((prev) => ({ ...prev, [key]: msg }));
        if (force) showToast(msg, 'error');
      } finally {
        setFetchingTechNodeIds((prev) => ({ ...prev, [key]: false }));
      }
    },
    [activeProject, showToast],
  );

  const handleScanProjectTechnologies = useCallback(
    async (nodeIds?: string[], force = false) => {
      if (!activeProject) return;
      setIsScanningTech(true);
      try {
        const res = await fetch(
          `/api/projects/${encodeURIComponent(activeProject.id)}/technologies/scan`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nodeIds, force }),
          },
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to scan project technologies.');
        if (data.project) {
          replaceActiveProjectFromServer(data.project);
        }
        showToast(
          data.scannedNodeIds?.length
            ? `Scanned ${data.scannedNodeIds.length} node(s) via Serper (${data.searchesExecuted} searches, ${data.cacheHits} cached).`
            : 'All project nodes are already scanned for technologies.',
          'success',
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Technology scan failed.', 'error');
      } finally {
        setIsScanningTech(false);
      }
    },
    [activeProject, replaceActiveProjectFromServer, showToast],
  );

  const handleApproveEnrichment = (nodeId: string, editedSummary?: string) => {
    const now = new Date().toISOString();
    updateActiveProject((p) => ({
      ...p,
      nodes: p.nodes.map((n) => {
        if (n.id !== nodeId || !n.pendingEnrichment) return n;
        const enr = n.pendingEnrichment;
        const summary = editedSummary ?? enr.summary;
        const existingUrls = new Set(n.externalReferences.map((r) => r.url));
        const mergedRefs = [
          ...n.externalReferences,
          ...enr.references.filter((r) => !existingUrls.has(r.url)),
        ];
        const techBlock = [
          `\n\n[External Technical Reference — Serper Enriched ${now.slice(0, 10)}]`,
          summary,
          enr.technicalDetails.length ? `Technical Details:\n- ${enr.technicalDetails.join('\n- ')}` : '',
          enr.securityConsiderations.length ? `Security:\n- ${enr.securityConsiderations.join('\n- ')}` : '',
        ]
          .filter(Boolean)
          .join('\n');
        const nextContent = `${n.detailedContent}${techBlock}`;
        const nextVer = n.version + 1;
        return {
          ...n,
          detailedContent: nextContent,
          externalReferences: mergedRefs,
          enrichmentStatus: 'enriched' as const,
          pendingEnrichment: undefined,
          version: nextVer,
          updatedAt: now,
          versions: [
            ...n.versions,
            {
              version: nextVer,
              title: n.title,
              description: n.description,
              detailedContent: nextContent,
              status: n.status,
              priority: n.priority,
              timestamp: now,
              changeDescription: `Approved external knowledge enrichment (${enr.references.length} refs).`,
              changeSource: 'enrichment' as const,
              approvalStatus: 'approved' as const,
              previousSnapshot: {
                title: n.title,
                description: n.description,
                detailedContent: n.detailedContent,
              },
            },
          ],
        };
      }),
      auditLog: [
        {
          id: `log-${Date.now()}`,
          timestamp: now,
          action: 'ENRICHMENT_APPROVED',
          actor: 'User',
          details: `Approved Serper technical enrichment for ${nodeId}.`,
          nodeIds: [nodeId],
        },
        ...p.auditLog,
      ],
    }));
    showToast(`Approved enrichment for ${nodeId}.`, 'success');
  };

  const handleRejectEnrichment = (nodeId: string) => {
    updateActiveProject((p) => ({
      ...p,
      nodes: p.nodes.map((n) =>
        n.id === nodeId
          ? { ...n, pendingEnrichment: undefined, enrichmentStatus: n.externalReferences.length ? 'enriched' : 'not_enriched' }
          : n,
      ),
    }));
    showToast(`Rejected enrichment suggestion for ${nodeId}.`, 'info');
  };

  // Change Impact & What-If Simulator
  const handleRunSimulation = async (params: {
    triggerNodeId: string;
    mode: 'what_if' | 'direct_edit';
    proposedChangeSummary: string;
    proposedNodeContent: { title: string; description: string; detailedContent: string };
  }) => {
    if (!activeProject) return;
    setIsSimulating(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(activeProject.id)}/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Simulation failed.');
      replaceActiveProjectFromServer(data.project);
      setSelectedNodeId(params.triggerNodeId);
      setInspectorTab('impact');
      showToast(
        `Impact analysis complete: ${data.simulation.impacts.length} node(s) affected (${data.simulation.overallRisk} risk).`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Simulation failed.', 'error');
    } finally {
      setIsSimulating(false);
    }
  };



  const handleDecideImpact = (nodeId: string, decision: 'approved' | 'rejected') => {
    updateActiveProject((p) => {
      if (!p.activeSimulation) return p;
      return {
        ...p,
        activeSimulation: {
          ...p.activeSimulation,
          impacts: p.activeSimulation.impacts.map((imp) =>
            imp.nodeId === nodeId ? { ...imp, decision } : imp,
          ),
        },
      };
    });
  };

  const handleCommitSimulation = () => {
    if (!activeProject?.activeSimulation) return;
    const sim = activeProject.activeSimulation;
    const now = new Date().toISOString();
    const approvedMap = new Map(
      sim.impacts.filter((i) => i.decision === 'approved').map((i) => [i.nodeId, i]),
    );
    const changedIds = [sim.triggerNodeId, ...Array.from(approvedMap.keys())];

    updateActiveProject(
      (p) => {
        const nextNodes = p.nodes.map((n) => {
          if (n.id === sim.triggerNodeId) {
            const nextVer = n.version + 1;
            return {
              ...n,
              ...sim.proposedNodeContent,
              status: 'approved' as const,
              version: nextVer,
              updatedAt: now,
              versions: [
                ...n.versions,
                {
                  version: nextVer,
                  ...sim.proposedNodeContent,
                  status: 'approved' as const,
                  priority: n.priority,
                  timestamp: now,
                  changeDescription: `Committed change: ${sim.proposedChangeSummary}`,
                  changeSource: 'impact_propagation' as const,
                  approvalStatus: 'approved' as const,
                  previousSnapshot: {
                    title: n.title,
                    description: n.description,
                    detailedContent: n.detailedContent,
                  },
                },
              ],
            };
          }
          const imp = approvedMap.get(n.id);
          if (imp) {
            const nextVer = n.version + 1;
            return {
              ...n,
              ...imp.after,
              version: nextVer,
              updatedAt: now,
              versions: [
                ...n.versions,
                {
                  version: nextVer,
                  ...imp.after,
                  status: n.status,
                  priority: n.priority,
                  timestamp: now,
                  changeDescription: `Propagated update from ${sim.triggerNodeId}: ${imp.reason.slice(0, 80)}`,
                  changeSource: 'impact_propagation' as const,
                  triggerNodeId: sim.triggerNodeId,
                  approvalStatus: 'approved' as const,
                  previousSnapshot: imp.before,
                },
              ],
            };
          }
          return n;
        });

        const nextProjVer = p.currentVersion + 1;
        const { issues, nodeScores } = runDeterministicValidation(nextNodes, p.edges);
        const scored = nextNodes.map((n) => ({
          ...n,
          qualityScore: nodeScores[n.id]?.qualityScore ?? n.qualityScore,
          qualityStatus: nodeScores[n.id]?.qualityStatus ?? n.qualityStatus,
        }));

        return {
          ...p,
          currentVersion: nextProjVer,
          nodes: scored,
          validationIssues: issues,
          activeSimulation: null,
          projectVersions: [
            ...p.projectVersions,
            {
              id: `pv-${Date.now()}`,
              versionNumber: nextProjVer,
              label: `Impact Commit: ${sim.triggerNodeId}`,
              description: `${sim.proposedChangeSummary} (${approvedMap.size} dependent update(s) approved).`,
              timestamp: now,
              source: 'impact_commit',
              isBaseline: false,
              changedNodeIds: changedIds,
              nodes: scored,
              edges: p.edges,
            },
          ],
          auditLog: [
            {
              id: `log-${Date.now()}`,
              timestamp: now,
              action: 'SIMULATION_COMMITTED',
              actor: 'User',
              details: `Committed v${nextProjVer} with ${changedIds.length} updated node(s) from ${sim.triggerNodeId}.`,
              nodeIds: changedIds,
            },
            ...p.auditLog,
          ],
        };
      },
      { pushUndo: true },
    );

    showToast(`Committed ${changedIds.length} node update(s) as new project version.`, 'success');
  };

  // Project-level Version History
  const handleCreateSnapshot = (label: string, isBaseline: boolean) => {
    const now = new Date().toISOString();
    updateActiveProject((p) => {
      const nextVer = p.currentVersion + 1;
      return {
        ...p,
        currentVersion: nextVer,
        approvedBaselineVersion: isBaseline ? nextVer : p.approvedBaselineVersion,
        projectVersions: [
          ...p.projectVersions,
          {
            id: `pv-${Date.now()}`,
            versionNumber: nextVer,
            label,
            description: `Manual project snapshot (${p.nodes.length} nodes, ${p.edges.length} links).`,
            timestamp: now,
            source: isBaseline ? 'baseline' : 'edit',
            isBaseline,
            changedNodeIds: [],
            nodes: p.nodes,
            edges: p.edges,
          },
        ],
        auditLog: [
          {
            id: `log-${Date.now()}`,
            timestamp: now,
            action: 'SNAPSHOT_CREATED',
            actor: 'User',
            details: `Saved project snapshot v${nextVer}: ${label}`,
          },
          ...p.auditLog,
        ],
      };
    });
    showToast(`Saved project snapshot "${label}".`, 'success');
  };

  const handleRestoreProjectVersion = (versionNumber: number) => {
    const now = new Date().toISOString();
    updateActiveProject(
      (p) => {
        const snap = p.projectVersions.find((v) => v.versionNumber === versionNumber);
        if (!snap) return p;
        const nextVer = p.currentVersion + 1;
        return {
          ...p,
          currentVersion: nextVer,
          nodes: snap.nodes,
          edges: snap.edges,
          activeSimulation: null,
          projectVersions: [
            ...p.projectVersions,
            {
              id: `pv-${Date.now()}`,
              versionNumber: nextVer,
              label: `Restored from v${versionNumber}`,
              description: `Restored complete graph state from v${versionNumber} (${snap.label}).`,
              timestamp: now,
              source: 'restore',
              isBaseline: false,
              changedNodeIds: snap.nodes.map((n) => n.id),
              nodes: snap.nodes,
              edges: snap.edges,
            },
          ],
          auditLog: [
            {
              id: `log-${Date.now()}`,
              timestamp: now,
              action: 'PROJECT_RESTORED',
              actor: 'User',
              details: `Restored project from v${versionNumber} as new version v${nextVer}.`,
            },
            ...p.auditLog,
          ],
        };
      },
      { pushUndo: true },
    );
    setFitTrigger((t) => t + 1);
    showToast(`Restored graph from v${versionNumber} as new version.`, 'success');
  };

  const handleSetBaseline = (versionNumber: number) => {
    updateActiveProject((p) => ({
      ...p,
      approvedBaselineVersion: versionNumber,
      projectVersions: p.projectVersions.map((v) => ({
        ...v,
        isBaseline: v.versionNumber === versionNumber,
      })),
      auditLog: [
        {
          id: `log-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: 'BASELINE_SET',
          actor: 'User',
          details: `Marked v${versionNumber} as approved baseline.`,
        },
        ...p.auditLog,
      ],
    }));
    showToast(`Marked v${versionNumber} as approved baseline.`, 'success');
  };

  // AI Assistant Chat (READ / WRITE) — optimistic prompt display + safe JSON parsing + async job polling
  const handleSendChat = async (mode: 'read' | 'write', message: string) => {
    if (!activeProject) return;
    const projectId = activeProject.id;
    const optimisticId = `msg-opt-${Date.now()}`;
    const optimisticMsg = {
      id: optimisticId,
      role: 'user' as const,
      mode,
      content: message,
      timestamp: new Date().toISOString(),
    };
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? { ...p, chatMessages: [...(p.chatMessages ?? []), optimisticMsg] }
          : p,
      ),
    );
    setIsChatLoading(true);
    const parseSafe = async (res: Response): Promise<Record<string, unknown>> => {
      const text = await res.text();
      if (!text) return {};
      try {
        return JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw new Error(
          res.ok
            ? 'Server returned an unexpected response.'
            : `Chat server returned status ${res.status}. Please retry.`,
        );
      }
    };
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, message }),
      });
      const data = await parseSafe(res);
      if (!res.ok) throw new Error(String(data.error || 'Assistant request failed.'));

      if (typeof data.jobId === 'string') {
        const jobId = data.jobId;
        const maxAttempts = 120;
        let transientFailures = 0;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          await new Promise((r) => setTimeout(r, 1200));
          let pollRes: Response;
          try {
            pollRes = await fetch(`/api/projects/chat/${encodeURIComponent(jobId)}`);
            transientFailures = 0;
          } catch {
            transientFailures += 1;
            if (transientFailures >= 5) {
              throw new Error('Network interrupted while waiting for assistant reply. Please retry.');
            }
            continue;
          }
          const pollData = await parseSafe(pollRes);
          if (!pollRes.ok) {
            throw new Error(String(pollData.error || 'Assistant request failed.'));
          }
          if (pollData.status === 'done' && pollData.project) {
            replaceActiveProjectFromServer(pollData.project as ProjectRecord);
            return;
          }
          if (pollData.status === 'error') {
            throw new Error(String(pollData.error || 'Assistant request failed.'));
          }
        }
        throw new Error('Assistant reply timed out. Please try a shorter prompt.');
      }

      if (data.project) {
        replaceActiveProjectFromServer(data.project as ProjectRecord);
      }
    } catch (err) {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? { ...p, chatMessages: (p.chatMessages ?? []).filter((m) => m.id !== optimisticId) }
            : p,
        ),
      );
      showToast(err instanceof Error ? err.message : 'Assistant request failed.', 'error');
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleApproveChatPlan = async (messageId: string) => {
    if (!activeProject) return;
    const msg = activeProject.chatMessages.find((m) => m.id === messageId);
    const plan = msg?.proposedPlan;
    if (!plan || plan.status !== 'pending') return;

    const now = new Date().toISOString();
    const enrichNodeIds: string[] = [];
    const simRef: {
      current: {
        triggerNodeId: string;
        proposedChangeSummary: string;
        proposedNodeContent: { title: string; description: string; detailedContent: string };
      } | null;
    } = { current: null };
    const touchedRef: { current: string | null } = { current: null };

    updateActiveProject(
      (p) => {
        let nextNodes = [...p.nodes];
        let nextEdges = [...p.edges];
        const changedIds: string[] = [];
        const createdIds = new Set<string>();
        const tempIdToRealId = new Map<string, string>();

        const resolveNodeId = (raw: unknown): string | null => {
          if (!raw) return null;
          const s = String(raw).trim();
          if (!s) return null;
          const lower = s.toLowerCase();
          if (tempIdToRealId.has(lower)) return tempIdToRealId.get(lower)!;
          const match = nextNodes.find((n) => n.id.toLowerCase() === lower);
          return match ? match.id : null;
        };

        // Pass 1: node creations, updates, deletions, and edge deletions
        for (const act of plan.actions) {
          const pl = act.payload;
          if (act.action === 'create_node') {
            const type = (pl.type as SpecNodeType) || 'functional_req';
            const id = generateNextNodeId(type, nextNodes);
            const tempKey = String(pl.tempId || pl.id || '').trim().toLowerCase();
            if (tempKey) {
              tempIdToRealId.set(tempKey, id);
            }
            const title = String(pl.title || act.summary || 'Specification Item').trim();
            const description = String(pl.description || title).trim();
            const detailedContent = String(pl.detailedContent || description).trim();
            nextNodes.push({
              id,
              type,
              title,
              description,
              detailedContent,
              source: {
                documentName: 'ai_assistant_write_mode',
                section: 'Approved Plan',
                originalStatement: plan.summary,
                isInferred: true,
              },
              priority: (pl.priority as NodePriority) || 'medium',
              status: (pl.status as NodeStatus) || 'proposed',
              qualityScore: 82,
              qualityStatus: 'good',
              enrichmentStatus: 'not_enriched',
              externalReferences: [],
              position: { x: 180 + (nextNodes.length % 4) * 280, y: 120 + Math.floor(nextNodes.length / 4) * 150 },
              createdAt: now,
              updatedAt: now,
              version: 1,
              versions: [
                {
                  version: 1,
                  title,
                  description,
                  detailedContent,
                  status: (pl.status as NodeStatus) || 'proposed',
                  priority: (pl.priority as NodePriority) || 'medium',
                  timestamp: now,
                  changeDescription: act.summary,
                  changeSource: 'ai_assistant',
                  approvalStatus: 'approved',
                },
              ],
            });
            changedIds.push(id);
            createdIds.add(id);
            if (!touchedRef.current) touchedRef.current = id;
          } else if (act.action === 'update_node') {
            const targetId = resolveNodeId(pl.nodeId ?? pl.id);
            if (!targetId) continue;
            nextNodes = nextNodes.map((n) => {
              if (n.id !== targetId) return n;
              const updatedTitle = pl.title && String(pl.title).trim() ? String(pl.title).trim() : n.title;
              const updatedDesc =
                pl.description && String(pl.description).trim() ? String(pl.description).trim() : n.description;
              const updatedDetail =
                pl.detailedContent && String(pl.detailedContent).trim()
                  ? String(pl.detailedContent).trim()
                  : n.detailedContent;
              const updatedPriority = (pl.priority as NodePriority) || n.priority;
              const updatedStatus = (pl.status as NodeStatus) || n.status;

              const changed =
                updatedTitle !== n.title ||
                updatedDesc !== n.description ||
                updatedDetail !== n.detailedContent ||
                updatedPriority !== n.priority ||
                updatedStatus !== n.status;
              if (!changed) return n;

              const nextVer = n.version + 1;
              return {
                ...n,
                title: updatedTitle,
                description: updatedDesc,
                detailedContent: updatedDetail,
                priority: updatedPriority,
                status: updatedStatus,
                version: nextVer,
                updatedAt: now,
                versions: [
                  ...n.versions,
                  {
                    version: nextVer,
                    title: updatedTitle,
                    description: updatedDesc,
                    detailedContent: updatedDetail,
                    status: updatedStatus,
                    priority: updatedPriority,
                    timestamp: now,
                    changeDescription: act.summary,
                    changeSource: 'ai_assistant',
                    approvalStatus: 'approved',
                    previousSnapshot: {
                      title: n.title,
                      description: n.description,
                      detailedContent: n.detailedContent,
                    },
                  },
                ],
              };
            });
            changedIds.push(targetId);
            if (!touchedRef.current) touchedRef.current = targetId;
          } else if (act.action === 'delete_node') {
            const targetId = resolveNodeId(pl.nodeId ?? pl.id);
            if (!targetId) continue;
            nextNodes = nextNodes.filter((n) => n.id !== targetId);
            nextEdges = nextEdges.filter((e) => e.source !== targetId && e.target !== targetId);
            changedIds.push(targetId);
          } else if (act.action === 'delete_edge') {
            const edgeId = pl.edgeId ? String(pl.edgeId) : null;
            const src = resolveNodeId(pl.source);
            const tgt = resolveNodeId(pl.target);
            nextEdges = nextEdges.filter((e) => {
              if (edgeId && e.id === edgeId) return false;
              if (src && tgt && e.source === src && e.target === tgt) return false;
              return true;
            });
          }
        }

        // Pass 2: wire edges (now all newly created node tempIds resolve to canonical IDs)
        for (const act of plan.actions) {
          const pl = act.payload;
          if (act.action === 'create_edge') {
            const source = resolveNodeId(pl.source);
            const target = resolveNodeId(pl.target);
            if (!source || !target || source === target) continue;
            const label = (pl.label as EdgeRelationType) || 'relates_to';
            const exists = nextEdges.some(
              (e) => e.source === source && e.target === target && e.label === label,
            );
            if (exists) continue;
            nextEdges.push({
              id: `e-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              source,
              target,
              label,
              isInferred: true,
            });
          } else if (act.action === 'enrich_nodes' && Array.isArray(pl.nodeIds)) {
            for (const rawId of pl.nodeIds) {
              const resolved = resolveNodeId(rawId);
              if (resolved) enrichNodeIds.push(resolved);
            }
          } else if (act.action === 'simulate_impact') {
            const triggerId = resolveNodeId(pl.nodeId ?? pl.id);
            const triggerNode = triggerId ? nextNodes.find((n) => n.id === triggerId) : undefined;
            if (triggerNode && !simRef.current) {
              simRef.current = {
                triggerNodeId: triggerNode.id,
                proposedChangeSummary: String(pl.summary || act.summary || 'Proposed specification update'),
                proposedNodeContent: {
                  title: String(pl.proposedTitle || triggerNode.title),
                  description: String(pl.proposedDescription || triggerNode.description),
                  detailedContent: String(pl.proposedDetailedContent || triggerNode.detailedContent),
                },
              };
            }
          }
        }

        // Smartly position newly created nodes adjacent to their connected neighbor without overlapping existing nodes
        if (createdIds.size > 0) {
          const nodeMap = new Map(nextNodes.map((n) => [n.id, n]));
          const occupied: Array<{ x: number; y: number }> = nextNodes
            .filter((n) => !createdIds.has(n.id))
            .map((n) => ({ x: n.position.x, y: n.position.y }));

          const isFree = (x: number, y: number) =>
            occupied.every((p) => Math.abs(p.x - x) >= 290 || Math.abs(p.y - y) >= 135);

          const findFreeSpot = (anchorX: number, anchorY: number, preferRight: boolean): { x: number; y: number } => {
            const xDir = preferRight ? 1 : -1;
            const candidates: Array<[number, number]> = [
              [anchorX + 330 * xDir, anchorY],
              [anchorX + 330 * xDir, anchorY + 145],
              [anchorX + 330 * xDir, anchorY - 145],
              [anchorX, anchorY + 150],
              [anchorX, anchorY - 150],
              [anchorX + 330 * xDir, anchorY + 290],
              [anchorX + 330 * xDir, anchorY - 290],
              [anchorX + 660 * xDir, anchorY],
            ];
            for (const [cx, cy] of candidates) {
              if (isFree(cx, cy)) return { x: Math.round(cx), y: Math.round(cy) };
            }
            let step = 1;
            while (step < 20) {
              const cy = anchorY + step * 150;
              if (isFree(anchorX + 330 * xDir, cy)) {
                return { x: Math.round(anchorX + 330 * xDir), y: Math.round(cy) };
              }
              step += 1;
            }
            return { x: Math.round(anchorX + 330 * xDir), y: Math.round(anchorY + 150) };
          };

          const maxExistingY = occupied.reduce((m, p) => Math.max(m, p.y), 100);
          const avgExistingX =
            occupied.length > 0 ? occupied.reduce((s, p) => s + p.x, 0) / occupied.length : 180;

          nextNodes = nextNodes.map((n) => {
            if (!createdIds.has(n.id)) return n;
            const incoming = nextEdges.find((e) => e.target === n.id && !createdIds.has(e.source));
            const outgoing = nextEdges.find((e) => e.source === n.id && !createdIds.has(e.target));
            const anchor = incoming
              ? nodeMap.get(incoming.source)
              : outgoing
                ? nodeMap.get(outgoing.target)
                : undefined;
            const pos = anchor
              ? findFreeSpot(anchor.position.x, anchor.position.y, Boolean(incoming))
              : findFreeSpot(avgExistingX, maxExistingY + 20, true);
            occupied.push(pos);
            return { ...n, position: pos };
          });
        }

        const nextVer = p.currentVersion + 1;
        const { issues, nodeScores } = runDeterministicValidation(nextNodes, nextEdges, p.scope);
        const scoredNodes = nextNodes.map((n) => ({
          ...n,
          qualityScore: nodeScores[n.id]?.qualityScore ?? n.qualityScore,
          qualityStatus: nodeScores[n.id]?.qualityStatus ?? n.qualityStatus,
        }));

        return {
          ...p,
          currentVersion: nextVer,
          nodes: scoredNodes,
          edges: nextEdges,
          validationIssues: issues,
          chatMessages: p.chatMessages.map((m) =>
            m.id === messageId && m.proposedPlan
              ? { ...m, proposedPlan: { ...m.proposedPlan, status: 'executed' as const } }
              : m,
          ),
          projectVersions: [
            ...p.projectVersions,
            {
              id: `pv-${Date.now()}`,
              versionNumber: nextVer,
              label: `AI Plan Executed`,
              description: plan.summary,
              timestamp: now,
              source: 'ai_assistant',
              isBaseline: false,
              changedNodeIds: changedIds,
              nodes: scoredNodes,
              edges: nextEdges,
            },
          ],
          auditLog: [
            {
              id: `log-${Date.now()}`,
              timestamp: now,
              action: 'AI_PLAN_EXECUTED',
              actor: 'AI Assistant (Approved)',
              details: `${plan.summary} (${plan.actions.length} action(s))`,
              nodeIds: changedIds,
            },
            ...p.auditLog,
          ],
        };
      },
      { pushUndo: true },
    );

    if (touchedRef.current) {
      setSelectedNodeId(touchedRef.current);
    }

    if (enrichNodeIds.length > 0) {
      await handleRunEnrich('single', enrichNodeIds);
    }

    if (simRef.current) {
      await handleRunSimulation({
        triggerNodeId: simRef.current.triggerNodeId,
        mode: 'what_if',
        proposedChangeSummary: simRef.current.proposedChangeSummary,
        proposedNodeContent: simRef.current.proposedNodeContent,
      });
    }

    showToast('Approved AI modification plan executed and versioned.', 'success');
  };

  const handleRejectChatPlan = (messageId: string) => {
    updateActiveProject((p) => ({
      ...p,
      chatMessages: p.chatMessages.map((m) =>
        m.id === messageId && m.proposedPlan
          ? { ...m, proposedPlan: { ...m.proposedPlan, status: 'rejected' as const } }
          : m,
      ),
    }));
  };

  if (loading || !activeProject) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#090D16] text-sm text-slate-400">
        Loading Vision2Build workspace...
      </div>
    );
  }

  const openClarificationCount = activeProject.clarifications.filter((c) => c.status === 'open').length;
  const openValidationCount = activeProject.validationIssues.filter((i) => i.status === 'open').length;
  const pendingEnrichmentCount = activeProject.nodes.filter(
    (n) => n.pendingEnrichment && n.pendingEnrichment.status === 'pending',
  ).length;

  return (
    <ReactFlowProvider>
      <div className="flex h-full w-full flex-col overflow-hidden bg-[#f6f7f9] text-slate-900 transition-colors duration-200 dark:bg-[#0e0f12] dark:text-[#eceef2]">
        <TopBar
          projects={projects}
          activeProject={activeProject}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          openClarificationCount={openClarificationCount}
          openValidationCount={openValidationCount}
          pendingEnrichmentCount={pendingEnrichmentCount}
          onSelectProject={handleSelectProject}
          onNewProject={() => setShowNewProject(true)}
          onDeleteProject={handleDeleteProject}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onOpenClarify={() => setShowClarify(true)}
          onOpenEnrich={() => setShowEnrich(true)}
          onOpenValidate={() => setShowValidate(true)}
          onOpenHistory={() => setShowHistory(true)}
          onOpenBlueprint={() => setShowBlueprint(true)}
          onExportJson={() => {
            const blob = new Blob([JSON.stringify(activeProject, null, 2)], {
              type: 'application/json',
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${activeProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-spec.json`;
            a.click();
            URL.revokeObjectURL(url);
            showToast(`Exported "${activeProject.name}" as JSON.`, 'success');
          }}
          onImportJson={async (file) => {
            try {
              const raw = await file.text();
              const parsed = JSON.parse(raw) as Partial<ProjectRecord>;
              if (!parsed || !parsed.name || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
                throw new Error('Invalid project JSON file.');
              }
              const payload: Partial<ProjectRecord> = {
                ...parsed,
                id: `proj-import-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                name: `${parsed.name} (Imported)`,
                isSample: false,
              };
              const res = await fetch('/api/projects', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Import failed.');
              const saved = data.project as ProjectRecord;
              setProjects((prev) => [saved, ...prev]);
              setActiveProjectId(saved.id);
              setSelectedNodeId(null);
              showToast(`Imported "${saved.name}" (${saved.nodes.length} nodes).`, 'success');
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Failed to import JSON.', 'error');
            }
          }}
          onToggleAssistant={() => setShowAssistant((o) => !o)}
          isAssistantOpen={showAssistant}
        />

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`no-print v2b-animate-in flex shrink-0 items-center justify-between gap-3 border-b px-4 py-1.5 text-xs font-medium ${
              toast.kind === 'error'
                ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200'
                : toast.kind === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-[#dce0e8] bg-slate-100 text-slate-700 dark:border-[#242731] dark:bg-[#171920] dark:text-slate-200'
            }`}
          >
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main className="relative flex min-h-0 flex-1 overflow-hidden">
          <LeftToolbar
            collapsed={leftCollapsed}
            onToggleCollapse={() => setLeftCollapsed((c) => !c)}
            filters={filters}
            onChangeFilters={setFilters}
            totalNodes={activeProject.nodes.length}
            visibleNodes={visibleNodes.length}
            totalEdges={activeProject.edges.length}
            onAddNode={() => setShowAddNode(true)}
            onAutoLayout={handleAutoLayout}
            onFitView={() => setFitTrigger((t) => t + 1)}
          />

          <GraphWorkspace
            projectId={activeProject.id}
            nodes={visibleNodes}
            edges={activeProject.edges}
            clarifications={activeProject.clarifications}
            validationIssues={activeProject.validationIssues}
            projectVersions={activeProject.projectVersions}
            theme={theme}
            selectedNodeId={selectedNodeId}
            activeSimulation={activeProject.activeSimulation}
            fitTrigger={fitTrigger}
            onSelectNode={(id) => {
              setSelectedNodeId(id);
              if (id) {
                setShowAssistant(true);
                setRightPane('node');
                if (inspectorTab === 'impact' && !activeProject.activeSimulation) {
                  setInspectorTab('details');
                }
              }
            }}
            onMoveNodes={handleMoveNodes}
            onConnectNodes={(src, tgt) => handleAddEdge(src, tgt, 'depends_on')}
          />

          {showAssistant && (
            <aside className="no-print z-20 flex h-full w-full max-w-[380px] shrink-0 flex-col border-l border-[#dce0e8] bg-white transition-colors duration-200 dark:border-[#22252d] dark:bg-[#121419]">
              <div className="flex shrink-0 items-center justify-between border-b border-[#dce0e8] px-3 py-1.5 dark:border-[#22252d]">
                <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-[#0e0f12]">
                  <button
                    type="button"
                    onClick={() => setRightPane('chat')}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      rightPane === 'chat'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-[#252933] dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-[#6f7584] dark:hover:text-[#c5cad6]'
                    }`}
                  >
                    Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPane('node')}
                    className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      rightPane === 'node'
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-[#252933] dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-[#6f7584] dark:hover:text-[#c5cad6]'
                    }`}
                  >
                    {selectedNode ? selectedNode.id : 'Node'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAssistant(false)}
                  aria-label="Close right panel"
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#6f7584] dark:hover:bg-[#1c1f26] dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-hidden">
                {rightPane === 'node' && selectedNode ? (
                  <NodeInspector
                    embedded
                    projectId={activeProject.id}
                    node={selectedNode}
                    allNodes={activeProject.nodes}
                    edges={activeProject.edges}
                    activeTab={inspectorTab}
                    onChangeTab={setInspectorTab}
                    activeSimulation={activeProject.activeSimulation}
                    isEnriching={isEnriching}
                    isFetchingTech={Boolean(
                      selectedNode && fetchingTechNodeIds[`${activeProject.id}:${selectedNode.id}`],
                    )}
                    techError={
                      selectedNode ? techErrorByNode[`${activeProject.id}:${selectedNode.id}`] : undefined
                    }
                    isSimulating={isSimulating}
                    onClose={() => setRightPane('chat')}
                    onSelectNode={(id) => {
                      setSelectedNodeId(id);
                      setRightPane('node');
                    }}
                    onSaveNode={handleSaveNode}
                    onDeleteNode={(id) => {
                      handleDeleteNode(id);
                      setRightPane('chat');
                    }}
                    onAddEdge={handleAddEdge}
                    onDeleteEdge={handleDeleteEdge}
                    onEnrichNode={(id) => void handleRunEnrich('single', [id])}
                    onFetchNodeTechnologies={(id, force) => void handleFetchNodeTechnologies(id, force)}
                    onApproveEnrichment={handleApproveEnrichment}
                    onRejectEnrichment={handleRejectEnrichment}
                    onRestoreNodeVersion={handleRestoreNodeVersion}
                    onRunSimulation={handleRunSimulation}
                    onDecideImpact={handleDecideImpact}
                    onCommitSimulation={handleCommitSimulation}
                    onDiscardSimulation={() => updateActiveProject((p) => ({ ...p, activeSimulation: null }))}
                  />
                ) : rightPane === 'node' ? (
                  <div className="flex h-full items-center justify-center p-6 text-center text-xs text-[#6d7382]">
                    Click any node on the graph to inspect, edit, enrich, or simulate changes.
                  </div>
                ) : (
                  <AssistantDrawer
                    embedded
                    messages={activeProject.chatMessages}
                    isLoading={isChatLoading}
                    onClose={() => setShowAssistant(false)}
                    onSendMessage={handleSendChat}
                    onApprovePlan={handleApproveChatPlan}
                    onRejectPlan={handleRejectChatPlan}
                    onFocusNode={(id) => {
                      setSelectedNodeId(id);
                      setRightPane('node');
                    }}
                  />
                )}
              </div>
            </aside>
          )}
        </main>

        {/* Modals */}
        {showNewProject && (
          <NewProjectModal
            onClose={() => setShowNewProject(false)}
            onProjectCreated={handleProjectCreated}
          />
        )}

        {showAddNode && (
          <AddNodeModal
            onClose={() => setShowAddNode(false)}
            onCreateNode={handleCreateNode}
          />
        )}

        {showClarify && (
          <ClarificationDrawer
            questions={activeProject.clarifications}
            isGenerating={isGeneratingClarify}
            onClose={() => setShowClarify(false)}
            onGenerateMore={handleGenerateClarifications}
            onAnswer={handleAnswerClarification}
            onSkip={(qid) =>
              updateActiveProject((p) => ({
                ...p,
                clarifications: p.clarifications.map((c) =>
                  c.id === qid ? { ...c, status: 'skipped' as const } : c,
                ),
              }))
            }
            onReopen={(qid) =>
              updateActiveProject((p) => ({
                ...p,
                clarifications: p.clarifications.map((c) =>
                  c.id === qid ? { ...c, status: 'open' as const } : c,
                ),
              }))
            }
            onFocusNode={(id) => {
              setSelectedNodeId(id);
              setInspectorTab('details');
            }}
          />
        )}

        {showEnrich && (
          <EnrichmentModal
            project={activeProject}
            selectedNodeId={selectedNodeId}
            isEnriching={isEnriching}
            isScanningTech={isScanningTech}
            onClose={() => setShowEnrich(false)}
            onRunEnrich={(scope, ids) => void handleRunEnrich(scope, ids)}
            onScanTechnologies={(ids, force) => void handleScanProjectTechnologies(ids, force)}
            onApproveEnrichment={(id) => handleApproveEnrichment(id)}
            onRejectEnrichment={handleRejectEnrichment}
            onFocusNode={(id) => {
              setSelectedNodeId(id);
              setShowAssistant(true);
              setRightPane('node');
              setInspectorTab('enrich');
            }}
          />
        )}

        {showValidate && (
          <ValidationDrawer
            issues={activeProject.validationIssues}
            isValidating={isValidating}
            onClose={() => setShowValidate(false)}
            onRunValidation={handleRunValidation}
            onApplyFix={handleApplyValidationFix}
            onDismissIssue={(issueId) =>
              updateActiveProject((p) => ({
                ...p,
                validationIssues: p.validationIssues.map((i) =>
                  i.id === issueId ? { ...i, status: 'dismissed' as const } : i,
                ),
              }))
            }
            onFocusNode={(id) => {
              setSelectedNodeId(id);
              setInspectorTab('details');
            }}
          />
        )}

        {showHistory && (
          <VersionHistoryModal
            project={activeProject}
            onClose={() => setShowHistory(false)}
            onCreateSnapshot={handleCreateSnapshot}
            onRestoreVersion={handleRestoreProjectVersion}
            onSetBaseline={handleSetBaseline}
          />
        )}

        {showBlueprint && (
          <BlueprintModal
            project={activeProject}
            onClose={() => setShowBlueprint(false)}
          />
        )}

      </div>
    </ReactFlowProvider>
  );
}
