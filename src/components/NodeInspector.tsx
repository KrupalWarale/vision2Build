import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  ExternalLink,
  GitBranch,
  Globe,
  History,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { TechIcon } from './TechIcon';
import {
  EDGE_RELATION_LABELS,
  ENRICHMENT_LABELS,
  NODE_TYPE_META,
  QUALITY_LABELS,
  STATUS_LABELS,
  type EdgeRelationType,
  type ImpactSimulation,
  type NodePriority,
  type NodeStatus,
  type SpecEdge,
  type SpecNode,
} from '../types';

import {
  buildSearchUrl,
  generateLocalNodeQueries,
  SEARCH_ENGINES,
  type SearchEngineId,
  type SuggestedQuery,
} from '../utils/specHelpers';

export type InspectorTab = 'details' | 'queries' | 'enrich' | 'impact' | 'versions';

interface NodeInspectorProps {
  embedded?: boolean;
  projectId?: string;
  node: SpecNode;
  allNodes: SpecNode[];
  edges: SpecEdge[];
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  activeSimulation: ImpactSimulation | null;
  isEnriching: boolean;
  isFetchingTech?: boolean;
  techError?: string;
  isSimulating: boolean;
  onClose: () => void;
  onSelectNode: (id: string) => void;
  onSaveNode: (
    nodeId: string,
    updates: {
      title: string;
      description: string;
      detailedContent: string;
      priority: NodePriority;
      status: NodeStatus;
    },
    changeDescription: string,
    runImpactAfter?: boolean,
  ) => void;
  onDeleteNode: (nodeId: string) => void;
  onAddEdge: (source: string, target: string, label: EdgeRelationType) => void;
  onDeleteEdge: (edgeId: string) => void;
  onEnrichNode: (nodeId: string) => void;
  onFetchNodeTechnologies?: (nodeId: string, force?: boolean) => void;
  onApproveEnrichment: (nodeId: string, editedSummary?: string) => void;
  onRejectEnrichment: (nodeId: string) => void;
  onRestoreNodeVersion: (nodeId: string, version: number) => void;
  onRunSimulation: (params: {
    triggerNodeId: string;
    mode: 'what_if' | 'direct_edit';
    proposedChangeSummary: string;
    proposedNodeContent: { title: string; description: string; detailedContent: string };
  }) => void;
  onDecideImpact: (nodeId: string, decision: 'approved' | 'rejected') => void;
  onCommitSimulation: () => void;
  onDiscardSimulation: () => void;
}

const aiQueryClientCache = new Map<string, SuggestedQuery[]>();

