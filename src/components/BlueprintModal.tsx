import { useMemo } from 'react';
import { Download, FileJson, Printer, X } from 'lucide-react';
import { generateBlueprintMarkdown } from '../utils/graphEngine';
import type { ProjectRecord } from '../types';

interface BlueprintModalProps {
  project: ProjectRecord;
  onClose: () => void;
}

export function BlueprintModal({ project, onClose }: BlueprintModalProps) {
  const markdown = useMemo(() => generateBlueprintMarkdown(project), [project]);

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Project Blueprint Generator"
        className="glass-panel flex max-h-[88vh] w-full max-w-4xl flex-col rounded-2xl border shadow-2xl"
      >
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Software Blueprint Generator
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              16-section specification generated directly from {project.name} (v{project.currentVersion}).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => downloadFile(`${slug}-blueprint-v${project.currentVersion}.md`, markdown, 'text/markdown')}
              className="flex items-center gap-1.5 rounded-lg bg-[#4F7CFF] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#648CFF]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Markdown</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  `${slug}-spec-v${project.currentVersion}.json`,
                  JSON.stringify(project, null, 2),
                  'application/json',
                )
              }
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <FileJson className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close blueprint modal"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="print-blueprint flex-1 overflow-y-auto bg-slate-950/70 px-6 py-5">
          <pre className="whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed text-slate-200 print:text-slate-900">
            {markdown}
          </pre>
        </div>
      </div>
    </div>
  );
}
