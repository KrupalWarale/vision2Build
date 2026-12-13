import { Check, Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { ValidationIssue } from '../types';

interface ValidationDrawerProps {
  issues: ValidationIssue[];
  isValidating: boolean;
  onClose: () => void;
  onRunValidation: (useAI: boolean) => void;
  onApplyFix: (issueId: string) => void;
  onDismissIssue: (issueId: string) => void;
  onFocusNode: (nodeId: string) => void;
}

export function ValidationDrawer({
  issues,
  isValidating,
  onClose,
  onRunValidation,
  onApplyFix,
  onDismissIssue,
  onFocusNode,
}: ValidationDrawerProps) {
  const openIssues = issues.filter((i) => i.status === 'open');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Requirement Quality and Validation Engine"
        className="glass-panel flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Quality & Validation Engine
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Audit duplicates, contradictions, ambiguity, missing dependencies, traceability, and testability.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close validation dialog"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 px-5 py-3">
          <div className="text-xs text-slate-300 tabular-nums">
            <strong className="text-white">{openIssues.length}</strong> open findings
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isValidating}
              onClick={() => onRunValidation(false)}
              className="rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
            >
              Quick Rule Check
            </button>
            <button
              type="button"
              disabled={isValidating}
              onClick={() => onRunValidation(true)}
              className="flex items-center gap-1.5 rounded-lg bg-[#4F7CFF] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#648CFF] disabled:opacity-50"
            >
              {isValidating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>Run AI Validation & Fixes</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {openIssues.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-8 text-center">
              <ShieldCheck className="h-8 w-8 text-emerald-400" />
              <div className="mt-2 text-sm font-medium text-white">No open validation issues</div>
              <p className="mt-1 text-xs text-slate-400">
                Run AI Validation anytime after editing nodes to re-check consistency and testability.
              </p>
            </div>
          ) : (
            openIssues.map((issue) => (
              <div
                key={issue.id}
                className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onFocusNode(issue.nodeId);
                        onClose();
                      }}
                      className="font-mono font-semibold text-[#7AA0FF] hover:underline"
                    >
                      {issue.nodeId}
                    </button>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-slate-400">{issue.category.replace(/_/g, ' ')}</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span
                      className={
                        issue.severity === 'high'
                          ? 'text-rose-300'
                          : issue.severity === 'medium'
                            ? 'text-amber-300'
                            : 'text-slate-400'
                      }
                    >
                      {issue.severity} severity
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDismissIssue(issue.id)}
                    className="text-[11px] text-slate-500 hover:text-slate-200"
                  >
                    Dismiss
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-slate-200">{issue.reason}</p>

                {issue.suggestedFix && (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.05] p-3 space-y-2">
                    <div className="text-[11px] font-semibold text-emerald-300">
                      Proposed Fix with AI
                    </div>
                    <div className="text-xs font-medium text-white">{issue.suggestedFix.title}</div>
                    <div className="text-[11px] text-slate-300">{issue.suggestedFix.description}</div>
                    <div className="text-[10.5px] italic text-slate-400">
                      {issue.suggestedFix.rationale}
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplyFix(issue.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500"
                    >
                      <Check className="h-3 w-3" />
                      <span>Approve & Apply Fix</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
