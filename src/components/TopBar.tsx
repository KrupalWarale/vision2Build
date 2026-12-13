import { useRef, useState } from 'react';
import { ChevronDown, Download, FolderPlus, Moon, Redo2, Sun, Trash2, Undo2, Upload } from 'lucide-react';
import type { ProjectRecord } from '../types';
import { computeReadinessScore } from '../utils/specHelpers';

interface TopBarProps {
  projects: ProjectRecord[];
  activeProject: ProjectRecord;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  canUndo: boolean;
  canRedo: boolean;
  openClarificationCount: number;
  openValidationCount: number;
  pendingEnrichmentCount: number;
  onSelectProject: (id: string) => void;
  onNewProject: () => void;
  onDeleteProject: (id: string) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenClarify: () => void;
  onOpenEnrich: () => void;
  onOpenValidate: () => void;
  onOpenHistory: () => void;
  onOpenBlueprint: () => void;
  onToggleAssistant: () => void;
  isAssistantOpen: boolean;
}

export function TopBar({
  projects,
  activeProject,
  theme,
  onToggleTheme,
  canUndo,
  canRedo,
  openClarificationCount,
  openValidationCount,
  pendingEnrichmentCount,
  onSelectProject,
  onNewProject,
  onDeleteProject,
  onExportJson,
  onImportJson,
  onUndo,
  onRedo,
  onOpenClarify,
  onOpenEnrich,
  onOpenValidate,
  onOpenHistory,
  onOpenBlueprint,
  onToggleAssistant,
  isAssistantOpen,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmTopDelete, setConfirmTopDelete] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const readiness = computeReadinessScore(activeProject);
  const radius = 8;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - readiness.overall / 100);
  const ringColor =
    readiness.overall >= 80
      ? '#10b981'
      : readiness.overall >= 50
        ? '#f59e0b'
        : '#f43f5e';

  return (
    <header className="no-print relative z-30 flex h-11 shrink-0 items-center justify-between gap-4 border-b border-[#dce0e8] bg-white px-3 transition-colors duration-200 dark:border-[#22252d] dark:bg-[#121419]">
      {/* Left: wordmark + project switcher */}
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="font-display text-[13px] font-bold tracking-tight text-slate-900 dark:text-[#eceef2] whitespace-nowrap shrink-0">
          Vision2Build
        </span>

        <span className="text-slate-300 dark:text-[#393e4a]" aria-hidden="true">/</span>

        <div className="relative min-w-0">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-label="Select project"
            className="flex max-w-[300px] items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-[#c5cad6] dark:hover:bg-[#1c1f26] dark:hover:text-white"
          >
            <span className="truncate">{activeProject.name}</span>
            <ChevronDown className="h-3 w-3 text-slate-400 shrink-0" />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmDeleteId(null);
                }}
                aria-hidden="true"
              />
              <div className="v2b-animate-in absolute left-0 top-full z-50 mt-1 w-72 rounded-md border border-[#dce0e8] bg-white p-1 dark:border-[#262a34] dark:bg-[#16181e]">
                <div className="max-h-60 overflow-y-auto space-y-0.5">
                  {projects.map((p) => {
                    const active = p.id === activeProject.id;
                    return (
                      <div
                        key={p.id}
                        className={`group flex items-center justify-between gap-2 rounded px-2.5 py-1.5 text-xs ${
                          active
                            ? 'bg-slate-100 text-slate-900 dark:bg-[#232732] dark:text-white'
                            : 'text-slate-600 hover:bg-slate-50 dark:text-[#b2b8c7] dark:hover:bg-[#1d2028]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectProject(p.id);
                            setMenuOpen(false);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate font-medium">{p.name}</div>
                          <div className="text-[10.5px] text-slate-400 tabular-nums">
                            {p.nodes.length} nodes · v{p.currentVersion}
                          </div>
                        </button>
                        {projects.length > 1 && confirmDeleteId === p.id ? (
                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteProject(p.id);
                                setConfirmDeleteId(null);
                                setMenuOpen(false);
                              }}
                              className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-rose-500"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-100 dark:border-[#303542] dark:text-slate-300 dark:hover:bg-[#232732]"
                            >
                              No
                            </button>
                          </div>
                        ) : projects.length > 1 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(p.id);
                            }}
                            aria-label={`Delete project ${p.name}`}
                            title={`Delete ${p.name}`}
                            className="rounded p-1 text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-500 shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                <div className="mt-1 border-t border-slate-200 pt-1 dark:border-[#232630]">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onNewProject();
                    }}
                    className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-100 dark:text-[#e4e6eb] dark:hover:bg-[#232732]"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    <span>New Project</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onNewProject}
          className="hidden sm:inline-flex items-center gap-1 rounded-md border border-[#dce0e8] px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:border-[#2a2e38] dark:text-[#c5cad6] dark:hover:bg-[#1d2028] dark:hover:text-white whitespace-nowrap shrink-0"
        >
          + New
        </button>

        {projects.length > 1 && (
          confirmTopDelete ? (
            <div className="hidden sm:inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-1.5 py-0.5 text-[11px] shrink-0">
              <span className="text-rose-600 dark:text-rose-300 font-medium">Delete?</span>
              <button
                type="button"
                onClick={() => {
                  onDeleteProject(activeProject.id);
                  setConfirmTopDelete(false);
                }}
                className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-rose-500"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmTopDelete(false)}
                className="rounded px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-[#232732]"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmTopDelete(true)}
              aria-label={`Delete project ${activeProject.name}`}
              title={`Delete "${activeProject.name}"`}
              className="hidden sm:inline-flex items-center rounded-md border border-[#dce0e8] p-1 text-slate-500 transition-colors hover:border-rose-400/60 hover:bg-rose-500/10 hover:text-rose-500 dark:border-[#2a2e38] dark:text-[#9ca3b2] dark:hover:text-rose-400 shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )
        )}

        <div className="hidden lg:flex items-center gap-0.5 pl-1">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-25 dark:text-[#7b8190] dark:hover:bg-[#1c1f26] dark:hover:text-white"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-25 dark:text-[#7b8190] dark:hover:bg-[#1c1f26] dark:hover:text-white"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Right: actions + theme switch */}
      <nav className="flex items-center gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={onOpenClarify}
          className="rounded-md px-2.5 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26] dark:hover:text-white whitespace-nowrap shrink-0"
        >
          Clarify{openClarificationCount > 0 ? ` (${openClarificationCount})` : ''}
        </button>
        <button
          type="button"
          onClick={onOpenEnrich}
          className="rounded-md px-2.5 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26] dark:hover:text-white whitespace-nowrap shrink-0"
        >
          Enrich{pendingEnrichmentCount > 0 ? ` (${pendingEnrichmentCount})` : ''}
        </button>
        <button
          type="button"
          onClick={onOpenValidate}
          className="rounded-md px-2.5 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26] dark:hover:text-white whitespace-nowrap shrink-0"
        >
          Validate{openValidationCount > 0 ? ` (${openValidationCount})` : ''}
        </button>
        <button
          type="button"
          onClick={onOpenHistory}
          className="rounded-md px-2.5 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26] dark:hover:text-white whitespace-nowrap shrink-0"
        >
          History
        </button>
        <button
          type="button"
          onClick={onOpenBlueprint}
          className="rounded-md px-2.5 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26] dark:hover:text-white whitespace-nowrap shrink-0"
        >
          Export
        </button>

        <input
          ref={importRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportJson(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={onExportJson}
          title="Export project backup as JSON"
          aria-label="Export JSON"
          className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26] dark:hover:text-white shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => importRef.current?.click()}
          title="Import project JSON"
          aria-label="Import JSON"
          className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26] dark:hover:text-white shrink-0"
        >
          <Upload className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-3.5 w-px bg-slate-200 dark:bg-[#262a34] shrink-0" aria-hidden="true" />

        {/* Live Readiness Score ring */}
        <div
          className="hidden md:flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-[#d5d9e2] shrink-0 tabular-nums"
          title={`Readiness: ${readiness.overall}% · Approved: ${readiness.approvedPct}% (${readiness.approvedCount}/${readiness.totalNodes}) · Tested/Verified: ${readiness.testedPct}% · Clarified: ${readiness.clarifiedPct}%`}
          aria-label={`Project readiness ${readiness.overall} percent`}
        >
          <svg width="20" height="20" viewBox="0 0 22 22" className="-rotate-90 shrink-0" aria-hidden="true">
            <circle
              cx="11"
              cy="11"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              className="text-slate-200 dark:text-[#2a2e38]"
            />
            <circle
              cx="11"
              cy="11"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 400ms ease' }}
            />
          </svg>
          <span>{readiness.overall}% Ready</span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          className="rounded-md p-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-[#9ca3b2] dark:hover:bg-[#1c1f26] dark:hover:text-white shrink-0"
        >
          {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={onToggleAssistant}
          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            isAssistantOpen
              ? 'bg-slate-900 text-white dark:bg-[#e8eaef] dark:text-[#111318]'
              : 'border border-[#dce0e8] text-slate-700 hover:bg-slate-100 dark:border-[#2e323e] dark:text-[#d5d9e2] dark:hover:bg-[#1d2028]'
          }`}
        >
          Panel
        </button>
      </nav>
    </header>
  );
}
