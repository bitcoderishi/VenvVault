import { useState } from 'react';
import { FileUp, FolderOpen, ShieldAlert, X } from 'lucide-react';
import type { PythonEnvironment } from '../../../shared/types';

interface ImportRequirementsModalProps {
  env: PythonEnvironment;
  onClose: () => void;
  onInstallRequirements: (filePath: string) => void;
}

export function ImportRequirementsModal({
  env,
  onClose,
  onInstallRequirements,
}: ImportRequirementsModalProps) {
  const [filePath, setFilePath] = useState('');
  const [content, setContent] = useState('');

  const handlePickFile = async () => {
    const picked = await window.venvVault.pickRequirementsFile();
    if (picked) {
      setFilePath(picked.filePath);
      setContent(picked.content);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-red-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden text-xs">
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-red-200/60 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <FileUp className="w-4 h-4 text-red-500" />
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Import & Install requirements.txt
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {env.isProtected && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>
                You are installing into a <strong>Global/System Python</strong> environment ({env.name}). Consider using a virtual environment instead.
              </span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={filePath}
              placeholder="Choose a requirements.txt file..."
              className="flex-1 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 font-mono text-zinc-800 dark:text-zinc-200"
            />
            <button
              onClick={handlePickFile}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Browse
            </button>
          </div>

          {content && (
            <div>
              <div className="text-[11px] font-semibold text-zinc-500 mb-1">Preview</div>
              <pre className="max-h-52 overflow-y-auto p-3 rounded-xl border border-red-200/60 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 font-mono text-[11px] text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
                {content}
              </pre>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-red-200/60 dark:border-zinc-800 flex justify-end gap-2 bg-rose-50/40 dark:bg-zinc-900/80">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onInstallRequirements(filePath);
              onClose();
            }}
            disabled={!filePath}
            className="px-4 py-1.5 rounded-lg font-medium bg-red-600 hover:bg-red-500 text-white disabled:opacity-45 cursor-pointer"
          >
            Install into {env.name}
          </button>
        </div>
      </div>
    </div>
  );
}
