import { useState } from 'react';
import { Download, ExternalLink, Globe, Loader2, Search, X } from 'lucide-react';
import type { PyPiSearchResult } from '../../../shared/types';

interface PyPiSearchModalProps {
  envName: string;
  onClose: () => void;
  onInstallSpec: (spec: string) => void;
  onOpenExternal: (url: string) => void;
}

export function PyPiSearchModal({
  envName,
  onClose,
  onInstallSpec,
  onOpenExternal,
}: PyPiSearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PyPiSearchResult[]>([]);
  const [selectedPkg, setSelectedPkg] = useState<PyPiSearchResult | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<string>('');
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;

    setIsSearching(true);
    setError(null);
    setSelectedPkg(null);

    const res = await window.venvVault.searchPyPi(q);
    setIsSearching(false);
    if (res.error && res.results.length === 0) {
      setError(res.error);
      setResults([]);
      return;
    }

    setResults(res.results);
    if (res.results.length > 0) {
      setSelectedPkg(res.results[0]);
      setSelectedVersion(res.results[0].version);
    } else {
      setError(`No matching packages found on PyPI for "${q}".`);
    }
  };

  const handleInstall = () => {
    if (!selectedPkg) return;
    const spec =
      selectedVersion && selectedVersion !== selectedPkg.version
        ? `${selectedPkg.name}==${selectedVersion}`
        : selectedPkg.name;
    onInstallSpec(spec);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl rounded-2xl border border-red-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-red-200/60 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-red-500" />
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Search PyPI & Install into <span className="text-red-600 dark:text-red-400">{envName}</span>
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSearch} className="p-4 border-b border-red-200/60 dark:border-zinc-800 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search PyPI package name or keyword (e.g. requests, fastapi, polars)..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-red-500/40"
            />
          </div>
          <button
            type="submit"
            disabled={!query.trim() || isSearching}
            className="px-4 py-2 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-500 text-white disabled:opacity-45 cursor-pointer"
          >
            {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
          </button>
        </form>

        <div className="flex-1 min-h-0 flex divide-x divide-red-200/60 dark:divide-zinc-800">
          {/* Result list */}
          <div className="w-1/2 overflow-y-auto p-2 space-y-1">
            {isSearching ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin text-red-500" />
                Querying PyPI...
              </div>
            ) : error ? (
              <div className="p-6 text-center text-xs text-red-500">{error}</div>
            ) : results.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">
                Enter a package name or keyword above to search PyPI.
              </div>
            ) : (
              results.map((item) => {
                const active = selectedPkg?.name === item.name;
                return (
                  <button
                    key={item.name}
                    onClick={() => {
                      setSelectedPkg(item);
                      setSelectedVersion(item.version);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-red-500/10 border-red-500/50'
                        : 'border-transparent hover:bg-rose-50/60 dark:hover:bg-zinc-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {item.name}
                      </span>
                      <span className="text-[11px] font-mono text-red-600 dark:text-red-400">
                        {item.version}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2">
                      {item.summary || 'No description provided.'}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Package detail pane */}
          <div className="w-1/2 p-4 overflow-y-auto text-xs flex flex-col justify-between">
            {selectedPkg ? (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                      {selectedPkg.name}
                    </h4>
                    {selectedPkg.homePage && (
                      <button
                        onClick={() => onOpenExternal(selectedPkg.homePage!)}
                        className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        Homepage <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {selectedPkg.summary || 'No summary available.'}
                  </p>
                </div>

                <div className="space-y-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 bg-rose-50/30 dark:bg-zinc-950 p-3 rounded-xl border border-red-200/60 dark:border-zinc-800">
                  <div>
                    <strong>Latest Version:</strong>{' '}
                    <span className="font-mono text-zinc-800 dark:text-zinc-200">
                      {selectedPkg.version}
                    </span>
                  </div>
                  {selectedPkg.requiresPython && (
                    <div>
                      <strong>Requires Python:</strong>{' '}
                      <span className="font-mono">{selectedPkg.requiresPython}</span>
                    </div>
                  )}
                  {selectedPkg.author && (
                    <div>
                      <strong>Author:</strong> {selectedPkg.author}
                    </div>
                  )}
                  {selectedPkg.license && (
                    <div>
                      <strong>License:</strong> {selectedPkg.license}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                    Select Version to Install
                  </label>
                  <select
                    value={selectedVersion}
                    onChange={(e) => setSelectedVersion(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-mono text-xs"
                  >
                    {selectedPkg.versions.map((ver) => (
                      <option key={ver} value={ver}>
                        {ver} {ver === selectedPkg.version ? '(latest)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="text-zinc-400 text-center my-auto">
                Select a package to inspect details and choose a version.
              </div>
            )}

            <div className="pt-4 mt-4 border-t border-red-200/60 dark:border-zinc-800 flex justify-end gap-2">
              <button
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg text-xs border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleInstall}
                disabled={!selectedPkg}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-500 text-white disabled:opacity-45 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Install {selectedPkg ? `${selectedPkg.name}==${selectedVersion}` : ''}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
