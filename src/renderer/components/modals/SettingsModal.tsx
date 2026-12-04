import { useState } from 'react';
import { FolderPlus, Settings, Trash2, X } from 'lucide-react';
import type { AppSettings } from '../../../shared/types';

interface SettingsModalProps {
  settings: AppSettings;
  onClose: () => void;
  onSave: (partial: Partial<AppSettings>, rescanAfter: boolean) => void;
}

export function SettingsModal({ settings, onClose, onSave }: SettingsModalProps) {
  const [folders, setFolders] = useState<string[]>(settings.customScanFolders);
  const [defaultVenvFolder, setDefaultVenvFolder] = useState(settings.defaultVenvFolder);
  const [scanCommon, setScanCommon] = useState(settings.scanCommonProjectFolders);
  const [maxDepth, setMaxDepth] = useState(settings.maxScanDepth);

  const handleAddFolder = async () => {
    const picked = await window.venvVault.pickFolder('Select Folder to Scan for Virtual Environments');
    if (picked && !folders.includes(picked)) {
      setFolders((prev) => [...prev, picked]);
    }
  };

  const handlePickDefaultVenv = async () => {
    const picked = await window.venvVault.pickFolder('Select Default Folder for New Virtual Environments');
    if (picked) setDefaultVenvFolder(picked);
  };

  const handleSave = (rescanAfter: boolean) => {
    onSave(
      {
        customScanFolders: folders,
        defaultVenvFolder,
        scanCommonProjectFolders: scanCommon,
        maxScanDepth: maxDepth,
      },
      rescanAfter
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-red-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden text-xs">
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-red-200/60 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-red-500" />
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Discovery & Folder Settings
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[72vh] overflow-y-auto">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold text-zinc-700 dark:text-zinc-200">
                Custom Scan Folders
              </label>
              <button
                type="button"
                onClick={handleAddFolder}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-500 text-white font-medium cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Add Folder
              </button>
            </div>
            <div className="rounded-xl border border-red-200/60 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 divide-y divide-red-200/50 dark:divide-zinc-800">
              {folders.length === 0 ? (
                <div className="p-3 text-zinc-400 text-center">
                  No custom folders added. Click &ldquo;Add Folder&rdquo; to include project directories.
                </div>
              ) : (
                folders.map((folder) => (
                  <div key={folder} className="px-3 py-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-zinc-700 dark:text-zinc-300 truncate">
                      {folder}
                    </span>
                    <button
                      onClick={() => setFolders((prev) => prev.filter((f) => f !== folder))}
                      className="p-1 rounded text-red-500 hover:bg-red-500/10 cursor-pointer"
                      title="Remove folder"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1 text-zinc-700 dark:text-zinc-200">
              Default Parent Folder for New Venvs
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={defaultVenvFolder}
                onChange={(e) => setDefaultVenvFolder(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 font-mono"
              />
              <button
                type="button"
                onClick={handlePickDefaultVenv}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Browse
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <label className="flex items-center gap-2 cursor-pointer text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={scanCommon}
                onChange={(e) => setScanCommon(e.target.checked)}
                className="accent-red-600"
              />
              Scan common project folders (Projects, repos, dev, workspace)
            </label>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-zinc-500">Depth:</span>
              <select
                value={maxDepth}
                onChange={(e) => setMaxDepth(Number(e.target.value))}
                className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950"
              >
                {[1, 2, 3, 4, 5].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-red-200/60 dark:border-zinc-800 flex justify-end gap-2 bg-rose-50/40 dark:bg-zinc-900/80">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={() => handleSave(true)}
            className="px-4 py-1.5 rounded-lg font-medium bg-red-600 hover:bg-red-500 text-white cursor-pointer"
          >
            Save & Rescan
          </button>
        </div>
      </div>
    </div>
  );
}
