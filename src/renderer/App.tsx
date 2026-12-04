import { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, FolderPlus, Plus } from 'lucide-react';
import type {
  ActivityLogEntry,
  AppSettings,
  CreateVenvOptions,
  InstalledPackage,
  OperationEvent,
  OperationOutputChunk,
  PythonEnvironment,
} from '../shared/types';
import { BottomDrawer, type DrawerTab } from './components/BottomDrawer';
import { HeaderBar } from './components/HeaderBar';
import { OperationBanner } from './components/OperationBanner';
import { PackageTable } from './components/PackageTable';
import { PackageToolbar } from './components/PackageToolbar';
import { Sidebar } from './components/Sidebar';
import { ConfirmActionModal, type ConfirmDialogState } from './components/modals/ConfirmActionModal';
import { CreateVenvModal } from './components/modals/CreateVenvModal';
import { EnvDetailModal } from './components/modals/EnvDetailModal';
import { ExportModal } from './components/modals/ExportModal';
import { ImportRequirementsModal } from './components/modals/ImportRequirementsModal';
import { PyPiSearchModal } from './components/modals/PyPiSearchModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { VersionSelectModal } from './components/modals/VersionSelectModal';

export function App() {
  const [environments, setEnvironments] = useState<PythonEnvironment[]>([]);
  const [selectedEnvId, setSelectedEnvId] = useState<string | null>(null);
  const [packagesByEnv, setPackagesByEnv] = useState<Record<string, InstalledPackage[]>>({});
  const [selectedPackages, setSelectedPackages] = useState<Set<string>>(new Set());

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>('light');

  const [isScanning, setIsScanning] = useState(true);
  const [isLoadingPackages, setIsLoadingPackages] = useState(false);
  const [isCheckingSelected, setIsCheckingSelected] = useState(false);
  const [isCheckingAll, setIsCheckingAll] = useState(false);

  const [activeOperation, setActiveOperation] = useState<OperationEvent | null>(null);
  const [liveChunks, setLiveChunks] = useState<OperationOutputChunk[]>([]);
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);

  const [drawerTab, setDrawerTab] = useState<DrawerTab>('terminal');
  const [drawerCollapsed, setDrawerCollapsed] = useState(false);

  // Modals
  const [showDetails, setShowDetails] = useState(false);
  const [showPyPiSearch, setShowPyPiSearch] = useState(false);
  const [versionSelectPkg, setVersionSelectPkg] = useState<InstalledPackage | null>(null);
  const [showCreateVenv, setShowCreateVenv] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  const selectedEnv = useMemo(
    () => environments.find((e) => e.id === selectedEnvId) ?? null,
    [environments, selectedEnvId]
  );

  const currentPackages = useMemo(
    () => (selectedEnvId ? packagesByEnv[selectedEnvId] ?? [] : []),
    [packagesByEnv, selectedEnvId]
  );

  const outdatedPackages = useMemo(
    () => currentPackages.filter((p) => p.updateStatus === 'outdated'),
    [currentPackages]
  );

  const isBusy = activeOperation?.state === 'running';

  // Apply theme class to document root
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const loadPackagesForEnv = useCallback(async (envId: string) => {
    setIsLoadingPackages(true);
    const res = await window.venvVault.listPackages(envId);
    setIsLoadingPackages(false);
    setPackagesByEnv((prev) => {
      // Preserve any known latestVersion/updateStatus if already checked
      const existingMap = new Map((prev[envId] ?? []).map((p) => [p.normalizedName, p]));
      const merged = res.packages.map((pkg) => {
        const old = existingMap.get(pkg.normalizedName);
        if (old && old.latestVersion) {
          return {
            ...pkg,
            latestVersion: old.latestVersion,
            updateStatus:
              old.version === pkg.version && old.updateStatus !== 'unknown'
                ? old.updateStatus
                : old.latestVersion === pkg.version
                  ? 'up-to-date'
                  : 'outdated',
          };
        }
        return pkg;
      });
      return { ...prev, [envId]: merged };
    });
    setEnvironments((prev) =>
      prev.map((e) => (e.id === envId ? { ...e, packageCount: res.packages.length } : e))
    );
  }, []);

  const handleScanEnvironments = useCallback(async () => {
    setIsScanning(true);
    const discovered = await window.venvVault.scanEnvironments();
    setEnvironments(discovered);
    setIsScanning(false);

    setSelectedEnvId((prevId) => {
      if (prevId && discovered.some((e) => e.id === prevId)) return prevId;
      return discovered[0]?.id ?? null;
    });
  }, []);

  // Initial bootstrap & IPC subscriptions
  useEffect(() => {
    let mounted = true;

    (async () => {
      const [loadedSettings, initialLogs] = await Promise.all([
        window.venvVault.getSettings(),
        window.venvVault.getActivityLogs(),
      ]);
      if (!mounted) return;
      setSettings(loadedSettings);
      if (loadedSettings.theme === 'light' || loadedSettings.theme === 'dark') {
        setTheme(loadedSettings.theme);
      } else {
        const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
        setTheme(prefersDark ? 'dark' : 'light');
      }
      setLogs(initialLogs);
      await handleScanEnvironments();
    })();

    const unsubOpEvent = window.venvVault.onOperationEvent((event) => {
      setActiveOperation(event);
      if (event.state === 'running') {
        setLiveChunks([]);
      }
    });

    const unsubOpOutput = window.venvVault.onOperationOutput((chunk) => {
      setLiveChunks((prev) => [...prev.slice(-400), chunk]);
    });

    const unsubLog = window.venvVault.onActivityLogAdded((entry) => {
      setLogs((prev) => [...prev.slice(-999), entry]);
    });

    return () => {
      mounted = false;
      unsubOpEvent();
      unsubOpOutput();
      unsubLog();
    };
  }, [handleScanEnvironments]);

  // Load packages when selected environment changes
  useEffect(() => {
    setSelectedPackages(new Set());
    if (selectedEnvId) {
      void loadPackagesForEnv(selectedEnvId);
    }
  }, [selectedEnvId, loadPackagesForEnv]);

  const handleToggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (settings) {
      const updated = await window.venvVault.updateSettings({ theme: next });
      setSettings(updated);
    }
  };

  const guardGlobalModification = (
    env: PythonEnvironment,
    actionTitle: string,
    description: string,
    items: string[] | undefined,
    confirmLabel: string,
    danger: boolean,
    action: () => void
  ) => {
    if (!env.isProtected && !danger && (!items || items.length === 0)) {
      action();
      return;
    }

    setConfirmDialog({
      title: actionTitle,
      description,
      items,
      warningBanner: env.isProtected
        ? `"${env.name}" is a Global / System Python installation (${env.rootPath}). Modifying global packages may affect other Python tools or system scripts.`
        : undefined,
      confirmLabel,
      danger,
      onConfirm: action,
    });
  };

  const handleInstallSpec = (spec: string) => {
    if (!selectedEnv) return;
    const run = async () => {
      const res = await window.venvVault.installPackageSpec(selectedEnv.id, spec);
      if (res.success) {
        await loadPackagesForEnv(selectedEnv.id);
      }
    };

    if (selectedEnv.isProtected) {
      guardGlobalModification(
        selectedEnv,
        'Confirm Global Python Install',
        `Install "${spec}" into global environment "${selectedEnv.name}"?`,
        [spec],
        'Install Anyway',
        false,
        () => void run()
      );
    } else {
      void run();
    }
  };

  const handleUninstallPackages = (names: string[]) => {
    if (!selectedEnv || names.length === 0) return;
    const includesPip = names.some((n) => n.toLowerCase() === 'pip');

    setConfirmDialog({
      title: `Uninstall ${names.length === 1 ? names[0] : `${names.length} Packages`}`,
      description: `Are you sure you want to uninstall the following package(s) from "${selectedEnv.name}"?`,
      items: names,
      warningBanner: includesPip
        ? 'Warning: Uninstalling "pip" will prevent package management in this environment until restored with ensurepip.'
        : selectedEnv.isProtected
          ? `"${selectedEnv.name}" is a Global / System Python environment. Removing packages here affects system-wide tools.`
          : undefined,
      confirmLabel: 'Uninstall',
      danger: true,
      onConfirm: async () => {
        const res = await window.venvVault.uninstallPackages(selectedEnv.id, names);
        if (res.success) {
          setSelectedPackages(new Set());
          await loadPackagesForEnv(selectedEnv.id);
        }
      },
    });
  };

  const handleUpgradePackages = (names: string[], titleOverride?: string) => {
    if (!selectedEnv || names.length === 0) return;
    setConfirmDialog({
      title: titleOverride ?? `Upgrade ${names.length === 1 ? names[0] : `${names.length} Packages`}`,
      description: `Confirm upgrading the following package(s) in "${selectedEnv.name}":`,
      items: names,
      warningBanner: selectedEnv.isProtected
        ? `"${selectedEnv.name}" is a Global / System Python environment.`
        : undefined,
      confirmLabel: 'Upgrade',
      danger: false,
      onConfirm: async () => {
        const res = await window.venvVault.upgradePackages(selectedEnv.id, names);
        if (res.success) {
          await loadPackagesForEnv(selectedEnv.id);
          await handleCheckSelectedUpdates();
        }
      },
    });
  };

  const handleReinstall = (pkg: InstalledPackage, targetVersion?: string) => {
    if (!selectedEnv) return;
    const run = async () => {
      const res = await window.venvVault.reinstallPackage(
        selectedEnv.id,
        pkg.name,
        targetVersion
      );
      if (res.success) {
        await loadPackagesForEnv(selectedEnv.id);
      }
    };

    if (selectedEnv.isProtected || targetVersion) {
      guardGlobalModification(
        selectedEnv,
        targetVersion ? `Install ${pkg.name}==${targetVersion}` : `Reinstall ${pkg.name}`,
        targetVersion
          ? `Change "${pkg.name}" from ${pkg.version} to ${targetVersion} in "${selectedEnv.name}"?`
          : `Force reinstall "${pkg.name}==${pkg.version}" in "${selectedEnv.name}"?`,
        undefined,
        targetVersion ? `Install ${targetVersion}` : 'Reinstall',
        false,
        () => void run()
      );
    } else {
      void run();
    }
  };

  const handleCheckSelectedUpdates = async () => {
    if (!selectedEnv || selectedEnv.health === 'broken') return;
    setIsCheckingSelected(true);
    const res = await window.venvVault.checkUpdates(selectedEnv.id);
    setIsCheckingSelected(false);

    if (!res.error) {
      setPackagesByEnv((prev) => ({ ...prev, [selectedEnv.id]: res.packages }));
      setEnvironments((prev) =>
        prev.map((e) =>
          e.id === selectedEnv.id
            ? {
                ...e,
                outdatedCount: res.outdatedCount,
                lastUpdateCheck: new Date().toISOString(),
              }
            : e
        )
      );
    }
  };

  const handleCheckAllUpdates = async () => {
    setIsCheckingAll(true);
    const { results } = await window.venvVault.checkAllUpdates();
    setIsCheckingAll(false);

    const now = new Date().toISOString();
    setEnvironments((prev) =>
      prev.map((e) => {
        const r = results[e.id];
        if (!r || r.error) return e;
        return { ...e, outdatedCount: r.outdatedCount, lastUpdateCheck: now };
      })
    );

    if (selectedEnvId && results[selectedEnvId] && !results[selectedEnvId].error) {
      await handleCheckSelectedUpdates();
    }
  };

  const handleAddScanFolder = async () => {
    if (!settings) return;
    const picked = await window.venvVault.pickFolder('Select Folder to Scan for Python Virtual Environments');
    if (!picked) return;
    const updated = await window.venvVault.updateSettings({
      customScanFolders: [...settings.customScanFolders, picked],
    });
    setSettings(updated);
    await handleScanEnvironments();
  };

  const handleCreateVenv = async (options: CreateVenvOptions) => {
    const res = await window.venvVault.createEnvironment(options);
    if (res.success) {
      await handleScanEnvironments();
      if (res.environment) {
        setSelectedEnvId(res.environment.id);
      }
    }
  };

  const handleDeleteEnv = () => {
    if (!selectedEnv || selectedEnv.isProtected) return;
    setConfirmDialog({
      title: `Delete Virtual Environment "${selectedEnv.name}"`,
      description: `This will permanently delete the entire environment directory at "${selectedEnv.rootPath}" and all ${selectedEnv.packageCount} installed packages inside it. This action cannot be undone.`,
      confirmLabel: 'Delete Environment',
      danger: true,
      requireTypedText: selectedEnv.name,
      onConfirm: async () => {
        const targetId = selectedEnv.id;
        const res = await window.venvVault.deleteEnvironment(targetId);
        if (res.success) {
          setEnvironments((prev) => {
            const remaining = prev.filter((e) => e.id !== targetId);
            setSelectedEnvId(remaining[0]?.id ?? null);
            return remaining;
          });
        }
      },
    });
  };

  const handleInstallRequirements = (filePath: string) => {
    if (!selectedEnv) return;
    const run = async () => {
      const res = await window.venvVault.installRequirementsFile(selectedEnv.id, filePath);
      if (res.success) {
        await loadPackagesForEnv(selectedEnv.id);
      }
    };

    if (selectedEnv.isProtected) {
      guardGlobalModification(
        selectedEnv,
        'Confirm Global Requirements Install',
        `Install dependencies from "${filePath}" into global Python "${selectedEnv.name}"?`,
        undefined,
        'Install Requirements',
        false,
        () => void run()
      );
    } else {
      void run();
    }
  };

  const handleToggleSelect = (pkgName: string) => {
    setSelectedPackages((prev) => {
      const next = new Set(prev);
      if (next.has(pkgName)) next.delete(pkgName);
      else next.add(pkgName);
      return next;
    });
  };

  const handleToggleSelectAll = (visibleNames: string[]) => {
    setSelectedPackages((prev) => {
      const allSelected =
        visibleNames.length > 0 && visibleNames.every((name) => prev.has(name));
      const next = new Set(prev);
      if (allSelected) {
        for (const name of visibleNames) next.delete(name);
      } else {
        for (const name of visibleNames) next.add(name);
      }
      return next;
    });
  };

  const latestLiveLine = useMemo(() => {
    if (liveChunks.length === 0) return '';
    const lastText = liveChunks[liveChunks.length - 1].text;
    const lines = lastText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return lines[lines.length - 1] ?? '';
  }, [liveChunks]);

  return (
    <div className="h-screen w-screen flex flex-col bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-hidden">
      <HeaderBar
        selectedEnv={selectedEnv}
        isScanning={isScanning}
        isCheckingAll={isCheckingAll}
        isCheckingSelected={isCheckingSelected}
        theme={theme}
        onRescan={() => void handleScanEnvironments()}
        onCheckSelectedUpdates={() => void handleCheckSelectedUpdates()}
        onCheckAllUpdates={() => void handleCheckAllUpdates()}
        onToggleTheme={() => void handleToggleTheme()}
        onOpenSettings={() => setShowSettings(true)}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <Sidebar
          environments={environments}
          selectedEnvId={selectedEnvId}
          isScanning={isScanning}
          onSelectEnv={setSelectedEnvId}
          onScan={() => void handleScanEnvironments()}
          onAddFolder={() => void handleAddScanFolder()}
          onCreateEnv={() => setShowCreateVenv(true)}
        />

        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {selectedEnv ? (
            <>
              <PackageToolbar
                env={selectedEnv}
                selectedCount={selectedPackages.size}
                outdatedCount={outdatedPackages.length}
                isBusy={isBusy}
                isLoadingPackages={isLoadingPackages}
                onInstallSpec={handleInstallSpec}
                onOpenPyPiSearch={() => setShowPyPiSearch(true)}
                onUpgradeSelected={() =>
                  handleUpgradePackages(Array.from(selectedPackages), 'Upgrade Selected Packages')
                }
                onUpgradeAllOutdated={() =>
                  handleUpgradePackages(
                    outdatedPackages.map((p) => p.name),
                    `Upgrade All Outdated Packages (${outdatedPackages.length})`
                  )
                }
                onUninstallSelected={() =>
                  handleUninstallPackages(Array.from(selectedPackages))
                }
                onRefreshPackages={() => void loadPackagesForEnv(selectedEnv.id)}
                onOpenDetails={() => setShowDetails(true)}
                onOpenFolder={() => void window.venvVault.openEnvironmentFolder(selectedEnv.id)}
                onOpenExport={() => setShowExport(true)}
                onOpenImport={() => setShowImport(true)}
                onRequestDeleteEnv={handleDeleteEnv}
              />

              <OperationBanner
                operation={activeOperation}
                latestLine={latestLiveLine}
                onCancel={(opId) => void window.venvVault.cancelOperation(opId)}
                onDismiss={() => setActiveOperation(null)}
                onOpenLog={() => {
                  setDrawerTab('log');
                  setDrawerCollapsed(false);
                }}
              />

              <PackageTable
                packages={currentPackages}
                selectedNames={selectedPackages}
                isLoading={isLoadingPackages}
                isBusy={isBusy}
                onToggleSelect={handleToggleSelect}
                onToggleSelectAll={handleToggleSelectAll}
                onUpgradeOne={(pkg) =>
                  handleUpgradePackages(
                    [pkg.name],
                    `Upgrade ${pkg.name} (${pkg.version} → ${pkg.latestVersion ?? 'latest'})`
                  )
                }
                onUninstallOne={(pkg) => handleUninstallPackages([pkg.name])}
                onReinstallOne={(pkg) => handleReinstall(pkg)}
                onSelectVersion={(pkg) => setVersionSelectPkg(pkg)}
                onOpenHomepage={(url) => void window.venvVault.openExternalUrl(url)}
              />
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center mb-3">
                <Box className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                {isScanning ? 'Scanning for Python Environments...' : 'No Python Environment Selected'}
              </h2>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 max-w-md">
                Add a project folder to discover virtual environments or create a new virtual environment from an installed Python interpreter.
              </p>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => void handleAddScanFolder()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Add Scan Folder
                </button>
                <button
                  onClick={() => setShowCreateVenv(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Virtual Env
                </button>
              </div>
            </div>
          )}

          <BottomDrawer
            activeTab={drawerTab}
            isCollapsed={drawerCollapsed}
            env={selectedEnv}
            theme={theme}
            logs={logs}
            liveChunks={liveChunks}
            onChangeTab={setDrawerTab}
            onToggleCollapse={() => setDrawerCollapsed((c) => !c)}
            onClearLogs={() => {
              void window.venvVault.clearActivityLogs();
              setLogs([]);
            }}
            onExportLogs={(fmt) => void window.venvVault.exportActivityLogs(fmt)}
            onOpenExport={() => selectedEnv && setShowExport(true)}
          />
        </main>
      </div>

      {/* Modals */}
      {showDetails && selectedEnv && (
        <EnvDetailModal
          env={selectedEnv}
          packages={currentPackages}
          onClose={() => setShowDetails(false)}
          onOpenFolder={() => void window.venvVault.openEnvironmentFolder(selectedEnv.id)}
          onDiskUsageUpdated={(envId, bytes) => {
            setEnvironments((prev) =>
              prev.map((e) => (e.id === envId ? { ...e, diskUsageBytes: bytes } : e))
            );
          }}
        />
      )}

      {showPyPiSearch && selectedEnv && (
        <PyPiSearchModal
          envName={selectedEnv.name}
          onClose={() => setShowPyPiSearch(false)}
          onInstallSpec={handleInstallSpec}
          onOpenExternal={(url) => void window.venvVault.openExternalUrl(url)}
        />
      )}

      {versionSelectPkg && (
        <VersionSelectModal
          pkg={versionSelectPkg}
          onClose={() => setVersionSelectPkg(null)}
          onInstallVersion={(name, version) => {
            const targetPkg = currentPackages.find((p) => p.name === name);
            if (targetPkg) handleReinstall(targetPkg, version);
          }}
        />
      )}

      {showCreateVenv && settings && (
        <CreateVenvModal
          environments={environments}
          defaultParentDir={settings.defaultVenvFolder}
          onClose={() => setShowCreateVenv(false)}
          onCreate={(opts) => void handleCreateVenv(opts)}
        />
      )}

      {showExport && selectedEnv && (
        <ExportModal
          env={selectedEnv}
          packages={currentPackages}
          onClose={() => setShowExport(false)}
        />
      )}

      {showImport && selectedEnv && (
        <ImportRequirementsModal
          env={selectedEnv}
          onClose={() => setShowImport(false)}
          onInstallRequirements={handleInstallRequirements}
        />
      )}

      {showSettings && settings && (
        <SettingsModal
          settings={settings}
          onClose={() => setShowSettings(false)}
          onSave={async (partial, rescan) => {
            const updated = await window.venvVault.updateSettings(partial);
            setSettings(updated);
            if (rescan) await handleScanEnvironments();
          }}
        />
      )}

      <ConfirmActionModal
        dialog={confirmDialog}
        onClose={() => setConfirmDialog(null)}
      />
    </div>
  );
}
