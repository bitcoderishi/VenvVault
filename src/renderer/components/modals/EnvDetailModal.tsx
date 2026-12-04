import { useEffect, useState } from 'react';
import { FolderOpen, HardDrive, Package, X } from 'lucide-react';
import type { InstalledPackage, PythonEnvironment } from '../../../shared/types';
import { formatBytes, getEnvTypeMeta } from '../../utils/formatters';

interface EnvDetailModalProps {
  env: PythonEnvironment | null;
  packages: InstalledPackage[];
  onClose: () => void;
  onOpenFolder: () => void;
  onDiskUsageUpdated: (envId: string, bytes: number | null) => void;
}

export function EnvDetailModal({
  env,
  packages,
  onClose,
  onOpenFolder,
  onDiskUsageUpdated,
}: EnvDetailModalProps) {
  const [diskBytes, setDiskBytes] = useState<number | null>(env?.diskUsageBytes ?? null);

  useEffect(() => {
    if (!env) return;
    setDiskBytes(env.diskUsageBytes);
    if (env.diskUsageBytes === null) {
      let cancelled = false;
      window.venvVault.computeDiskUsage(env.id).then((bytes) => {
        if (!cancelled) {
          setDiskBytes(bytes);
          onDiskUsageUpdated(env.id, bytes);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [env, onDiskUsageUpdated]);

  if (!env) return null;

  const outdatedCount = packages.filter((p) => p.updateStatus === 'outdated').length;
  const upToDateCount = packages.filter((p) => p.updateStatus === 'up-to-date').length;
  const uncheckedCount = packages.filter((p) => p.updateStatus === 'unknown').length;
  const typeMeta = getEnvTypeMeta(env.type);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-red-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between border-b border-red-200/60 dark:border-zinc-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
              {env.name}
            </h3>
            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${typeMeta.badgeClass}`}>
              {typeMeta.label}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* Stat cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-rose-50/40 dark:bg-zinc-950 border border-red-200/60 dark:border-zinc-800">
              <div className="text-[11px] text-zinc-500">Python Version</div>
              <div className="mt-1 text-sm font-bold font-mono text-zinc-900 dark:text-zinc-100">
                {env.pythonVersion}
              </div>
              <div className="text-[10px] text-zinc-400">{env.architecture}</div>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/40 dark:bg-zinc-950 border border-red-200/60 dark:border-zinc-800">
              <div className="text-[11px] text-zinc-500">pip Version</div>
              <div className="mt-1 text-sm font-bold font-mono text-zinc-900 dark:text-zinc-100">
                {env.pipVersion ?? 'Not installed'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/40 dark:bg-zinc-950 border border-red-200/60 dark:border-zinc-800">
              <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                <HardDrive className="w-3 h-3 text-red-500" /> Disk Usage
              </div>
              <div className="mt-1 text-sm font-bold font-mono text-zinc-900 dark:text-zinc-100">
                {formatBytes(diskBytes)}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/40 dark:bg-zinc-950 border border-red-200/60 dark:border-zinc-800">
              <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                <Package className="w-3 h-3 text-red-500" /> Packages
              </div>
              <div className="mt-1 text-sm font-bold font-mono text-zinc-900 dark:text-zinc-100">
                {packages.length || env.packageCount}
              </div>
              <div className="text-[10px] text-zinc-400">
                {outdatedCount} outdated • {upToDateCount} current
                {uncheckedCount > 0 ? ` • ${uncheckedCount} unchecked` : ''}
              </div>
            </div>
          </div>

          {/* Paths & metadata */}
          <div className="space-y-2.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Environment Paths & Metadata
            </h4>
            <div className="rounded-xl border border-red-200/60 dark:border-zinc-800 divide-y divide-red-200/50 dark:divide-zinc-800 bg-rose-50/30 dark:bg-zinc-950/70">
              {(
                [
                  ['Interpreter Path', env.executablePath],
                  ['Environment Root', env.rootPath],
                  ['Base Prefix', env.basePrefix ?? '—'],
                  ['Site-Packages', env.sitePackagesPath ?? '—'],
                  ['Discovered Via', env.discoveredFrom],
                  ['Last Update Check', env.lastUpdateCheck ? new Date(env.lastUpdateCheck).toLocaleString() : 'Never'],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
                  <span className="w-36 shrink-0 text-zinc-500 dark:text-zinc-400 font-medium">
                    {label}
                  </span>
                  <span className="font-mono text-zinc-800 dark:text-zinc-200 break-all">
                    {value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* pyvenv.cfg if present */}
          {env.pyvenvCfg && Object.keys(env.pyvenvCfg).length > 0 && (
            <div className="space-y-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                pyvenv.cfg
              </h4>
              <div className="rounded-xl border border-red-200/60 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 p-3 font-mono text-[11px] space-y-1">
                {Object.entries(env.pyvenvCfg).map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <span className="text-red-600 dark:text-red-400">{k}</span>
                    <span className="text-zinc-400">=</span>
                    <span className="text-zinc-700 dark:text-zinc-300 break-all">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-red-200/60 dark:border-zinc-800 flex items-center justify-end gap-2 bg-rose-50/40 dark:bg-zinc-900/80">
          <button
            onClick={onOpenFolder}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Open in File Explorer
          </button>
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-500 text-white cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
