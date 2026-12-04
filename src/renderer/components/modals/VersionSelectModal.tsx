import { useEffect, useState } from 'react';
import { History, Loader2, X } from 'lucide-react';
import type { InstalledPackage, PyPiSearchResult } from '../../../shared/types';

interface VersionSelectModalProps {
  pkg: InstalledPackage | null;
  onClose: () => void;
  onInstallVersion: (packageName: string, version: string) => void;
}

export function VersionSelectModal({
  pkg,
  onClose,
  onInstallVersion,
}: VersionSelectModalProps) {
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState<PyPiSearchResult | null>(null);
  const [chosenVersion, setChosenVersion] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pkg) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setInfo(null);
    setChosenVersion(pkg.version);

    window.venvVault.getPyPiPackageInfo(pkg.name).then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (res.info) {
        setInfo(res.info);
        setChosenVersion(res.info.versions[0] || pkg.version);
      } else {
        setError(res.error || 'Could not fetch versions from PyPI.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pkg]);

  if (!pkg) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-red-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden text-xs">
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-red-200/60 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-red-500" />
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Select Version — {pkg.name}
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
          <div className="text-zinc-600 dark:text-zinc-300">
            Currently installed:{' '}
            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
              {pkg.version}
            </span>
          </div>

          {loading ? (
            <div className="py-6 text-center text-zinc-500">
              <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin text-red-500" />
              Fetching available PyPI releases...
            </div>
          ) : error ? (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-300">
              {error}
            </div>
          ) : info ? (
            <div>
              <label className="block font-semibold mb-1.5 text-zinc-700 dark:text-zinc-200">
                Target Version ({info.versions.length} releases loaded)
              </label>
              <select
                value={chosenVersion}
                onChange={(e) => setChosenVersion(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 font-mono text-zinc-900 dark:text-zinc-100"
              >
                {info.versions.map((ver) => (
                  <option key={ver} value={ver}>
                    {ver}
                    {ver === pkg.version ? ' (installed)' : ''}
                    {ver === info.version ? ' (latest)' : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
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
              onInstallVersion(pkg.name, chosenVersion);
              onClose();
            }}
            disabled={loading || !chosenVersion || Boolean(error)}
            className="px-4 py-1.5 rounded-lg font-medium bg-red-600 hover:bg-red-500 text-white disabled:opacity-45 cursor-pointer"
          >
            Install {chosenVersion}
          </button>
        </div>
      </div>
    </div>
  );
}
