import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  FolderPlus,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import type { PythonEnvironment } from '../../shared/types';
import { getEnvTypeMeta } from '../utils/formatters';

interface SidebarProps {
  environments: PythonEnvironment[];
  selectedEnvId: string | null;
  isScanning: boolean;
  onSelectEnv: (envId: string) => void;
  onScan: () => void;
  onAddFolder: () => void;
  onCreateEnv: () => void;
}

type EnvFilterMode = 'all' | 'virtual' | 'global';

export function Sidebar({
  environments,
  selectedEnvId,
  isScanning,
  onSelectEnv,
  onScan,
  onAddFolder,
  onCreateEnv,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<EnvFilterMode>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return environments.filter((env) => {
      if (filterMode === 'virtual' && env.isProtected) return false;
      if (filterMode === 'global' && !env.isProtected) return false;
      if (!q) return true;
      return (
        env.name.toLowerCase().includes(q) ||
        env.displayPath.toLowerCase().includes(q) ||
        env.pythonVersion.toLowerCase().includes(q) ||
        env.type.toLowerCase().includes(q)
      );
    });
  }, [environments, query, filterMode]);

  return (
    <aside className="w-76 lg:w-82 shrink-0 flex flex-col border-r border-zinc-200 dark:border-red-950/60 bg-white dark:bg-zinc-900/80 select-none">
      {/* Top controls */}
      <div className="p-3 space-y-2.5 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Environments ({environments.length})
          </span>
          <button
            onClick={onCreateEnv}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-red-600 hover:bg-red-500 text-white shadow-xs shadow-red-600/25 transition-colors cursor-pointer"
            title="Create a new Python virtual environment"
          >
            <Plus className="w-3.5 h-3.5" />
            New Venv
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter environments..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-500/40 focus:border-red-500/50"
          />
        </div>

        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-950/90 border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium">
          {(
            [
              ['all', 'All'],
              ['virtual', 'Virtual'],
              ['global', 'Global'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              onClick={() => setFilterMode(mode)}
              className={`py-1 rounded-md transition-colors cursor-pointer ${
                filterMode === mode
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Environment list */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {isScanning && environments.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            <RefreshCw className="w-5 h-5 mx-auto mb-2 animate-spin text-red-500" />
            Discovering Python environments...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            No matching environments found.
          </div>
        ) : (
          filtered.map((env) => {
            const isSelected = env.id === selectedEnvId;
            const typeMeta = getEnvTypeMeta(env.type);

            return (
              <button
                key={env.id}
                onClick={() => onSelectEnv(env.id)}
                className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-red-50/70 dark:bg-red-950/35 border-red-500/70 shadow-sm ring-1 ring-red-500/35'
                    : 'bg-transparent border-transparent hover:bg-zinc-50 dark:hover:bg-zinc-800/60 hover:border-zinc-200 dark:hover:border-red-900/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      title={
                        env.health === 'broken'
                          ? 'Broken environment'
                          : env.isActive
                            ? 'Active environment'
                            : 'Inactive'
                      }
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        env.health === 'broken'
                          ? 'bg-rose-500'
                          : env.isActive
                            ? 'bg-emerald-500 shadow-xs shadow-emerald-500/60'
                            : 'bg-zinc-300 dark:bg-zinc-600'
                      }`}
                    />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {env.name}
                    </span>
                  </div>

                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-medium ${typeMeta.badgeClass}`}
                  >
                    {typeMeta.label}
                  </span>
                </div>

                <p
                  className="mt-1 text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate"
                  title={env.displayPath}
                >
                  {env.displayPath}
                </p>

                <div className="mt-2 flex items-center justify-between gap-1.5 text-[11px]">
                  <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
                    <span className="font-mono">py {env.pythonVersion}</span>
                    <span className="text-zinc-300 dark:text-zinc-700">•</span>
                    <span className="inline-flex items-center gap-1">
                      <Package className="w-3 h-3 text-zinc-400" />
                      {env.packageCount}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {env.health === 'broken' && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-300 text-[10px] font-medium">
                        <AlertTriangle className="w-2.5 h-2.5" />
                        Broken
                      </span>
                    )}
                    {env.outdatedCount !== null && env.outdatedCount > 0 && (
                      <span
                        title={`${env.outdatedCount} package update(s) available`}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-medium"
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        {env.outdatedCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Bottom scan/folder actions */}
      <div className="p-2.5 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-2 gap-2">
        <button
          onClick={onAddFolder}
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/70 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
          title="Add a project or virtualenv folder to scan"
        >
          <FolderPlus className="w-3.5 h-3.5 text-red-500" />
          Add Folder
        </button>

        <button
          onClick={onScan}
          disabled={isScanning}
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/70 dark:hover:bg-red-950/30 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          Scan
        </button>
      </div>
    </aside>
  );
}