export function NodeInspector({
  embedded = false,
  projectId,
  node,
  allNodes,
  edges,
  activeTab,
  onChangeTab,
  activeSimulation,
  isEnriching,
  isFetchingTech = false,
  techError,
  isSimulating,
  onClose,
  onSelectNode,
  onSaveNode,
  onDeleteNode,
  onAddEdge,
  onDeleteEdge,
  onEnrichNode,
  onFetchNodeTechnologies,
  onApproveEnrichment,
  onRejectEnrichment,
  onRestoreNodeVersion,
  onRunSimulation,
  onDecideImpact,
  onCommitSimulation,
  onDiscardSimulation,
}: NodeInspectorProps) {
  const meta = NODE_TYPE_META[node.type];

  // Editable form state synced when node changes
  const [title, setTitle] = useState(node.title);
  const [description, setDescription] = useState(node.description);
  const [detailedContent, setDetailedContent] = useState(node.detailedContent);
  const [priority, setPriority] = useState<NodePriority>(node.priority);
  const [status, setStatus] = useState<NodeStatus>(node.status);
  const [changeNote, setChangeNote] = useState('');

  // New edge form
  const [newEdgeTarget, setNewEdgeTarget] = useState('');
  const [newEdgeLabel, setNewEdgeLabel] = useState<EdgeRelationType>('depends_on');

  // Impact simulation form
  const [simMode, setSimMode] = useState<'what_if' | 'direct_edit'>('what_if');
  const [simSummary, setSimSummary] = useState('');
  const [simTitle, setSimTitle] = useState(node.title);
  const [simDescription, setSimDescription] = useState(node.description);
  const [simDetail, setSimDetail] = useState(node.detailedContent);

  // Enrichment manual edit
  const [editingEnrichSummary, setEditingEnrichSummary] = useState<string | null>(null);

  // Device-level Web Search Queries state
  const queryCacheKey = `${projectId ?? 'local'}:${node.id}:${node.version}`;
  const [searchEngine, setSearchEngine] = useState<SearchEngineId>('google');
  const [customQuery, setCustomQuery] = useState('');
  const [aiQueries, setAiQueries] = useState<SuggestedQuery[] | null>(
    () => aiQueryClientCache.get(queryCacheKey) ?? null,
  );
  const [isGeneratingQueries, setIsGeneratingQueries] = useState(false);
  const [queriesError, setQueriesError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(node.title);
    setDescription(node.description);
    setDetailedContent(node.detailedContent);
    setPriority(node.priority);
    setStatus(node.status);
    setChangeNote('');
    setSimTitle(node.title);
    setSimDescription(node.description);
    setSimDetail(node.detailedContent);
    setEditingEnrichSummary(null);
  }, [node.id, node.version, node.title, node.description, node.detailedContent, node.priority, node.status]);

  useEffect(() => {
    setAiQueries(aiQueryClientCache.get(queryCacheKey) ?? null);
    setQueriesError(null);
    setCustomQuery('');
  }, [queryCacheKey]);

  const localQueries = generateLocalNodeQueries(node);
  const displayedQueries = aiQueries && aiQueries.length > 0 ? aiQueries : localQueries;

  const handleGenerateAiQueries = async () => {
    if (!projectId || isGeneratingQueries) return;
    const cached = aiQueryClientCache.get(queryCacheKey);
    if (cached && cached.length > 0) {
      setAiQueries(cached);
      return;
    }
    setIsGeneratingQueries(true);
    setQueriesError(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/nodes/${encodeURIComponent(node.id)}/queries`,
        { method: 'POST' },
      );
      const raw = await res.text();
      let data: { queries?: SuggestedQuery[]; error?: string } = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error('Server returned an unexpected response.');
      }
      if (!res.ok) throw new Error(data.error || 'Could not generate queries.');
      if (Array.isArray(data.queries) && data.queries.length > 0) {
        aiQueryClientCache.set(queryCacheKey, data.queries);
        setAiQueries(data.queries);
      }
    } catch (err) {
      setQueriesError(err instanceof Error ? err.message : 'Failed to generate AI queries.');
    } finally {
      setIsGeneratingQueries(false);
    }
  };

  const isDirty =
    title !== node.title ||
    description !== node.description ||
    detailedContent !== node.detailedContent ||
    priority !== node.priority ||
    status !== node.status;

  const incomingEdges = edges.filter((e) => e.target === node.id);
  const outgoingEdges = edges.filter((e) => e.source === node.id);
  const otherNodes = allNodes.filter((n) => n.id !== node.id);

  const tabs: Array<{ id: InspectorTab; label: string }> = [
    { id: 'details', label: 'Details' },
    { id: 'queries', label: 'Queries' },
    { id: 'enrich', label: 'Enrich' },
    { id: 'impact', label: 'Impact' },
    { id: 'versions', label: `Versions (${node.versions.length})` },
  ];

  const isSimForThisOrActive = Boolean(activeSimulation);

  return (
    <aside
      className={
        embedded
          ? 'flex h-full w-full flex-col bg-[#121419]'
          : 'no-print z-20 flex h-full w-full max-w-[400px] shrink-0 flex-col border-l border-[#22252d] bg-[#121419]'
      }
      aria-label="Node Inspector"
    >
      {/* Header */}
      <div className="shrink-0 border-b border-[#22252d] px-4 pt-3 pb-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-[#7c8291]">
              <span className="font-mono font-medium" style={{ color: meta.color }}>
                {node.id}
              </span>
              <span aria-hidden="true">·</span>
              <span>{meta.shortLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">v{node.version}</span>
            </div>
            <h2 className="mt-1 font-display text-[14px] font-medium leading-snug text-[#eceef2] line-clamp-2">
              {node.title}
            </h2>
          </div>
          {!embedded && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="rounded p-1 text-[#7b8190] hover:bg-[#1c1f26] hover:text-white shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Tab Bar */}
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`border-b-[1.5px] px-1.5 pb-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#e8eaef] text-white'
                    : 'border-transparent text-[#7c8291] hover:text-[#d5d9e2]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {activeTab === 'details' && (
          <>
            {/* Quality & status metadata line */}
            <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-slate-400">
              <span>
                Quality:{' '}
                <strong className="font-mono tabular-nums text-slate-100">
                  {node.qualityScore}/100
                </strong>{' '}
                ({QUALITY_LABELS[node.qualityStatus]})
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span>{ENRICHMENT_LABELS[node.enrichmentStatus]}</span>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="insp-title" className="block text-[11px] font-medium text-slate-400">
                  Title
                </label>
                <input
                  id="insp-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-white focus:border-[#4F7CFF] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="insp-priority" className="block text-[11px] font-medium text-slate-400">
                    Priority
                  </label>
                  <select
                    id="insp-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as NodePriority)}
                    className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2 text-xs text-slate-200 focus:border-[#4F7CFF] focus:outline-none"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="insp-status" className="block text-[11px] font-medium text-slate-400">
                    Status
                  </label>
                  <select
                    id="insp-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as NodeStatus)}
                    className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-2 text-xs text-slate-200 focus:border-[#4F7CFF] focus:outline-none"
                  >
                    {(Object.keys(STATUS_LABELS) as NodeStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="insp-desc" className="block text-[11px] font-medium text-slate-400">
                  Description
                </label>
                <textarea
                  id="insp-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs leading-relaxed text-slate-100 focus:border-[#4F7CFF] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="insp-detail" className="block text-[11px] font-medium text-slate-400">
                  Detailed Specification
                </label>
                <textarea
                  id="insp-detail"
                  rows={5}
                  value={detailedContent}
                  onChange={(e) => setDetailedContent(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs leading-relaxed text-slate-100 focus:border-[#4F7CFF] focus:outline-none"
                />
              </div>

              {isDirty && (
                <div>
                  <label htmlFor="insp-note" className="block text-[11px] font-medium text-slate-400">
                    Change Description (for version history)
                  </label>
                  <input
                    id="insp-note"
                    type="text"
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="Briefly explain why this node changed..."
                    className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-[#4F7CFF] focus:outline-none"
                  />
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={!isDirty}
                  onClick={() =>
                    onSaveNode(
                      node.id,
                      { title, description, detailedContent, priority, status },
                      changeNote.trim() || 'Manual edit in inspector',
                      false,
                    )
                  }
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#e8eaef] px-3 py-1.5 text-xs font-medium text-[#111318] transition-colors hover:bg-white disabled:opacity-30"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save v{node.version + 1}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTab('impact')}
                  className="flex items-center justify-center gap-1 rounded-md border border-[#2a2e38] px-3 py-1.5 text-xs font-medium text-[#c9cdd8] transition-colors hover:bg-[#1c1f26] hover:text-white"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  <span>Test Change</span>
                </button>
              </div>
            </div>

            {/* Source Traceability */}
            <div className="border-t border-slate-800/80 pt-3.5">
              <div className="text-[11px] font-semibold text-slate-300">Source Traceability</div>
              <div className="mt-1.5 space-y-1 text-[11.5px] text-slate-400">
                <div>
                  <span className="text-slate-500">Document:</span>{' '}
                  <span className="font-mono text-slate-200">{node.source.documentName}</span>
                  {node.source.section && ` · ${node.source.section}`}
                  {node.source.page && ` · p.${node.source.page}`}
                </div>
                <div>
                  <span className="text-slate-500">Origin:</span>{' '}
                  <span className={node.source.isInferred ? 'text-amber-300' : 'text-emerald-300'}>
                    {node.source.isInferred ? 'AI-inferred technical item' : 'Client-confirmed statement'}
                  </span>
                </div>
                <blockquote className="mt-1.5 rounded-lg border border-slate-800/80 bg-slate-900/50 px-3 py-2 text-[11.5px] italic leading-relaxed text-slate-300">
                  “{node.source.originalStatement}”
                </blockquote>
              </div>
              {node.evidenceNotes && node.evidenceNotes.length > 0 && (
                <div className="mt-2.5 space-y-1">
                  <div className="text-[11px] font-medium text-slate-400">Clarification Evidence</div>
                  {node.evidenceNotes.map((ev, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-2.5 py-1.5 text-[11px] text-emerald-200"
                    >
                      {ev}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Relationships */}
            <div className="border-t border-slate-800/80 pt-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300">
                  Dependencies ({incomingEdges.length + outgoingEdges.length})
                </span>
              </div>

              {incomingEdges.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10.5px] text-slate-500">Incoming</div>
                  {incomingEdges.map((edge) => {
                    const src = allNodes.find((n) => n.id === edge.source);
                    return (
                      <div
                        key={edge.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/70 bg-slate-900/40 px-2.5 py-1.5 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectNode(edge.source)}
                          className="min-w-0 flex-1 text-left hover:text-white"
                        >
                          <span className="font-mono text-cyan-300">{edge.source}</span>
                          <span className="mx-1.5 text-slate-500">{EDGE_RELATION_LABELS[edge.label]} →</span>
                          <span className="text-slate-300 truncate">{src?.title}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEdge(edge.id)}
                          aria-label={`Remove link from ${edge.source}`}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {outgoingEdges.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10.5px] text-slate-500">Outgoing</div>
                  {outgoingEdges.map((edge) => {
                    const tgt = allNodes.find((n) => n.id === edge.target);
                    return (
                      <div
                        key={edge.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/70 bg-slate-900/40 px-2.5 py-1.5 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectNode(edge.target)}
                          className="min-w-0 flex-1 text-left hover:text-white"
                        >
                          <span className="text-slate-500">→ {EDGE_RELATION_LABELS[edge.label]} </span>
                          <span className="font-mono text-blue-300">{edge.target}</span>
                          <span className="ml-1.5 text-slate-300 truncate">{tgt?.title}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEdge(edge.id)}
                          aria-label={`Remove link to ${edge.target}`}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add new link */}
              <div className="flex items-center gap-1.5 pt-1">
                <select
                  aria-label="Target node for new link"
                  value={newEdgeTarget}
                  onChange={(e) => setNewEdgeTarget(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-800 bg-slate-900/70 px-2 py-1.5 text-[11px] text-slate-200 focus:border-[#4F7CFF] focus:outline-none"
                >
                  <option value="">Connect to node...</option>
                  {otherNodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.id} — {n.title.slice(0, 28)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Relationship label"
                  value={newEdgeLabel}
                  onChange={(e) => setNewEdgeLabel(e.target.value as EdgeRelationType)}
                  className="w-24 rounded-lg border border-slate-800 bg-slate-900/70 px-1.5 py-1.5 text-[11px] text-slate-200 focus:border-[#4F7CFF] focus:outline-none"
                >
                  {(Object.keys(EDGE_RELATION_LABELS) as EdgeRelationType[]).map((rel) => (
                    <option key={rel} value={rel}>
                      {EDGE_RELATION_LABELS[rel]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!newEdgeTarget}
                  onClick={() => {
                    if (newEdgeTarget) {
                      onAddEdge(node.id, newEdgeTarget, newEdgeLabel);
                      setNewEdgeTarget('');
                    }
                  }}
                  aria-label="Create relationship"
                  className="rounded-lg bg-slate-800 p-1.5 text-slate-200 hover:bg-[#4F7CFF] hover:text-white disabled:opacity-35"
                >
                  <Link2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Delete Node */}
            <div className="border-t border-slate-800/80 pt-3">
              <button
                type="button"
                onClick={() => onDeleteNode(node.id)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/25 bg-rose-500/[0.06] px-3 py-2 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/15"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete {node.id}</span>
              </button>
            </div>
          </>
        )}

        {activeTab === 'queries' && (
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-200">Web Search Queries</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                  Opens directly in your device browser — no external search API is used to execute queries.
                </p>
              </div>
              {projectId && (
                <button
                  type="button"
                  disabled={isGeneratingQueries}
                  onClick={() => void handleGenerateAiQueries()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#4F7CFF] px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-[#648CFF] disabled:opacity-50"
                >
                  {isGeneratingQueries ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  <span>{isGeneratingQueries ? 'Generating...' : 'AI Suggest'}</span>
                </button>
              )}
            </div>

            {queriesError && (
              <div className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
                {queriesError}
              </div>
            )}

            {/* Search engine selector */}
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Search engine">
              {SEARCH_ENGINES.map((eng) => {
                const active = searchEngine === eng.id;
                return (
                  <button
                    key={eng.id}
                    type="button"
                    onClick={() => setSearchEngine(eng.id)}
                    className={`rounded px-2 py-1 text-[10.5px] font-medium transition-colors ${
                      active
                        ? 'bg-[#e8eaef] text-[#111318]'
                        : 'border border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                    }`}
                  >
                    {eng.label}
                  </button>
                );
              })}
            </div>

            {/* Custom query box with direct browser link */}
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={customQuery}
                  onChange={(e) => setCustomQuery(e.target.value)}
                  placeholder="Type any query to search..."
                  aria-label="Custom browser search query"
                  className="w-full rounded-lg border border-slate-800 bg-slate-900/70 py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 focus:border-[#4F7CFF] focus:outline-none"
                />
              </div>
              {customQuery.trim() ? (
                <a
                  href={buildSearchUrl(searchEngine, customQuery)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#e8eaef] px-2.5 py-1.5 text-xs font-medium text-[#111318] transition-colors hover:bg-white"
                >
                  <span>Search</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-500 select-none">
                  <span>Search</span>
                  <ExternalLink className="h-3 w-3" />
                </span>
              )}
            </div>

            {/* Suggested Queries List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10.5px] text-slate-400">
                <span className="font-medium text-slate-300">
                  {aiQueries ? 'AI-Generated Queries' : 'Smart Suggested Queries'} ({displayedQueries.length})
                </span>
                {aiQueries && (
                  <button
                    type="button"
                    onClick={() => setAiQueries(null)}
                    className="text-slate-500 hover:text-slate-200"
                  >
                    Reset to local
                  </button>
                )}
              </div>

              {displayedQueries.map((item, idx) => {
                const catStyle: Record<SuggestedQuery['category'], string> = {
                  learn: 'text-sky-300 bg-sky-500/10 border-sky-500/25',
                  tools: 'text-violet-300 bg-violet-500/10 border-violet-500/25',
                  architecture: 'text-indigo-300 bg-indigo-500/10 border-indigo-500/25',
                  security: 'text-rose-300 bg-rose-500/10 border-rose-500/25',
                  testing: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25',
                };
                return (
                  <a
                    key={`${item.query}-${idx}`}
                    href={buildSearchUrl(searchEngine, item.query)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group block rounded-lg border border-slate-800/80 bg-slate-900/50 p-2.5 transition-colors hover:border-[#4F7CFF]/55 hover:bg-slate-800/70"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-slate-100 group-hover:text-sky-300">
                        {item.query}
                      </span>
                      <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-sky-300" />
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide ${catStyle[item.category]}`}
                      >
                        {item.category}
                      </span>
                      <span className="text-[11px] text-slate-400 line-clamp-1">{item.reason}</span>
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'enrich' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-slate-300">
                Status:{' '}
                <strong className="text-sky-300">
                  {ENRICHMENT_LABELS[node.enrichmentStatus]}
                </strong>
              </div>
              <button
                type="button"
                disabled={isEnriching}
                onClick={() => onEnrichNode(node.id)}
                className="flex items-center gap-1.5 rounded-lg bg-[#4F7CFF] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#648CFF] disabled:opacity-50"
              >
                {isEnriching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Globe className="h-3.5 w-3.5" />
                )}
                <span>{isEnriching ? 'Searching...' : 'Enrich Node'}</span>
              </button>
            </div>

            {/* Technologies, Logos & Official Links (user-triggered via Serper Scan or Enrich) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-slate-300">
                  Technologies & Official Links
                  {node.technologies ? ` (${node.technologies.length})` : ''}
                </span>
                {onFetchNodeTechnologies && (
                  <button
                    type="button"
                    disabled={isFetchingTech}
                    onClick={() => onFetchNodeTechnologies(node.id, Boolean(node.technologies))}
                    title="Scan technologies and official links via Serper"
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${isFetchingTech ? 'animate-spin' : ''}`} />
                    <span>{isFetchingTech ? 'Scanning...' : 'Serper Scan'}</span>
                  </button>
                )}
              </div>

              {isFetchingTech && (!node.technologies || node.technologies.length === 0) ? (
                <div className="flex items-center gap-2 rounded-lg border border-sky-500/25 bg-sky-500/[0.06] px-3 py-2.5 text-[11px] text-sky-200">
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  <span>Identifying technologies & fetching links via Serper...</span>
                </div>
              ) : techError && (!node.technologies || node.technologies.length === 0) ? (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2 text-[11px] text-amber-200">
                  {techError}
                </div>
              ) : !node.technologies || node.technologies.length === 0 ? (
                <p className="rounded-lg border border-slate-800/70 bg-slate-900/35 px-3 py-2 text-[11px] text-slate-400">
                  {node.technologies === undefined
                    ? 'Not scanned yet. Click Serper Scan above to discover technology names, logos, and official links.'
                    : 'No external technologies or official links found for this node.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-1.5">
                  {node.technologies.map((tech) =>
                    tech.url ? (
                      <a
                        key={tech.id}
                        href={tech.url}
                        target="_blank"
                        rel="noreferrer"
                        className="group flex items-center justify-between gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/55 px-2.5 py-2 transition-colors hover:border-[#4F7CFF]/50 hover:bg-slate-800/70"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TechIcon tech={tech} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-medium text-slate-100 group-hover:text-white truncate">
                                {tech.name}
                              </span>
                              {tech.category && (
                                <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[9.5px] text-slate-400 shrink-0">
                                  {tech.category}
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] text-sky-400/90 group-hover:text-sky-300 truncate">
                              {tech.domain || tech.url}
                            </div>
                          </div>
                        </div>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-sky-300" />
                      </a>
                    ) : (
                      <div
                        key={tech.id}
                        className="flex items-center gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/55 px-2.5 py-2"
                      >
                        <TechIcon tech={tech} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-slate-100 truncate">
                              {tech.name}
                            </span>
                            {tech.category && (
                              <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[9.5px] text-slate-400 shrink-0">
                                {tech.category}
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-slate-500">No official link available</div>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              )}
            </div>

            {node.pendingEnrichment && node.pendingEnrichment.status === 'pending' && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.06] p-3.5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-amber-300">Proposed Enrichment</span>
                  <span className="font-mono text-[10px] text-slate-400 truncate max-w-[160px]">
                    {node.pendingEnrichment.query}
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={editingEnrichSummary ?? node.pendingEnrichment.summary}
                  onChange={(e) => setEditingEnrichSummary(e.target.value)}
                  aria-label="Edit enrichment summary before approving"
                  className="w-full rounded-lg border border-slate-700/80 bg-slate-950/60 px-2.5 py-2 text-xs text-slate-100 focus:border-[#4F7CFF] focus:outline-none"
                />

                {node.pendingEnrichment.technicalDetails.length > 0 && (
                  <div>
                    <div className="text-[11px] font-medium text-slate-300">Technical Details</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-300">
                      {node.pendingEnrichment.technicalDetails.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {node.pendingEnrichment.securityConsiderations.length > 0 && (
                  <div>
                    <div className="text-[11px] font-medium text-amber-200">Security Considerations</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-300">
                      {node.pendingEnrichment.securityConsiderations.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {node.pendingEnrichment.testingRecommendations.length > 0 && (
                  <div>
                    <div className="text-[11px] font-medium text-emerald-300">Testing Recommendations</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] text-slate-300">
                      {node.pendingEnrichment.testingRecommendations.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onApproveEnrichment(
                        node.id,
                        editingEnrichSummary ?? node.pendingEnrichment?.summary,
                      )
                    }
                    className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Approve as v{node.version + 1}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRejectEnrichment(node.id)}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                  >
                    Reject
                  </button>
                </div>
              </div>
            )}

            {/* Attached external references */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-300">
                External References ({node.externalReferences.length})
              </div>
              {node.externalReferences.length === 0 ? (
                <p className="rounded-lg border border-slate-800/80 bg-slate-900/40 p-3 text-xs text-slate-400">
                  No external documentation attached yet. Click <strong>Enrich Node</strong> to search official docs, standards, and API references via Serper.
                </p>
              ) : (
                node.externalReferences.map((ref) => (
                  <a
                    key={ref.id}
                    href={ref.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-lg border border-slate-800/80 bg-slate-900/50 p-3 transition-colors hover:border-sky-500/40 hover:bg-slate-800/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-sky-300">{ref.title}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-500">
                      {ref.source} · {ref.category.replace('_', ' ')}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300 line-clamp-3">
                      {ref.snippet}
                    </p>
                  </a>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'impact' && (
          <div className="space-y-4">
            {/* Simulation input form */}
            {!isSimForThisOrActive && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900/80 p-1">
                  <button
                    type="button"
                    onClick={() => setSimMode('what_if')}
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                      simMode === 'what_if'
                        ? 'bg-[#4F7CFF] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    What-If Simulation
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimMode('direct_edit')}
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                      simMode === 'direct_edit'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Direct Edit
                  </button>
                </div>

                <div>
                  <label htmlFor="sim-summary" className="block text-[11px] font-medium text-slate-400">
                    Proposed Change Summary
                  </label>
                  <input
                    id="sim-summary"
                    type="text"
                    value={simSummary}
                    onChange={(e) => setSimSummary(e.target.value)}
                    placeholder="e.g., Allow guest checkout without registration"
                    className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#4F7CFF] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="sim-title" className="block text-[11px] font-medium text-slate-400">
                    Proposed Title
                  </label>
                  <input
                    id="sim-title"
                    type="text"
                    value={simTitle}
                    onChange={(e) => setSimTitle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-white focus:border-[#4F7CFF] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="sim-desc" className="block text-[11px] font-medium text-slate-400">
                    Proposed Description
                  </label>
                  <textarea
                    id="sim-desc"
                    rows={2}
                    value={simDescription}
                    onChange={(e) => setSimDescription(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-100 focus:border-[#4F7CFF] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="sim-detail" className="block text-[11px] font-medium text-slate-400">
                    Proposed Detailed Content
                  </label>
                  <textarea
                    id="sim-detail"
                    rows={4}
                    value={simDetail}
                    onChange={(e) => setSimDetail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-100 focus:border-[#4F7CFF] focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  disabled={isSimulating || !simSummary.trim()}
                  onClick={() =>
                    onRunSimulation({
                      triggerNodeId: node.id,
                      mode: simMode,
                      proposedChangeSummary: simSummary.trim(),
                      proposedNodeContent: {
                        title: simTitle,
                        description: simDescription,
                        detailedContent: simDetail,
                      },
                    })
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#4F7CFF] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#648CFF] disabled:opacity-45"
                >
                  {isSimulating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <GitBranch className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isSimulating ? 'Analyzing Dependency Impact...' : 'Run Impact Analysis'}
                  </span>
                </button>
              </div>
            )}

            {/* Active Simulation Report */}
            {activeSimulation && (
              <div className="space-y-3">
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.06] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-amber-300">
                      Risk: {activeSimulation.overallRisk.toUpperCase()}
                    </span>
                    <span className="font-mono text-[10.5px] text-slate-400">
                      Trigger: {activeSimulation.triggerNodeId}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-200">
                    {activeSimulation.riskExplanation}
                  </p>
                  {activeSimulation.recommendedActions.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-slate-300">
                      {activeSimulation.recommendedActions.map((act, i) => (
                        <li key={i}>{act}</li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onCommitSimulation}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-500"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Commit Approved Changes</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDiscardSimulation}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                  >
                    Discard
                  </button>
                </div>

                {/* Impacted Nodes List with Before/After Diff */}
                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold text-slate-300">
                    Impacted Nodes ({activeSimulation.impacts.length})
                  </div>
                  {activeSimulation.impacts.map((imp) => (
                    <div
                      key={imp.nodeId}
                      className={`rounded-xl border p-3 space-y-2 ${
                        imp.decision === 'approved'
                          ? 'border-emerald-500/40 bg-emerald-500/[0.05]'
                          : imp.decision === 'rejected'
                            ? 'border-slate-800 bg-slate-900/30 opacity-60'
                            : 'border-rose-500/30 bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => onSelectNode(imp.nodeId)}
                              className="font-mono font-semibold text-rose-300 hover:underline"
                            >
                              {imp.nodeId}
                            </button>
                            <span className="text-slate-600" aria-hidden="true">·</span>
                            <span className="text-slate-400">{imp.severity}</span>
                            <span className="text-slate-600" aria-hidden="true">·</span>
                            <span className={imp.relationshipKind === 'ai_inferred' ? 'text-amber-300' : 'text-sky-300'}>
                              {imp.relationshipKind === 'ai_inferred' ? 'AI-inferred' : 'Confirmed dep'}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs font-medium text-white">{imp.nodeTitle}</div>
                        </div>
                      </div>

                      {/* Dependency path */}
                      <div className="flex flex-wrap items-center gap-1 font-mono text-[10px] text-slate-400">
                        {imp.dependencyPath.map((step, i) => (
                          <span key={i} className="flex items-center gap-1">
                            <span>{step}</span>
                            {i < imp.dependencyPath.length - 1 && (
                              <ArrowRight className="h-2.5 w-2.5 text-slate-600" />
                            )}
                          </span>
                        ))}
                      </div>

                      <p className="text-[11px] leading-relaxed text-slate-300">{imp.reason}</p>

                      {/* Before / After diff */}
                      <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/60 p-2 text-[10.5px]">
                        <div>
                          <span className="font-medium text-rose-300">Before: </span>
                          <span className="text-slate-400">{imp.before.description}</span>
                        </div>
                        <div>
                          <span className="font-medium text-emerald-300">After: </span>
                          <span className="text-slate-200">{imp.after.description}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onDecideImpact(imp.nodeId, 'approved')}
                          className={`flex-1 rounded-md py-1 text-[11px] font-medium transition-colors ${
                            imp.decision === 'approved'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-800 text-slate-300 hover:bg-emerald-600/30 hover:text-emerald-200'
                          }`}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onDecideImpact(imp.nodeId, 'rejected')}
                          className={`flex-1 rounded-md py-1 text-[11px] font-medium transition-colors ${
                            imp.decision === 'rejected'
                              ? 'bg-rose-600/70 text-white'
                              : 'bg-slate-800 text-slate-300 hover:bg-rose-600/30 hover:text-rose-200'
                          }`}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'versions' && (
          <div className="space-y-3">
            {node.versions
              .slice()
              .reverse()
              .map((v) => (
                <div
                  key={v.version}
                  className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      <History className="h-3.5 w-3.5 text-slate-400" />
                      <span className="font-mono font-semibold text-white">v{v.version}</span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-slate-400">{v.changeSource.replace('_', ' ')}</span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500">
                      {v.timestamp.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <div className="text-[11.5px] font-medium text-slate-200">{v.changeDescription}</div>
                  {v.triggerNodeId && (
                    <div className="text-[10.5px] text-amber-300">
                      Triggered by {v.triggerNodeId}
                    </div>
                  )}
                  <div className="rounded-lg bg-slate-950/60 p-2 text-[11px] text-slate-300">
                    <div className="font-medium text-slate-100">{v.title}</div>
                    <div className="mt-0.5 text-slate-400">{v.description}</div>
                  </div>
                  {v.version !== node.version && (
                    <button
                      type="button"
                      onClick={() => onRestoreNodeVersion(node.id, v.version)}
                      className="flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Restore as v{node.version + 1}</span>
                    </button>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>
    </aside>
  );
}
