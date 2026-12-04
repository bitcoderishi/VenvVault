import { useMemo, useState } from 'react';
import { FolderOpen, PlusCircle, X } from 'lucide-react';
import type { CreateVenvOptions, PythonEnvironment } from '../../../shared/types';

interface CreateVenvModalProps {
  environments: PythonEnvironment[];
  defaultParentDir: string;
  onClose: () => void;
  onCreate: (options: CreateVenvOptions) => void;
}

export function CreateVenvModal({
  environments,
  defaultParentDir,
  onClose,
  onCreate,
}: CreateVenvModalProps) {
  const interpreters = useMemo(() => {
    const healthy = environments.filter((e) => e.health !== 'broken');
    // Prioritize global/user/pyenv base interpreters first
    return [...healthy].sort((a, b) => {
      if (a.isProtected !== b.isProtected) return a.isProtected ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [environments]);

  const [basePython, setBasePython] = useState<string>(
    interpreters[0]?.executablePath ?? ''
  );
  const [name, setName] = useState('.venv');
  const [parentDir, setParentDir] = useState(defaultParentDir);
  const [upgradePip, setUpgradePip] = useState(true);
  const [initialPackages, setInitialPackages] = useState('');

  const handleBrowse = async () => {
    const picked = await window.venvVault.pickFolder('Select Parent Folder for Virtual Environment');
    if (picked) setParentDir(picked);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!basePython || !name.trim() || !parentDir.trim()) return;
    onCreate({
      basePythonExecutable: basePython,
      targetParentDir: parentDir.trim(),
      name: name.trim(),
      upgradePip,
      initialPackages: initialPackages
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl border border-red-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden text-xs"
      >
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-red-200/60 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <PlusCircle className="w-4 h-4 text-red-500" />
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Create New Virtual Environment
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block font-semibold mb-1 text-zinc-700 dark:text-zinc-200">
              Base Python Interpreter
            </label>
            {interpreters.length === 0 ? (
              <div className="p-3 rounded-lg bg-red-500/10 text-red-500">
                No healthy Python interpreter discovered. Install Python first and rescan.
              </div>
            ) : (
              <select
                value={basePython}
                onChange={(e) => setBasePython(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100"
              >
                {interpreters.map((interp) => (
                  <option key={interp.id} value={interp.executablePath}>
                    {interp.name} (Python {interp.pythonVersion}) — {interp.executablePath}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block font-semibold mb-1 text-zinc-700 dark:text-zinc-200">
              Environment Folder Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder=".venv or my-project-env"
              required
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 font-mono text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1 text-zinc-700 dark:text-zinc-200">
              Parent Directory
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={parentDir}
                onChange={(e) => setParentDir(e.target.value)}
                required
                className="flex-1 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 font-mono text-zinc-900 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={handleBrowse}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Browse
              </button>
            </div>
            {parentDir && name && (
              <p className="mt-1 text-[11px] font-mono text-zinc-500">
                Target path: {parentDir}
                {parentDir.endsWith('\\') || parentDir.endsWith('/') ? '' : '/'}
                {name}
              </p>
            )}
          </div>

          <div>
            <label className="block font-semibold mb-1 text-zinc-700 dark:text-zinc-200">
              Initial Packages (optional)
            </label>
            <input
              type="text"
              value={initialPackages}
              onChange={(e) => setInitialPackages(e.target.value)}
              placeholder="e.g. requests pytest rich"
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 font-mono text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={upgradePip}
              onChange={(e) => setUpgradePip(e.target.checked)}
              className="accent-red-600"
            />
            Upgrade <code className="font-mono">pip</code> automatically after creation
          </label>
        </div>

        <div className="px-5 py-3 border-t border-red-200/60 dark:border-zinc-800 flex justify-end gap-2 bg-rose-50/40 dark:bg-zinc-900/80">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!basePython || !name.trim() || !parentDir.trim()}
            className="px-4 py-1.5 rounded-lg font-medium bg-red-600 hover:bg-red-500 text-white disabled:opacity-45 cursor-pointer"
          >
            Create Environment
          </button>
        </div>
      </form>
    </div>
  );
}
