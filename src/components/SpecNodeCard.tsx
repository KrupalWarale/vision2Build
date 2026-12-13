import { memo, type CSSProperties } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Clock } from 'lucide-react';
import { NODE_TYPE_META, type SpecNode, type SpecNodeType } from '../types';
import { isUserVisibleSpec } from '../utils/specHelpers';

export interface SpecFlowNodeData {
  spec: SpecNode;
  isSelected: boolean;
  highlightState: 'none' | 'dimmed' | 'incoming' | 'outgoing' | 'sim_trigger' | 'sim_impacted' | 'sim_approved';
  simSeverity?: string;
  attentionReasons?: string[];
  isCriticalOrSecurity?: 'critical' | 'security' | null;
  isFresh?: boolean;
  pulseActive?: boolean;
  diffBadge?: 'added' | 'modified' | null;
}

const NODE_LIGHT_DARK_STYLE: Record<
  SpecNodeType,
  { accent: string; glowRgb: string; lightClass: string; darkClass: string; labelClass: string }
> = {
  client_statement: {
    accent: '#64748B',
    glowRgb: '100, 116, 139',
    lightClass: 'bg-slate-50 border-slate-300 text-slate-900',
    darkClass: 'dark:bg-[#191d26] dark:border-slate-600/60 dark:text-slate-100',
    labelClass: 'text-slate-600 dark:text-slate-300',
  },
  functional_req: {
    accent: '#3B82F6',
    glowRgb: '59, 130, 246',
    lightClass: 'bg-blue-50/95 border-blue-500 text-slate-900',
    darkClass: 'dark:bg-[#131f35] dark:border-blue-400 dark:text-slate-100',
    labelClass: 'text-blue-700 dark:text-blue-300',
  },
  non_functional_req: {
    accent: '#D946EF',
    glowRgb: '217, 70, 239',
    lightClass: 'bg-fuchsia-50/95 border-fuchsia-500 text-slate-900',
    darkClass: 'dark:bg-[#2a1330] dark:border-fuchsia-400 dark:text-slate-100',
    labelClass: 'text-fuchsia-700 dark:text-fuchsia-300',
  },
  user_story: {
    accent: '#6366F1',
    glowRgb: '99, 102, 241',
    lightClass: 'bg-indigo-100/95 border-slate-300/70 text-slate-900',
    darkClass: 'dark:bg-indigo-950/85 dark:border-white/10 dark:text-slate-100',
    labelClass: 'text-indigo-700 dark:text-indigo-200',
  },
  business_rule: {
    accent: '#D97706',
    glowRgb: '217, 119, 6',
    lightClass: 'bg-amber-50/90 border-amber-300/90 text-slate-900',
    darkClass: 'dark:bg-[#241c11] dark:border-amber-500/50 dark:text-slate-100',
    labelClass: 'text-amber-700 dark:text-amber-300',
  },
  component: {
    accent: '#0D9488',
    glowRgb: '20, 184, 166',
    lightClass: 'bg-teal-100/95 border-slate-300/70 text-slate-900',
    darkClass: 'dark:bg-teal-950/85 dark:border-white/10 dark:text-slate-100',
    labelClass: 'text-teal-700 dark:text-teal-200',
  },
  api: {
    accent: '#0284C7',
    glowRgb: '2, 132, 199',
    lightClass: 'bg-sky-50/90 border-sky-200 text-slate-900',
    darkClass: 'dark:bg-[#10202e] dark:border-sky-500/45 dark:text-slate-100',
    labelClass: 'text-sky-700 dark:text-sky-300',
  },
  db_entity: {
    accent: '#7C3AED',
    glowRgb: '124, 58, 237',
    lightClass: 'bg-violet-50/90 border-violet-200 text-slate-900',
    darkClass: 'dark:bg-[#1d172c] dark:border-violet-500/45 dark:text-slate-100',
    labelClass: 'text-violet-700 dark:text-violet-300',
  },
  acceptance_criteria: {
    accent: '#059669',
    glowRgb: '16, 185, 129',
    lightClass: 'bg-emerald-100/95 border-slate-300/70 text-slate-900',
    darkClass: 'dark:bg-emerald-950/85 dark:border-white/10 dark:text-slate-100',
    labelClass: 'text-emerald-700 dark:text-emerald-200',
  },
  test_case: {
    accent: '#E11D48',
    glowRgb: '225, 29, 72',
    lightClass: 'bg-rose-50/90 border-rose-200 text-slate-900',
    darkClass: 'dark:bg-[#27151c] dark:border-rose-500/45 dark:text-slate-100',
    labelClass: 'text-rose-700 dark:text-rose-300',
  },
};

