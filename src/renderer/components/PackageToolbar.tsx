import { useState } from 'react';
import {
  ArrowUpCircle,
  Download,
  FileUp,
  FolderOpen,
  Globe,
  Info,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import type { PythonEnvironment } from '../../shared/types';
import { getEnvTypeMeta } from '../utils/formatters';

interface PackageToolbarProps {
  env: PythonEnvironment;
  selectedCount: number;
  outdatedCount: number;
  isBusy: boolean;
  isLoadingPackages: boolean;
  onInstallSpec: (spec: string) => void;
  onOpenPyPiSearch: () => void;
  onUpgradeSelected: () => void;
  onUpgradeAllOutdated: () => void;
  onUninstallSelected: () => void;
  onRefreshPackages: () => void;
  onOpenDetails: () => void;
  onOpenFolder: () => void;
  onOpenExport: () => void;
  onOpenImport: () => void;
  onRequestDeleteEnv: () => void;
}

export function PackageToolbar({
  env,
  selectedCount,
  outdatedCount,
  isBusy,
  isLoadingPackages,
  onInstallSpec,
  onOpenPyPiSearch,
  onUpgradeSelected,
  onUpgradeAllOutdated,
  onUninstallSelected,
  onRefreshPackages,
  onOpenDetails,
  onOpenFolder,
  onOpenExport,
  onOpenImport,
  onRequestDeleteEnv,
}: PackageToolbarProps) {
  const [specInput, setSpecInput] = useState('');
  const typeMeta = getEnvTypeMeta(env.type);
  const disabledOps = env.health === 'broken' || env.health === 'no-pip' || isBusy;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = specInput.trim();
    if (!trimmed || disabledOps) return;
    onInstallSpec(trimmed);
    setSpecInput('');
  };

  return (
    <div className="px-4 pt-3.5 pb-3 border-b border-red-200/70 dark:border-zinc-800 space-y-3 bg-white dark:bg-zinc-950">
      {/* Environment header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
              {env.name}
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${typeMeta.badgeClass}`}
            >
              {typeMeta.label}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200/60 dark:border-red-900/50 text-[11px] font-mono">
              Python {env.pythonVersion}
            </span>
            {env.pipVersion && (
              <span className="px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 text-[11px] font-mono">
                pip {env.pipVersion}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
            {env.executablePath}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={onOpenDetails}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/70 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-red-500" />
            Details
          </button>

          <button
            onClick={onOpenFolder}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/70 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
            title="Open environment folder in native file explorer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Folder
          </button>

          <button
            onClick={onOpenImport}
            disabled={disabledOps}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/70 dark:hover:bg-red-950/30 disabled:opacity-45 cursor-pointer"
            title="Install packages from a requirements.txt file"
          >
            <FileUp className="w-3.5 h-3.5" />
            Import
          </button>

          <button
            onClick={onOpenExport}
            disabled={env.health === 'broken'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/70 dark:hover:bg-red-950/30 disabled:opacity-45 cursor-pointer"
            title="Export packages to requirements.txt, requirements.lock, JSON, or CSV"
          >
            <Upload className="w-3.5 h-3.5" />
            Export
          </button>

          <button
            onClick={onRequestDeleteEnv}
            disabled={env.isProtected || isBusy}
            title={
              env.isProtected
                ? 'Global, system, and user base Python installations cannot be deleted here'
                : 'Delete this virtual environment'
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/15 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Env
          </button>
        </div>
      </div>

      {/* Warning banner for global/system or broken environments */}
      {env.isProtected && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
          <span>
            <strong>Global / System Python:</strong> Modifying packages here affects your system-wide interpreter. VenvVault will ask for confirmation before making changes.
          </span>
        </div>
      )}

      {env.health !== 'healthy' && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-800 dark:text-red-200">
          <ShieldAlert className="w-4 h-4 text-red-500 shrink-0" />
          <span>{env.healthMessage}</span>
        </div>
      )}

      {/* Package install + bulk action row */}
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={handleSubmit} className="flex-1 min-w-[260px] flex items-center gap-2">
          <div className="relative flex-1">
            <Download className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={specInput}
              onChange={(e) => setSpecInput(e.target.value)}
              disabled={disabledOps}
              placeholder="Install pip spec (e.g. requests, django==5.1.2, pandas>=2.0, git+https://...)"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-500/40 focus:border-red-500/50 disabled:opacity-50"
            />
          </div>
          <button
            type="submit"
            disabled={!specInput.trim() || disabledOps}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-500 text-white shadow-xs shadow-red-600/25 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Install
          </button>
        </form>

        <button
          onClick={onOpenPyPiSearch}
          disabled={disabledOps}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/70 dark:hover:bg-red-950/30 disabled:opacity-45 cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5 text-red-500" />
          Search PyPI
        </button>

        {selectedCount > 0 && (
          <>
            <button
              onClick={onUpgradeSelected}
              disabled={disabledOps}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-45 cursor-pointer"
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              Upgrade ({selectedCount})
            </button>
            <button
              onClick={onUninstallSelected}
              disabled={disabledOps}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-500 text-white disabled:opacity-45 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Uninstall ({selectedCount})
            </button>
          </>
        )}

        {outdatedCount > 0 && (
          <button
            onClick={onUpgradeAllOutdated}
            disabled={disabledOps}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-amber-500 hover:bg-amber-400 text-zinc-950 disabled:opacity-45 cursor-pointer"
          >
            <ArrowUpCircle className="w-3.5 h-3.5" />
            Upgrade All ({outdatedCount})
          </button>
        )}

        <button
          onClick={onRefreshPackages}
          disabled={isLoadingPackages || env.health === 'broken'}
          className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/70 dark:hover:bg-red-950/30 disabled:opacity-45 cursor-pointer"
          title="Refresh installed packages"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPackages ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </div>
  );
}
