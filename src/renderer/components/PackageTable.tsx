import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowUpCircle,
  Check,
  Copy,
  ExternalLink,
  History,
  RotateCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { InstalledPackage } from '../../shared/types';

type SortField = 'name' | 'version' | 'latestVersion' | 'updateStatus' | 'location';
type SortDir = 'asc' | 'desc';
type PackageFilter = 'all' | 'outdated' | 'up-to-date' | 'selected';

interface PackageTableProps {
  packages: InstalledPackage[];
  selectedNames: Set<string>;
  isLoading: boolean;
  isBusy: boolean;
  onToggleSelect: (name: string) => void;
  onToggleSelectAll: (visibleNames: string[]) => void;
  onUpgradeOne: (pkg: InstalledPackage) => void;
  onUninstallOne: (pkg: InstalledPackage) => void;
  onReinstallOne: (pkg: InstalledPackage) => void;
  onSelectVersion: (pkg: InstalledPackage) => void;
  onOpenHomepage: (url: string) => void;
}

export function PackageTable({
  packages,
  selectedNames,
  isLoading,
  isBusy,
  onToggleSelect,
  onToggleSelectAll,
  onUpgradeOne,
  onUninstallOne,
  onReinstallOne,
  onSelectVersion,
  onOpenHomepage,
}: PackageTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<PackageFilter>('all');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [copiedPkg, setCopiedPkg] = useState<string | null>(null);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = packages.filter((pkg) => {
      if (filter === 'outdated' && pkg.updateStatus !== 'outdated') return false;
      if (filter === 'up-to-date' && pkg.updateStatus !== 'up-to-date') return false;
      if (filter === 'selected' && !selectedNames.has(pkg.name)) return false;

      if (!q) return true;
      return (
        pkg.name.toLowerCase().includes(q) ||
        pkg.summary.toLowerCase().includes(q) ||
        pkg.location.toLowerCase().includes(q) ||
        pkg.version.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'name':
          cmp = a.name.localeCompare(b.name);
          break;
        case 'version':
          cmp = a.version.localeCompare(b.version);
          break;
        case 'latestVersion':
          cmp = (a.latestVersion ?? '').localeCompare(b.latestVersion ?? '');
          break;
        case 'updateStatus':
          cmp = a.updateStatus.localeCompare(b.updateStatus);
          break;
        case 'location':
          cmp = a.location.localeCompare(b.location);
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [packages, searchQuery, filter, sortField, sortDir, selectedNames]);

  const visibleNames = useMemo(() => filteredAndSorted.map((p) => p.name), [filteredAndSorted]);
  const allVisibleSelected =
    visibleNames.length > 0 && visibleNames.every((name) => selectedNames.has(name));

  const outdatedCount = useMemo(
    () => packages.filter((p) => p.updateStatus === 'outdated').length,
    [packages]
  );

  const handleCopyName = async (pkgName: string) => {
    await navigator.clipboard.writeText(pkgName);
    setCopiedPkg(pkgName);
    setTimeout(() => setCopiedPkg(null), 1500);
  };

  const renderStatusBadge = (pkg: InstalledPackage) => {
    switch (pkg.updateStatus) {
      case 'outdated':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            Update available
          </span>
        );
      case 'up-to-date':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            Up to date
          </span>
        );
      case 'error':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30">
            Check failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400">
            Not checked
          </span>
        );
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-zinc-950">
      {/* Search & filter bar */}
      <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-red-200/60 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-900/50">
        <div className="relative w-64 sm:w-80">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search packages by name, summary, path..."
            className="w-full pl-8 pr-3 py-1 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-red-500/40 focus:border-red-500/50"
          />
        </div>

        <div className="flex items-center gap-2 text-xs">
          <div className="inline-flex rounded-lg p-0.5 bg-red-100/70 dark:bg-zinc-900 border border-red-200/50 dark:border-zinc-800">
            {(
              [
                ['all', `All (${packages.length})`],
                ['outdated', `Outdated (${outdatedCount})`],
                ['up-to-date', 'Up to date'],
                ['selected', `Selected (${selectedNames.size})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  filter === key
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-rose-50/90 dark:bg-zinc-900/95 backdrop-blur border-b border-red-200/60 dark:border-zinc-800 text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <tr>
              <th className="w-9 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={() => onToggleSelectAll(visibleNames)}
                  aria-label="Select all visible packages"
                  className="rounded border-zinc-300 dark:border-zinc-600 accent-red-600 cursor-pointer"
                />
              </th>
              <th className="px-3 py-2.5">
                <button
                  onClick={() => toggleSort('name')}
                  className="inline-flex items-center gap-1 font-semibold hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  Package
                  <ArrowDownUp className="w-3 h-3 opacity-60" />
                </button>
              </th>
              <th className="px-3 py-2.5">
                <button
                  onClick={() => toggleSort('version')}
                  className="inline-flex items-center gap-1 font-semibold hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  Installed
                  <ArrowDownUp className="w-3 h-3 opacity-60" />
                </button>
              </th>
              <th className="px-3 py-2.5">
                <button
                  onClick={() => toggleSort('latestVersion')}
                  className="inline-flex items-center gap-1 font-semibold hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  Latest
                  <ArrowDownUp className="w-3 h-3 opacity-60" />
                </button>
              </th>
              <th className="px-3 py-2.5">
                <button
                  onClick={() => toggleSort('updateStatus')}
                  className="inline-flex items-center gap-1 font-semibold hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  Status
                  <ArrowDownUp className="w-3 h-3 opacity-60" />
                </button>
              </th>
              <th className="px-3 py-2.5 hidden xl:table-cell">
                <button
                  onClick={() => toggleSort('location')}
                  className="inline-flex items-center gap-1 font-semibold hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  Location
                  <ArrowDownUp className="w-3 h-3 opacity-60" />
                </button>
              </th>
              <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
            {isLoading && packages.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-16 text-center text-zinc-500 dark:text-zinc-400">
                  Loading installed packages...
                </td>
              </tr>
            ) : filteredAndSorted.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-16 text-center text-zinc-500 dark:text-zinc-400">
                  {packages.length === 0
                    ? 'No packages found in this environment.'
                    : 'No packages match your current search or filter.'}
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((pkg) => {
                const isSelected = selectedNames.has(pkg.name);
                return (
                  <tr
                    key={pkg.name}
                    className={`group transition-colors ${
                      isSelected
                        ? 'bg-red-500/8 dark:bg-red-950/30'
                        : 'hover:bg-rose-50/50 dark:hover:bg-zinc-900/70'
                    }`}
                  >
                    <td className="px-3 py-2.5 align-top">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelect(pkg.name)}
                        aria-label={`Select ${pkg.name}`}
                        className="mt-0.5 rounded border-zinc-300 dark:border-zinc-600 accent-red-600 cursor-pointer"
                      />
                    </td>

                    <td className="px-3 py-2.5 max-w-[320px]">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {pkg.name}
                        </span>
                        {pkg.homePage && (
                          <button
                            onClick={() => onOpenHomepage(pkg.homePage!)}
                            title={`Open homepage: ${pkg.homePage}`}
                            className="text-zinc-400 hover:text-red-500 transition-colors cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          onClick={() => handleCopyName(pkg.name)}
                          title="Copy package name"
                          className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-red-600 dark:hover:text-red-400 transition-opacity cursor-pointer"
                        >
                          {copiedPkg === pkg.name ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                      {pkg.summary && (
                        <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                          {pkg.summary}
                        </p>
                      )}
                    </td>

                    <td className="px-3 py-2.5 font-mono text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                      {pkg.version}
                    </td>

                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                      {pkg.latestVersion ? (
                        <span
                          className={
                            pkg.updateStatus === 'outdated'
                              ? 'text-amber-600 dark:text-amber-300 font-semibold'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }
                        >
                          {pkg.latestVersion}
                        </span>
                      ) : (
                        <span className="text-zinc-400 dark:text-zinc-600">—</span>
                      )}
                    </td>

                    <td className="px-3 py-2.5 whitespace-nowrap">{renderStatusBadge(pkg)}</td>

                    <td
                      className="px-3 py-2.5 hidden xl:table-cell max-w-[240px] font-mono text-[11px] text-zinc-500 dark:text-zinc-400 truncate"
                      title={pkg.location}
                    >
                      {pkg.location || '—'}
                    </td>

                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {pkg.updateStatus === 'outdated' && (
                          <button
                            onClick={() => onUpgradeOne(pkg)}
                            disabled={isBusy}
                            title={`Upgrade ${pkg.name} to ${pkg.latestVersion}`}
                            className="p-1.5 rounded-md text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => onSelectVersion(pkg)}
                          disabled={isBusy}
                          title="Downgrade / Select specific version"
                          className="p-1.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-40 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onReinstallOne(pkg)}
                          disabled={isBusy}
                          title={`Reinstall ${pkg.name}==${pkg.version}`}
                          className="p-1.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-40 cursor-pointer"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onUninstallOne(pkg)}
                          disabled={isBusy}
                          title={`Uninstall ${pkg.name}`}
                          className="p-1.5 rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