function SpecNodeCardComponent({ data }: NodeProps) {
  const {
    spec,
    highlightState,
    simSeverity,
    attentionReasons = [],
    isCriticalOrSecurity = null,
    isFresh = false,
    pulseActive = false,
    diffBadge = null,
  } = data as unknown as SpecFlowNodeData;
  const meta = NODE_TYPE_META[spec.type];
  const palette = NODE_LIGHT_DARK_STYLE[spec.type];
  const isFunctionalReq = spec.type === 'functional_req';
  const isNonFunctionalReq = spec.type === 'non_functional_req';
  const isReq = isFunctionalReq || isNonFunctionalReq;
  const isUserVisible = isUserVisibleSpec(spec);
  const needsAttention = attentionReasons.length > 0;

  let extraClass = 'hover:-translate-y-0.5 hover:shadow-md';
  let borderGlowClass = '';

  if (pulseActive) {
    borderGlowClass = 'v2b-pulse-active';
  } else if (highlightState === 'dimmed') {
    extraClass = 'opacity-28';
  } else if (highlightState === 'sim_trigger') {
    borderGlowClass = 'v2b-border-glow-huge';
  } else if (highlightState === 'sim_impacted') {
    borderGlowClass = 'v2b-border-glow-big';
  } else if (highlightState === 'sim_approved') {
    borderGlowClass = 'v2b-border-glow-med';
  } else if (isFresh) {
    borderGlowClass = 'v2b-border-glow-fresh';
  } else if (highlightState === 'incoming' || highlightState === 'outgoing') {
    borderGlowClass = 'v2b-border-glow-dep';
  } else if (needsAttention) {
    borderGlowClass = 'v2b-border-glow-med';
  } else if (isCriticalOrSecurity === 'security') {
    borderGlowClass = 'v2b-border-glow-dep';
  } else if (isCriticalOrSecurity === 'critical') {
    borderGlowClass = 'v2b-border-glow-subtle';
  }

  const isApproved = spec.status === 'approved' || highlightState === 'sim_approved';
  const isDisapproved =
    spec.status === 'deprecated' || spec.qualityStatus === 'conflicting';
  const isPending =
    spec.status === 'draft' ||
    spec.status === 'proposed' ||
    spec.status === 'needs_review' ||
    needsAttention ||
    Boolean(spec.pendingEnrichment) ||
    highlightState === 'sim_impacted';

  const borderClass = isReq ? 'border-[2.5px]' : 'border';

  return (
    <div
      className={`v2b-node-card relative w-[252px] rounded-lg transition-all duration-150 ease-out ${borderClass} ${palette.lightClass} ${palette.darkClass} ${borderGlowClass} ${extraClass}`}
      style={
        {
          color: palette.accent,
          '--v2b-glow-rgb': palette.glowRgb,
        } as CSSProperties
      }
      title={needsAttention ? attentionReasons.join(' · ') : undefined}
    >
      {/* Dedicated inner overlay for pulsing inside-box UI glow so it never collides with outer border glows */}
      {isUserVisible && highlightState !== 'dimmed' && (
        <div
          className={`v2b-inside-glow pointer-events-none absolute inset-0 ${isReq ? 'rounded-[5.5px]' : 'rounded-[7px]'}`}
          aria-hidden="true"
        />
      )}

      <Handle type="target" position={Position.Left} className="!-left-[4.5px]" />

      <div className="relative z-10 px-3 py-2.5 text-slate-900 dark:text-slate-100">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            {isUserVisible && (
              <span
                className="v2b-glow-dot h-2 w-2 shrink-0 rounded-full"
                style={{
                  backgroundColor: palette.accent,
                  boxShadow: `0 0 8px ${palette.accent}`,
                }}
                title="Visible to users in UI"
              />
            )}
            <span className={`font-mono font-semibold shrink-0 ${palette.labelClass}`}>
              {spec.id}
            </span>
            <span className="text-slate-500 dark:text-slate-400 truncate">
              {meta.shortLabel}
            </span>
          </div>

          {/* 3 small top-right status circle indicators: Approved (green), Disapproved (red), Pending (timer) */}
          <div className="flex items-center gap-1 shrink-0">
            <span
              className={`h-2.5 w-2.5 rounded-full transition-all ${
                isApproved
                  ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.85)]'
                  : 'bg-slate-300/60 dark:bg-slate-700/70'
              }`}
              title={isApproved ? 'Approved' : 'Not approved yet'}
            />
            <span
              className={`h-2.5 w-2.5 rounded-full transition-all ${
                isDisapproved
                  ? 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.85)]'
                  : 'bg-slate-300/60 dark:bg-slate-700/70'
              }`}
              title={isDisapproved ? 'Disapproved / Conflict' : 'No rejection'}
            />
            <span
              className={`flex h-3.5 w-3.5 items-center justify-center rounded-full transition-all ${
                isPending
                  ? 'bg-amber-500/20 text-amber-600 dark:bg-amber-400/25 dark:text-amber-300 shadow-[0_0_6px_rgba(245,158,11,0.55)]'
                  : 'bg-slate-300/40 text-slate-400/60 dark:bg-slate-700/50 dark:text-slate-600'
              }`}
              title={
                isPending
                  ? attentionReasons.length > 0
                    ? `Pending: ${attentionReasons.join(', ')}`
                    : 'Pending review / action'
                  : 'Nothing pending'
              }
            >
              <Clock className="h-2.5 w-2.5" strokeWidth={2.2} />
            </span>
          </div>
        </div>

        <div className="mt-1 flex items-center gap-1.5 empty:hidden">
          {highlightState === 'sim_trigger' && (
            <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-300">
              Changed
            </span>
          )}
          {highlightState === 'sim_impacted' && (
            <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-300">
              {simSeverity ?? 'Impacted'}
            </span>
          )}
          {highlightState === 'sim_approved' && (
            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
              Approved
            </span>
          )}
          {isFunctionalReq && (
            <span className="rounded bg-blue-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-blue-700 dark:bg-blue-400/25 dark:text-blue-200">
              FUNC
            </span>
          )}
          {isNonFunctionalReq && (
            <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-fuchsia-700 dark:bg-fuchsia-400/25 dark:text-fuchsia-200">
              NFR
            </span>
          )}
          {diffBadge === 'added' && (
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-emerald-700 dark:bg-emerald-400/25 dark:text-emerald-200">
              ADDED
            </span>
          )}
          {diffBadge === 'modified' && (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-amber-700 dark:bg-amber-400/25 dark:text-amber-200">
              MODIFIED
            </span>
          )}
        </div>

        <h3 className="mt-1.5 font-display text-[13px] font-semibold leading-snug text-slate-900 dark:text-slate-100 line-clamp-2">
          {spec.title}
        </h3>

        <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-1">
          {spec.description}
        </p>
      </div>

      <Handle type="source" position={Position.Right} className="!-right-[4.5px]" />
    </div>
  );
}

export const SpecNodeCard = memo(SpecNodeCardComponent);
