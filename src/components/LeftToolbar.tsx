import {
  ChevronLeft,
  LayoutGrid,
  Maximize2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  NODE_TYPE_META,
  QUALITY_LABELS,
  STATUS_LABELS,
  type NodePriority,
  type NodeStatus,
  type QualityStatus,
  type SpecNodeType,
} from '../types';

export interface GraphFilterState {
  search: string;
  types: SpecNodeType[];
  statuses: NodeStatus[];
  priorities: NodePriority[];
  qualities: QualityStatus[];
}

interface LeftToolbarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  filters: GraphFilterState;
  onChangeFilters: (next: GraphFilterState) => void;
  totalNodes: number;
  visibleNodes: number;
  totalEdges: number;
  onAddNode: () => void;
  onAutoLayout: (dir: 'LR' | 'TB') => void;
  onFitView: () => void;
}

const ALL_TYPES = Object.keys(NODE_TYPE_META) as SpecNodeType[];
const ALL_STATUSES = Object.keys(STATUS_LABELS) as NodeStatus[];
const ALL_PRIORITIES: NodePriority[] = ['critical', 'high', 'medium', 'low'];
const ALL_QUALITIES = Object.keys(QUALITY_LABELS) as QualityStatus[];

export function LeftToolbar({
  collapsed,
  onToggleCollapse,
  filters,
  onChangeFilters,
  totalNodes,
  visibleNodes,
  totalEdges,
  onAddNode,
  onAutoLayout,
  onFitView,
}: LeftToolbarProps) {
  const hasFilters =
    filters.search.trim().length > 0 ||
    filters.types.length > 0 ||
    filters.statuses.length > 0 ||
    filters.priorities.length > 0 ||
    filters.qualities.length > 0;

  const toggleType = (t: SpecNodeType) => {
    const exists = filters.types.includes(t);
    onChangeFilters({
      ...filters,
      types: exists ? filters.types.filter((x) => x !== t) : [...filters.types, t],
    });
  };

  if (collapsed) {
    return (
      <aside className="no-print z-20 flex w-11 shrink-0 flex-col items-center gap-1.5 border-r border-[#dce0e8] bg-white py-2.5 transition-colors duration-200 dark:border-[#22252d] dark:bg-[#121419]">
        <button
          type="button"
          onClick={onAddNode}
          aria-label="Add node"
          title="Add node"
          className="rounded-md bg-slate-900 p-1.5 text-white transition-transform hover:scale-105 dark:bg-[#e8eaef] dark:text-[#111318]"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Search and filter"
          title="Search and filter"
          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#8c92a2] dark:hover:bg-[#1c1f26] dark:hover:text-white"
        >
          <Search className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onAutoLayout('LR')}
          aria-label="Auto layout"
          title="Auto arrange graph"
          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#8c92a2] dark:hover:bg-[#1c1f26] dark:hover:text-white"
        >
          <LayoutGrid className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onFitView}
          aria-label="Fit graph to screen"
          title="Fit graph to screen"
          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#8c92a2] dark:hover:bg-[#1c1f26] dark:hover:text-white"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="no-print z-20 flex w-[236px] shrink-0 flex-col border-r border-[#dce0e8] bg-white transition-colors duration-200 dark:border-[#22252d] dark:bg-[#121419]">
      <div className="flex items-center justify-between border-b border-[#dce0e8] px-3 py-2 dark:border-[#22252d]">
        <span className="text-xs font-medium text-slate-800 dark:text-[#d5d9e2]">Filter</span>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse toolbar"
          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#7b8190] dark:hover:bg-[#1c1f26] dark:hover:text-white"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            id="graph-search"
            type="text"
            value={filters.search}
            onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
            placeholder="Search nodes..."
            aria-label="Search nodes"
            className="w-full rounded-md border border-[#dce0e8] bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-[#262a34] dark:bg-[#0e0f12] dark:text-[#eceef2] dark:placeholder:text-[#5d6372]"
          />
          {filters.search && (
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, search: '' })}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onAutoLayout('LR')}
            className="rounded-md border border-[#dce0e8] px-2 py-1.5 text-[11px] text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-[#262a34] dark:text-[#b4baca] dark:hover:bg-[#1c1f26] dark:hover:text-white"
          >
            Layout L→R
          </button>
          <button
            type="button"
            onClick={() => onAutoLayout('TB')}
            className="rounded-md border border-[#dce0e8] px-2 py-1.5 text-[11px] text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-[#262a34] dark:text-[#b4baca] dark:hover:bg-[#1c1f26] dark:hover:text-white"
          >
            Layout T→B
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500 dark:text-[#7c8291]">Types</span>
            {hasFilters && (
              <button
                type="button"
                onClick={() =>
                  onChangeFilters({
                    search: '',
                    types: [],
                    statuses: [],
                    priorities: [],
                    qualities: [],
                  })
                }
                className="text-[10.5px] font-medium text-slate-700 hover:text-slate-950 dark:text-[#c5cad6] dark:hover:text-white"
              >
                Reset
              </button>
            )}
          </div>
          <div className="mt-1.5 space-y-0.5">
            {ALL_TYPES.map((t) => {
              const meta = NODE_TYPE_META[t];
              const active = filters.types.includes(t);
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleType(t)}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[11.5px] transition-colors ${
                    active
                      ? 'bg-slate-100 font-medium text-slate-950 dark:bg-[#22252e] dark:text-white'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-[#8e95a5] dark:hover:bg-[#1b1e25] dark:hover:text-[#d5d9e2]'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: meta.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 border-t border-[#dce0e8] pt-3 dark:border-[#22252d]">
          <select
            aria-label="Filter by status"
            value={filters.statuses[0] ?? ''}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                statuses: e.target.value ? [e.target.value as NodeStatus] : [],
              })
            }
            className="w-full rounded-md border border-[#dce0e8] bg-slate-50 px-2 py-1.5 text-xs text-slate-700 focus:outline-none dark:border-[#262a34] dark:bg-[#0e0f12] dark:text-[#c5cad6]"
          >
            <option value="">All statuses</option>
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={filters.priorities[0] ?? ''}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                priorities: e.target.value ? [e.target.value as NodePriority] : [],
              })
            }
            className="w-full rounded-md border border-[#dce0e8] bg-slate-50 px-2 py-1.5 text-xs text-slate-700 focus:outline-none dark:border-[#262a34] dark:bg-[#0e0f12] dark:text-[#c5cad6]"
          >
            <option value="">All priorities</option>
            {ALL_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p.charAt(0).toUpperCase() + p.slice(1)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by quality"
            value={filters.qualities[0] ?? ''}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                qualities: e.target.value ? [e.target.value as QualityStatus] : [],
              })
            }
            className="w-full rounded-md border border-[#dce0e8] bg-slate-50 px-2 py-1.5 text-xs text-slate-700 focus:outline-none dark:border-[#262a34] dark:bg-[#0e0f12] dark:text-[#c5cad6]"
          >
            <option value="">All quality</option>
            {ALL_QUALITIES.map((q) => (
              <option key={q} value={q}>
                {QUALITY_LABELS[q]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="border-t border-[#dce0e8] px-3 py-2 text-[11px] text-slate-500 tabular-nums dark:border-[#22252d] dark:text-[#6d7382]">
        {visibleNodes === totalNodes ? `${totalNodes} nodes` : `${visibleNodes}/${totalNodes} nodes`} · {totalEdges} links
      </div>
    </aside>
  );
}
