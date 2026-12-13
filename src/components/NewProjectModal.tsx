import { useState, useRef } from 'react';
import { FileUp, Loader2, Sparkles, X, FileText } from 'lucide-react';
import { PROJECT_SCOPE_LABELS, type ProjectRecord, type ProjectScope } from '../types';

interface NewProjectModalProps {
  onClose: () => void;
  onProjectCreated: (project: ProjectRecord) => void;
}

export function NewProjectModal({ onClose, onProjectCreated }: NewProjectModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState<ProjectScope>('auto');
  const [clientIdea, setClientIdea] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFilePick = (list: FileList | null) => {
    if (!list) return;
    setFiles((prev) => [...prev, ...Array.from(list)]);
  };

async function readJsonSafe(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    if (res.status === 502 || res.status === 504) {
      throw new Error('The request timed out before extraction finished. Please try again with a shorter prompt.');
    }
    throw new Error(`Server returned an unexpected response (HTTP ${res.status}).`);
  }
}

  const handleExtract = async () => {
    setError('');
    if (!name.trim()) {
      setError('Please enter a project name.');
      return;
    }
    if (!clientIdea.trim() && files.length === 0) {
      setError('Enter a client idea description or upload at least one PDF/DOCX/TXT document.');
      return;
    }

    setLoading(true);
    setStage('Parsing source documents and starting full graph extraction...');
    try {
      const form = new FormData();
      form.append('name', name.trim());
      form.append('description', description.trim());
      form.append('scope', scope);
      form.append('clientIdea', clientIdea.trim());
      for (const f of files) {
        form.append('files', f);
      }

      const res = await fetch('/api/projects/extract', {
        method: 'POST',
        body: form,
      });
      const data = await readJsonSafe(res);
      if (!res.ok) {
        throw new Error(String(data.error || 'Extraction failed.'));
      }

      // Direct response fallback
      if (data.project) {
        onProjectCreated(data.project as ProjectRecord);
        onClose();
        return;
      }

      const jobId = String(data.jobId || '');
      if (!jobId) {
        throw new Error('Server did not return an extraction job ID.');
      }

      // Poll until the full rich specification graph completes (no proxy timeout limit)
      while (true) {
        await new Promise((r) => setTimeout(r, 1800));
        const pollRes = await fetch(`/api/projects/extract/${encodeURIComponent(jobId)}`);
        const pollData = await readJsonSafe(pollRes);
        if (!pollRes.ok) {
          throw new Error(String(pollData.error || 'Failed to check extraction progress.'));
        }
        const elapsed = Number(pollData.elapsedSeconds || 0);
        if (pollData.status === 'done' && pollData.project) {
          onProjectCreated(pollData.project as ProjectRecord);
          onClose();
          return;
        }
        if (pollData.status === 'error') {
          throw new Error(String(pollData.error || 'Extraction failed.'));
        }
        setStage(`Generating scope-appropriate specification graph... ${elapsed}s`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract project requirements.');
    } finally {
      setLoading(false);
      setStage('');
    }
  };

  const handleCreateBlank = async () => {
    setError('');
    if (!name.trim()) {
      setError('Please enter a project name.');
      return;
    }
    setLoading(true);
    setStage('Creating fresh workspace...');
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), description: description.trim(), scope }),
      });
      const data = await readJsonSafe(res);
      if (!res.ok) throw new Error(String(data.error || 'Failed to create project.'));
      onProjectCreated(data.project as ProjectRecord);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create blank project.');
    } finally {
      setLoading(false);
      setStage('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create New Project"
        className="glass-panel w-full max-w-2xl rounded-2xl border shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">New Project</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Extract structured requirements from client notes, PDF, or DOCX documents into an isolated graph.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="np-name" className="block text-xs font-medium text-slate-300">
                Project Name
              </label>
              <input
                id="np-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., TeleHealth Booking Platform"
                className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#4F7CFF] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="np-desc" className="block text-xs font-medium text-slate-300">
                Short Description
              </label>
              <input
                id="np-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief one-line scope summary"
                className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#4F7CFF] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">
              Project Scope
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Project scope">
              {(Object.keys(PROJECT_SCOPE_LABELS) as ProjectScope[]).map((s) => {
                const active = scope === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScope(s)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-[#4F7CFF] bg-[#4F7CFF]/20 text-white'
                        : 'border-slate-700/80 bg-slate-900/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                    }`}
                  >
                    {PROJECT_SCOPE_LABELS[s]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="np-idea" className="block text-xs font-medium text-slate-300">
              Client Idea / Unstructured Requirements
            </label>
            <textarea
              id="np-idea"
              rows={5}
              value={clientIdea}
              onChange={(e) => setClientIdea(e.target.value)}
              placeholder="Paste meeting notes, emails, or client requirements here..."
              className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-[#4F7CFF] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">Source Documents (PDF, DOCX, TXT)</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md"
                multiple
                className="hidden"
                onChange={(e) => handleFilePick(e.target.files)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
              >
                <FileUp className="h-3.5 w-3.5" />
                <span>Upload Files</span>
              </button>
            </div>

            {files.length > 0 && (
              <div className="mt-2 space-y-1">
                {files.map((f, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-1.5 text-xs text-slate-300"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                      <span className="truncate">{f.name}</span>
                      <span className="text-[10.5px] text-slate-500 tabular-nums">
                        {(f.size / 1024).toFixed(1)} KB
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove ${f.name}`}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          {loading && (
            <div className="flex items-center gap-2 rounded-lg border border-[#4F7CFF]/30 bg-[#4F7CFF]/10 px-3 py-2 text-xs text-[#9AB8FF]">
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              <span>{stage}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800/80 px-5 py-3.5">
          <button
            type="button"
            disabled={loading}
            onClick={handleCreateBlank}
            className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40"
          >
            Create Blank Workspace
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleExtract}
              className="flex items-center gap-1.5 rounded-lg bg-[#4F7CFF] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#648CFF] disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span>Extract Specification Graph</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
