import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  NODE_TYPE_META,
  STATUS_LABELS,
  type NodePriority,
  type NodeStatus,
  type SpecNodeType,
} from '../types';

interface AddNodeModalProps {
  onClose: () => void;
  onCreateNode: (payload: {
    type: SpecNodeType;
    title: string;
    description: string;
    detailedContent: string;
    priority: NodePriority;
    status: NodeStatus;
  }) => void;
}

export function AddNodeModal({ onClose, onCreateNode }: AddNodeModalProps) {
  const [type, setType] = useState<SpecNodeType>('functional_req');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [detailedContent, setDetailedContent] = useState('');
  const [priority, setPriority] = useState<NodePriority>('high');
  const [status, setStatus] = useState<NodeStatus>('draft');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add Specification Node"
        className="glass-panel w-full max-w-lg rounded-2xl border shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-white">Add Specification Node</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          <div>
            <label htmlFor="an-type" className="block text-[11px] font-medium text-slate-400">
              Node Type
            </label>
            <select
              id="an-type"
              value={type}
              onChange={(e) => setType(e.target.value as SpecNodeType)}
              className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs text-white focus:border-[#4F7CFF] focus:outline-none"
            >
              {(Object.keys(NODE_TYPE_META) as SpecNodeType[]).map((t) => (
                <option key={t} value={t}>
                  {NODE_TYPE_META[t].label} ({NODE_TYPE_META[t].prefix}-xxx)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="an-title" className="block text-[11px] font-medium text-slate-400">
              Title
            </label>
            <input
              id="an-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Concise requirement or component name"
              className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#4F7CFF] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="an-priority" className="block text-[11px] font-medium text-slate-400">
                Priority
              </label>
              <select
                id="an-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as NodePriority)}
                className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-900/70 px-2.5 py-2 text-xs text-white focus:border-[#4F7CFF] focus:outline-none"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label htmlFor="an-status" className="block text-[11px] font-medium text-slate-400">
                Status
              </label>
              <select
                id="an-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as NodeStatus)}
                className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-900/70 px-2.5 py-2 text-xs text-white focus:border-[#4F7CFF] focus:outline-none"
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
            <label htmlFor="an-desc" className="block text-[11px] font-medium text-slate-400">
              Description
            </label>
            <textarea
              id="an-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summary of the requirement or artifact..."
              className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs text-slate-100 focus:border-[#4F7CFF] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="an-detail" className="block text-[11px] font-medium text-slate-400">
              Detailed Content
            </label>
            <textarea
              id="an-detail"
              rows={3}
              value={detailedContent}
              onChange={(e) => setDetailedContent(e.target.value)}
              placeholder="Preconditions, API fields, constraints, or verification steps..."
              className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs text-slate-100 focus:border-[#4F7CFF] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800/80 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!title.trim()}
            onClick={() => {
              onCreateNode({
                type,
                title: title.trim(),
                description: description.trim() || title.trim(),
                detailedContent: detailedContent.trim() || description.trim() || title.trim(),
                priority,
                status,
              });
              onClose();
            }}
            className="flex items-center gap-1.5 rounded-lg bg-[#4F7CFF] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#648CFF] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Node</span>
          </button>
        </div>
      </div>
    </div>
  );
}
