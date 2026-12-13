import { useMemo } from 'react';
import { Check, ExternalLink, Globe, Loader2, RefreshCw, X } from 'lucide-react';
import { ENRICHMENT_LABELS, type NodeTechnology, type ProjectRecord } from '../types';
import { TechIcon } from './TechIcon';

interface EnrichmentModalProps {
  project: ProjectRecord;
  selectedNodeId: string | null;
  isEnriching: boolean;
  isScanningTech?: boolean;
  onClose: () => void;
  onRunEnrich: (scope: 'single' | 'all' | 'outdated', nodeIds?: string[]) => void;
  onScanTechnologies?: (nodeIds?: string[], force?: boolean) => void;
  onApproveEnrichment: (nodeId: string) => void;
  onRejectEnrichment: (nodeId: string) => void;
  onFocusNode: (nodeId: string) => void;
}

export function EnrichmentModal({
  project,
  selectedNodeId,
  isEnriching,
  isScanningTech = false,
  onClose,
  onRunEnrich,
  onScanTechnologies,
  onApproveEnrichment,
  onRejectEnrichment,
  onFocusNode,
}: EnrichmentModalProps) {
  const { searchesUsed, budgetLimit, cacheHits } = project.serperUsage;
  const remaining = Math.max(0, budgetLimit - searchesUsed);
  const pendingNodes = project.nodes.filter(
    (n) => n.pendingEnrichment && n.pendingEnrichment.status === 'pending',
  );
  const enrichedNodes = project.nodes.filter((n) => n.externalReferences.length > 0);
  const outdatedCount = project.nodes.filter(
    (n) => n.enrichmentStatus === 'outdated' || n.enrichmentStatus === 'needs_verification',
  ).length;

  const unscannedCount = project.nodes.filter(
    (n) => n.technologies === undefined || n.technologiesVersion !== n.version,
  ).length;

  const projectTechs = useMemo(() => {
    const map = new Map<string, { tech: NodeTechnology; nodeIds: string[] }>();
    for (const node of project.nodes) {
      for (const tech of node.technologies ?? []) {
        const key = (tech.domain || tech.id || tech.name).toLowerCase();
        const existing = map.get(key);
        if (existing) {
          if (!existing.nodeIds.includes(node.id)) existing.nodeIds.push(node.id);
        } else {
          map.set(key, { tech, nodeIds: [node.id] });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.nodeIds.length - a.nodeIds.length);
  }, [project.nodes]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Serper Knowledge Enrichment"
        className="glass-panel flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Knowledge Enrichment (Serper API)
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Ground technical nodes in official documentation, standards, and API references without overwriting client requirements.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close enrichment dialog"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Budget strip + action buttons */}
        <div className="border-b border-slate-800/70 px-5 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              <span className="text-slate-300">
                Searches used: <strong className="font-mono text-white">{searchesUsed}</strong> / {budgetLimit}
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-emerald-300">
                Remaining: <strong className="font-mono">{remaining}</strong>
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span className="text-sky-300">
                Cache hits: <strong className="font-mono">{cacheHits}</strong>
              </span>
            </div>
            <span className="text-[11px] text-slate-400">
              {enrichedNodes.length} nodes have external refs
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isEnriching}
              onClick={() => onRunEnrich('all')}
              className="flex items-center gap-1.5 rounded-lg bg-[#4F7CFF] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#648CFF] disabled:opacity-50"
            >
              {isEnriching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
              <span>Enrich Technical Graph (Top 4)</span>
            </button>

            {selectedNodeId && (
              <button
                type="button"
                disabled={isEnriching}
                onClick={() => onRunEnrich('single', [selectedNodeId])}
                className="rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                Enrich Selected ({selectedNodeId})
              </button>
            )}

            <button
              type="button"
              disabled={isEnriching || outdatedCount === 0}
              onClick={() => onRunEnrich('outdated')}
              className="rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
            >
              Re-enrich Outdated ({outdatedCount})
            </button>

            {onScanTechnologies && (
              <button
                type="button"
                disabled={isScanningTech}
                onClick={() => onScanTechnologies(undefined, unscannedCount === 0)}
                className="flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/20 disabled:opacity-40"
              >
                {isScanningTech ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>
                  {isScanningTech
                    ? 'Scanning via Serper...'
                    : unscannedCount > 0
                      ? `Scan Tech Links (${unscannedCount})`
                      : 'Re-scan Tech Links'}
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {isEnriching && (
            <div className="flex items-center gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5 text-xs text-sky-200">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              <span>Searching official documentation via Serper API and synthesizing updates with Gemini...</span>
            </div>
          )}

          {/* Serper-discovered Technologies, Logos & Official Links */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Technologies & Official Links ({projectTechs.length})
              </h3>
              <span className="text-[10.5px] text-slate-500">Resolved via Serper API</span>
            </div>
            {projectTechs.length === 0 ? (
              <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-3.5 text-xs text-slate-400">
                No technologies scanned yet. Open any node's <strong>Enrich</strong> tab or click{' '}
                <strong>Scan Tech Links</strong> above to discover technology names, logos, and official links via Serper.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {projectTechs.map(({ tech, nodeIds }) =>
                  tech.url ? (
                    <a
                      key={tech.id}
                      href={tech.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group flex items-center justify-between gap-2.5 rounded-xl border border-slate-800/80 bg-slate-900/55 px-3 py-2 transition-colors hover:border-[#4F7CFF]/50 hover:bg-slate-800/70"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TechIcon tech={tech} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-white truncate">{tech.name}</span>
                            {tech.category && (
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9.5px] text-slate-400 shrink-0">
                                {tech.category}
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-sky-400/90 group-hover:text-sky-300 truncate">
                            {tech.domain || tech.url} · {nodeIds.length} node{nodeIds.length > 1 ? 's' : ''}
                          </div>
                        </div>
                      </div>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500 group-hover:text-sky-300" />
                    </a>
                  ) : (
                    <div
                      key={tech.id}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-800/80 bg-slate-900/55 px-3 py-2"
                    >
                      <TechIcon tech={tech} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium text-white truncate">{tech.name}</span>
                          {tech.category && (
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9.5px] text-slate-400 shrink-0">
                              {tech.category}
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          {nodeIds.length} node{nodeIds.length > 1 ? 's' : ''}
                        </div>
                      </div>
                    </div>
                  ),
                )}
              </div>
            )}
          </div>

          {/* Pending Approvals */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-200">
              Pending Enrichment Proposals ({pendingNodes.length})
            </h3>
            {pendingNodes.length === 0 ? (
              <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4 text-xs text-slate-400">
                No pending proposals. Click <strong>Enrich Technical Graph</strong> above or enrich any individual node from its inspector.
              </div>
            ) : (
              pendingNodes.map((node) => {
                const enr = node.pendingEnrichment!;
                return (
                  <div
                    key={node.id}
                    className="rounded-xl border border-amber-500/30 bg-slate-900/60 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            onFocusNode(node.id);
                            onClose();
                          }}
                          className="font-mono text-xs font-semibold text-amber-300 hover:underline"
                        >
                          {node.id}
                        </button>
                        <span className="ml-2 text-xs font-medium text-white">{node.title}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onApproveEnrichment(node.id)}
                          className="flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500"
                        >
                          <Check className="h-3 w-3" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectEnrichment(node.id)}
                          className="rounded-md border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                        >
                          Reject
                        </button>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-200">{enr.summary}</p>

                    <div className="flex flex-wrap gap-2">
                      {enr.references.slice(0, 3).map((ref) => (
                        <a
                          key={ref.id}
                          href={ref.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[10.5px] text-sky-300 hover:border-sky-500/50"
                        >
                          <span>{ref.source}</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Enriched Nodes Overview */}
          <div className="space-y-2 border-t border-slate-800/80 pt-3">
            <h3 className="text-xs font-semibold text-slate-200">
              Node Enrichment Status
            </h3>
            <div className="divide-y divide-slate-800/60 rounded-xl border border-slate-800/80 bg-slate-900/40">
              {project.nodes.map((n) => {
                const nodeTechs = n.technologies ?? [];
                return (
                  <div
                    key={n.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onFocusNode(n.id);
                        onClose();
                      }}
                      className="flex items-center gap-2 min-w-0 text-left hover:text-white"
                    >
                      <span className="font-mono text-[11px] text-slate-400 shrink-0">{n.id}</span>
                      <span className="truncate text-slate-200">{n.title}</span>
                    </button>
                    <div className="flex items-center gap-2 shrink-0 text-[11px]">
                      {nodeTechs.length > 0 && (
                        <div
                          className="hidden sm:flex items-center gap-1"
                          title={nodeTechs.map((t) => t.name).join(', ')}
                        >
                          {nodeTechs.slice(0, 3).map((tech) =>
                            tech.url ? (
                              <a
                                key={tech.id}
                                href={tech.url}
                                target="_blank"
                                rel="noreferrer"
                                title={`${tech.name} (${tech.domain || tech.url})`}
                                className="transition-transform hover:scale-110"
                              >
                                <TechIcon tech={tech} size="sm" />
                              </a>
                            ) : (
                              <span key={tech.id} title={tech.name}>
                                <TechIcon tech={tech} size="sm" />
                              </span>
                            ),
                          )}
                        </div>
                      )}
                      <span
                        className={
                          n.enrichmentStatus === 'enriched'
                            ? 'text-sky-300'
                            : n.enrichmentStatus === 'enrichment_available'
                              ? 'text-amber-300'
                              : 'text-slate-500'
                        }
                      >
                        {ENRICHMENT_LABELS[n.enrichmentStatus]}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {n.externalReferences.length} refs
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

