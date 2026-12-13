import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Loader2, X } from 'lucide-react';
import type { ChatMessage } from '../types';

interface AssistantDrawerProps {
  messages: ChatMessage[];
  isLoading: boolean;
  onClose: () => void;
  onSendMessage: (mode: 'read' | 'write', message: string) => void;
  onApprovePlan: (messageId: string) => void;
  onRejectPlan: (messageId: string) => void;
  onFocusNode: (nodeId: string) => void;
  embedded?: boolean;
}

export function AssistantDrawer({
  messages,
  isLoading,
  onClose,
  onSendMessage,
  onApprovePlan,
  onRejectPlan,
  onFocusNode,
  embedded = false,
}: AssistantDrawerProps) {
  const [mode, setMode] = useState<'read' | 'write'>('read');
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isLoading]);

  const handleSubmit = () => {
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');
    onSendMessage(mode, trimmed);
  };

  return (
    <aside
      className={
        embedded
          ? 'flex h-full w-full flex-col bg-white dark:bg-[#121419] transition-colors duration-200'
          : 'no-print z-30 flex h-full w-full max-w-[380px] shrink-0 flex-col border-l border-[#dce0e8] bg-white dark:border-[#22252d] dark:bg-[#121419]'
      }
      aria-label="Vision2Build Assistant"
    >
      {!embedded && (
        <div className="flex shrink-0 items-center justify-between border-b border-[#dce0e8] px-3.5 py-2.5 dark:border-[#22252d]">
          <span className="text-xs font-medium text-slate-900 dark:text-[#e4e6eb]">Chat</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat panel"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#7b8190] dark:hover:bg-[#1c1f26] dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4">
        {messages.length === 0 && (
          <div className="pt-8 text-center text-xs text-slate-400 dark:text-[#6d7382]">
            Ask anything about your specification graph or switch to Write mode to propose edits.
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className="v2b-animate-in space-y-1.5">
            {msg.role === 'user' ? (
              <div className="ml-6 rounded-lg bg-slate-100 px-3 py-2 text-[12.5px] leading-relaxed text-slate-900 dark:bg-[#1e2129] dark:text-[#eceef2]">
                {msg.content}
              </div>
            ) : (
              <div className="space-y-2 text-[12.5px] leading-relaxed text-slate-700 dark:text-[#c9cdd8]">
                <div className="whitespace-pre-wrap">{msg.content.replace(/\*\*/g, '')}</div>

                {msg.referencedNodeIds && msg.referencedNodeIds.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {msg.referencedNodeIds.map((nid) => (
                      <button
                        key={nid}
                        type="button"
                        onClick={() => onFocusNode(nid)}
                        className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-slate-700 transition-colors hover:bg-slate-200 hover:text-slate-950 dark:bg-[#1a1d24] dark:text-[#9ea5b6] dark:hover:bg-[#252933] dark:hover:text-white"
                      >
                        {nid}
                      </button>
                    ))}
                  </div>
                )}

                {msg.proposedPlan && (
                  <div className="rounded-md border border-[#dce0e8] bg-slate-50 p-3 space-y-2 dark:border-[#2a2e38] dark:bg-[#16181e]">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-900 dark:text-[#eceef2]">Proposed changes</span>
                      <span className="font-mono text-[10px] text-slate-500 dark:text-[#7c8291]">
                        {msg.proposedPlan.status}
                      </span>
                    </div>
                    <div className="text-[11.5px] text-slate-600 dark:text-[#a6adbd]">{msg.proposedPlan.summary}</div>
                    <ul className="space-y-1 text-[11px] text-slate-700 dark:text-[#b8becc]">
                      {msg.proposedPlan.actions.map((act) => {
                        const pl = act.payload || {};
                        const targetBadge =
                          act.action === 'create_edge' || act.action === 'delete_edge'
                            ? `${String(pl.source || '?')} → ${String(pl.target || '?')}${pl.label ? ` (${String(pl.label)})` : ''}`
                            : act.action === 'create_node'
                              ? String(pl.tempId || pl.type || 'new')
                              : pl.nodeId
                                ? String(pl.nodeId)
                                : Array.isArray(pl.nodeIds)
                                  ? pl.nodeIds.map(String).join(', ')
                                  : '';
                        return (
                          <li key={act.id} className="rounded bg-white px-2 py-1.5 dark:bg-[#0e0f12]">
                            <span className="font-mono text-slate-900 dark:text-[#d5d9e2]">{act.action}</span>
                            {targetBadge && (
                              <span className="ml-1.5 rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-[#1b1e26] dark:text-[#9ea5b6]">
                                {targetBadge}
                              </span>
                            )}{' '}
                            — {act.summary}
                          </li>
                        );
                      })}
                    </ul>
                    {msg.proposedPlan.status === 'pending' && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => onApprovePlan(msg.id)}
                          className="flex flex-1 items-center justify-center gap-1 rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800 dark:bg-[#e8eaef] dark:text-[#111318] dark:hover:bg-white"
                        >
                          <Check className="h-3 w-3" />
                          <span>Apply</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectPlan(msg.id)}
                          className="rounded-md border border-[#dce0e8] px-2.5 py-1.5 text-[11px] text-slate-600 hover:bg-slate-100 dark:border-[#2a2e38] dark:text-[#a6adbd] dark:hover:bg-[#1e2129] dark:hover:text-white"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#7c8291]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Thinking...</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Bottom composer */}
      <div className="shrink-0 border-t border-[#dce0e8] p-3 dark:border-[#22252d]">
        <div className="rounded-lg border border-[#dce0e8] bg-slate-50 p-2.5 transition-colors focus-within:border-slate-400 dark:border-[#262a34] dark:bg-[#16181e] dark:focus-within:border-[#3e4454]">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={
              mode === 'read'
                ? 'Ask about the specification...'
                : 'Describe a change to propose...'
            }
            aria-label="Message assistant"
            className="w-full resize-none bg-transparent text-[12.5px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-[#eceef2] dark:placeholder:text-[#5d6372]"
          />

          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-0.5 rounded-md bg-slate-200/70 p-0.5 dark:bg-[#0e0f12]">
              <button
                type="button"
                onClick={() => setMode('read')}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  mode === 'read'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#252933] dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-[#6f7584] dark:hover:text-[#c5cad6]'
                }`}
              >
                Read
              </button>
              <button
                type="button"
                onClick={() => setMode('write')}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  mode === 'write'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#252933] dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-[#6f7584] dark:hover:text-[#c5cad6]'
                }`}
              >
                Write
              </button>
            </div>

            <button
              type="button"
              disabled={isLoading || !input.trim()}
              onClick={handleSubmit}
              aria-label="Send message"
              className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white transition-all hover:scale-105 disabled:opacity-25 dark:bg-[#e8eaef] dark:text-[#111318]"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
