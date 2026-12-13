import { useState } from 'react';
import { Check, Loader2, RefreshCw, SkipForward, X } from 'lucide-react';
import type { ClarificationQuestion } from '../types';

interface ClarificationDrawerProps {
  questions: ClarificationQuestion[];
  isGenerating: boolean;
  onClose: () => void;
  onGenerateMore: () => void;
  onAnswer: (questionId: string, answer: string) => void;
  onSkip: (questionId: string) => void;
  onReopen: (questionId: string) => void;
  onFocusNode: (nodeId: string) => void;
}

export function ClarificationDrawer({
  questions,
  isGenerating,
  onClose,
  onGenerateMore,
  onAnswer,
  onSkip,
  onReopen,
  onFocusNode,
}: ClarificationDrawerProps) {
  const [filter, setFilter] = useState<'open' | 'answered' | 'skipped'>('open');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const visible = questions.filter((q) => q.status === filter);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Intelligent Clarification Engine"
        className="glass-panel flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Clarification Engine
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Resolve ambiguities and missing business rules while preserving original client statements.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close clarification dialog"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter bar + Generate */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 px-5 py-2.5">
          <div className="flex items-center gap-1 rounded-lg bg-slate-900/80 p-1">
            {(['open', 'answered', 'skipped'] as const).map((status) => {
              const count = questions.filter((q) => q.status === status).length;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setFilter(status)}
                  className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors ${
                    filter === status
                      ? 'bg-[#4F7CFF] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {status} ({count})
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={isGenerating}
            onClick={onGenerateMore}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            {isGenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>Generate Questions</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {visible.length === 0 ? (
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-6 text-center text-xs text-slate-400">
              No {filter} clarification questions right now.
            </div>
          ) : (
            visible.map((q) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onFocusNode(q.targetNodeId);
                        onClose();
                      }}
                      className="font-mono font-semibold text-[#7AA0FF] hover:underline"
                    >
                      {q.targetNodeId}
                    </button>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-slate-400">{q.category.replace(/_/g, ' ')}</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span
                      className={
                        q.priority === 'critical'
                          ? 'text-rose-300'
                          : q.priority === 'high'
                            ? 'text-amber-300'
                            : 'text-slate-400'
                      }
                    >
                      {q.priority}
                    </span>
                  </div>
                </div>

                <h3 className="text-sm font-medium text-white leading-snug">{q.question}</h3>
                <p className="text-xs leading-relaxed text-slate-400">{q.context}</p>

                {q.status === 'open' && (
                  <div className="space-y-2 pt-1">
                    {q.suggestedOptions && q.suggestedOptions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {q.suggestedOptions.map((opt, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setDrafts((d) => ({ ...d, [q.id]: opt }))}
                            className="rounded-lg border border-slate-700/80 bg-slate-950/50 px-2.5 py-1 text-[11px] text-slate-300 transition-colors hover:border-[#4F7CFF] hover:text-white"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}
                    <textarea
                      rows={2}
                      value={drafts[q.id] ?? ''}
                      onChange={(e) => setDrafts((d) => ({ ...d, [q.id]: e.target.value }))}
                      placeholder="Type the client-confirmed decision or answer..."
                      className="w-full rounded-lg border border-slate-700/80 bg-slate-950/60 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#4F7CFF] focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onSkip(q.id)}
                        className="flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                      >
                        <SkipForward className="h-3.5 w-3.5" />
                        <span>Skip</span>
                      </button>
                      <button
                        type="button"
                        disabled={!(drafts[q.id] ?? '').trim()}
                        onClick={() => {
                          onAnswer(q.id, (drafts[q.id] ?? '').trim());
                          setDrafts((d) => {
                            const next = { ...d };
                            delete next[q.id];
                            return next;
                          });
                        }}
                        className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Apply Answer</span>
                      </button>
                    </div>
                  </div>
                )}

                {q.status === 'answered' && q.answer && (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] px-3 py-2 text-xs text-emerald-200">
                    <strong>Answer recorded:</strong> {q.answer}
                  </div>
                )}

                {q.status === 'skipped' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => onReopen(q.id)}
                      className="rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:bg-slate-800"
                    >
                      Revisit Question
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
