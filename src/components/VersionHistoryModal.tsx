import { useMemo, useState } from 'react';
import { GitCommitHorizontal, RotateCcw, Shield, X } from 'lucide-react';
import { computeProjectDiff } from '../utils/graphEngine';
import type { ProjectRecord } from '../types';

interface VersionHistoryModalProps {
  project: ProjectRecord;
  onClose: () => void;
  onCreateSnapshot: (label: string, isBaseline: boolean) => void;
  onRestoreVersion: (versionNumber: number) => void;
  onSetBaseline: (versionNumber: number) => void;
}

export function VersionHistoryModal({
  project,
  onClose,
  onCreateSnapshot,
  onRestoreVersion,
  onSetBaseline,
}: VersionHistoryModalProps) {
  const [tab, setTab] = useState<'versions' | 'audit'>('versions');
  const [selectedVersion, setSelectedVersion] = useState<number>(
    project.approvedBaselineVersion ?? project.projectVersions[0]?.versionNumber ?? 1,
  );
  const [newLabel, setNewLabel] = useState('');
  const [auditFilter, setAuditFilter] = useState('');

  const comparedSnapshot = project.projectVersions.find((v) => v.versionNumber === selectedVersion);

  const diff = useMemo(() => {
    if (!comparedSnapshot) return null;
    return computeProjectDiff(comparedSnapshot, project.nodes, project.edges);
  }, [comparedSnapshot, project.nodes, project.edges]);

  const filteredLog = project.auditLog.filter((entry) => {
    if (!auditFilter.trim()) return true;
    const q = auditFilter.toLowerCase();
    return (
      entry.action.toLowerCase().includes(q) ||
      entry.details.toLowerCase().includes(q) ||
      entry.actor.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Version Control and History"
        className="glass-panel flex max-h-[86vh] w-full max-w-4xl flex-col rounded-2xl border shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Version Control & Change History
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Current version: <span className="font-mono text-white">v{project.currentVersion}</span>
              {' · '}
              Approved baseline:{' '}
              <span className="font-mono text-emerald-300">
                {project.approvedBaselineVersion ? `v${project.approvedBaselineVersion}` : 'Unset'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-nav + Save snapshot */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 px-5 py-2.5">
          <div className="flex items-center gap-1 rounded-lg bg-slate-900/80 p-1">
            <button
              type="button"
              onClick={() => setTab('versions')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                tab === 'versions' ? 'bg-[#4F7CFF] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Snapshots ({project.projectVersions.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                tab === 'audit' ? 'bg-[#4F7CFF] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Audit Log ({project.auditLog.length})
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Snapshot label..."
              className="w-44 rounded-lg border border-slate-700/80 bg-slate-900/70 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-[#4F7CFF] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                onCreateSnapshot(newLabel.trim() || `Manual Snapshot v${project.currentVersion + 1}`, false);
                setNewLabel('');
              }}
              className="rounded-lg bg-[#4F7CFF] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#648CFF]"
            >
              Save Snapshot
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {tab === 'versions' ? (
            <div className="grid gap-4 md:grid-cols-2">
              {/* Snapshots list */}
              <div className="space-y-2">
                {project.projectVersions
                  .slice()
                  .reverse()
                  .map((v) => {
                    const active = v.versionNumber === selectedVersion;
                    return (
                      <div
                        key={v.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          active
                            ? 'border-[#4F7CFF] bg-[#4F7CFF]/10'
                            : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedVersion(v.versionNumber)}
                          className="w-full text-left"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-1.5 font-mono font-semibold text-white">
                              <GitCommitHorizontal className="h-3.5 w-3.5 text-[#7AA0FF]" />
                              v{v.versionNumber}
                              {v.isBaseline && (
                                <span className="font-sans text-[10.5px] font-medium text-emerald-300">
                                  · Baseline
                                </span>
                              )}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {v.timestamp.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                          <div className="mt-1 text-xs font-medium text-slate-100">{v.label}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">{v.description}</div>
                        </button>
                        <div className="mt-2.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onRestoreVersion(v.versionNumber)}
                            className="flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-[10.5px] text-slate-200 hover:bg-slate-800"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Restore</span>
                          </button>
                          {!v.isBaseline && (
                            <button
                              type="button"
                              onClick={() => onSetBaseline(v.versionNumber)}
                              className="flex items-center gap-1 rounded-md border border-emerald-500/30 px-2.5 py-1 text-[10.5px] text-emerald-300 hover:bg-emerald-500/10"
                            >
                              <Shield className="h-3 w-3" />
                              <span>Set Baseline</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Comparison Panel */}
              <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4 space-y-3">
                <div className="text-xs font-semibold text-white">
                  Diff: v{selectedVersion} → Current (v{project.currentVersion})
                </div>
                {!diff ? (
                  <p className="text-xs text-slate-400">Select a snapshot to compare.</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="flex flex-wrap gap-3 tabular-nums text-[11.5px]">
                      <span className="text-emerald-300">+{diff.addedNodes.length} added</span>
                      <span className="text-amber-300">~{diff.modifiedNodes.length} modified</span>
                      <span className="text-rose-300">-{diff.removedNodes.length} removed</span>
                      <span className="text-slate-400">
                        {diff.addedEdges.length + diff.removedEdges.length} link changes
                      </span>
                    </div>

                    {diff.addedNodes.length === 0 &&
                      diff.modifiedNodes.length === 0 &&
                      diff.removedNodes.length === 0 &&
                      diff.addedEdges.length === 0 &&
                      diff.removedEdges.length === 0 && (
                        <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-3 text-slate-400">
                          Current graph matches v{selectedVersion} identically.
                        </div>
                      )}

                    {diff.addedNodes.map((n) => (
                      <div key={n.id} className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-2.5">
                        <div className="font-mono text-[10.5px] text-emerald-300">+ ADDED {n.id}</div>
                        <div className="mt-0.5 text-white">{n.title}</div>
                      </div>
                    ))}

                    {diff.modifiedNodes.map(({ before, after }) => (
                      <div key={after.id} className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] p-2.5 space-y-1">
                        <div className="font-mono text-[10.5px] text-amber-300">~ MODIFIED {after.id}</div>
                        <div className="text-[11px] text-slate-400 line-through">{before.title}</div>
                        <div className="text-[11px] text-white">{after.title}</div>
                      </div>
                    ))}

                    {diff.removedNodes.map((n) => (
                      <div key={n.id} className="rounded-lg border border-rose-500/25 bg-rose-500/[0.06] p-2.5">
                        <div className="font-mono text-[10.5px] text-rose-300">- REMOVED {n.id}</div>
                        <div className="mt-0.5 text-slate-300">{n.title}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <input
                type="text"
                value={auditFilter}
                onChange={(e) => setAuditFilter(e.target.value)}
                placeholder="Filter audit log by action, actor, or details..."
                className="w-full rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#4F7CFF] focus:outline-none"
              />
              <div className="divide-y divide-slate-800/70 rounded-xl border border-slate-800/80 bg-slate-900/40">
                {filteredLog.map((entry) => (
                  <div key={entry.id} className="flex items-start justify-between gap-4 px-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-medium text-[#8EB0FF]">
                          {entry.action}
                        </span>
                        <span className="text-slate-500">· {entry.actor}</span>
                      </div>
                      <p className="mt-0.5 text-slate-300">{entry.details}</p>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500 shrink-0 tabular-nums">
                      {entry.timestamp.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
