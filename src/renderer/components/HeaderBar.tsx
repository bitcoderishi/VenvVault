import { useEffect, useState } from 'react';
import {
  Copy,
  Minus,
  Moon,
  RefreshCw,
  Settings,
  ShieldAlert,
  Sparkles,
  Square,
  Sun,
  X,
} from 'lucide-react';
import type { PythonEnvironment } from '../../shared/types';

interface HeaderBarProps {
  selectedEnv: PythonEnvironment | null;
  isScanning: boolean;
  isCheckingAll: boolean;
  isCheckingSelected: boolean;
  theme: 'dark' | 'light';
  onRescan: () => void;
  onCheckSelectedUpdates: () => void;
  onCheckAllUpdates: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

export function HeaderBar({
  selectedEnv,
  isScanning,
  isCheckingAll,
  isCheckingSelected,
  theme,
  onRescan,
  onCheckSelectedUpdates,
  onCheckAllUpdates,
  onToggleTheme,
  onOpenSettings,
}: HeaderBarProps) {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    let mounted = true;
    window.venvVault.isWindowMaximized().then((max) => {
      if (mounted) setIsMaximized(max);
    });
    const unsub = window.venvVault.onWindowMaximizedChanged((max) => {
      setIsMaximized(max);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  return (
    <header className="app-drag-region h-12 shrink-0 flex items-center justify-between pl-4 pr-0 border-b border-red-200/70 dark:border-red-950/60 bg-white/95 dark:bg-zinc-950/95 backdrop-blur select-none">
      <div className="flex items-center gap-3 min-w-0">
        <img
          src="./icon.png"
          alt="VenvVault"
          className="w-7 h-7 rounded-lg shadow-sm shadow-red-600/30 select-none"
        />
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Venv<span className="text-red-600 dark:text-red-500">Vault</span>
          </h1>
          {selectedEnv && (
            <div className="hidden md:flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 truncate">
              <span className="text-zinc-300 dark:text-zinc-700">/</span>
              <span className="font-medium text-zinc-800 dark:text-zinc-200 truncate max-w-[220px]">
                {selectedEnv.name}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200/60 dark:border-red-900/50 font-mono text-[11px]">
                Python {selectedEnv.pythonVersion}
              </span>
              {selectedEnv.isProtected && (
                <span
                  title="Global or system Python environment"
                  className="app-no-drag inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-medium"
                >
                  <ShieldAlert className="w-3 h-3" />
                  Global
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="app-no-drag flex items-center h-full">
        <div className="flex items-center gap-2 pr-3">
          <button
            onClick={onCheckSelectedUpdates}
            disabled={!selectedEnv || selectedEnv.health === 'broken' || isCheckingSelected}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-red-600/10 text-red-700 dark:text-red-300 border border-red-500/25 hover:bg-red-600/20 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Check installed packages in selected environment against PyPI"
          >
            <Sparkles className={`w-3.5 h-3.5 ${isCheckingSelected ? 'animate-spin' : ''}`} />
            <span>{isCheckingSelected ? 'Checking...' : 'Check Updates'}</span>
          </button>

          <button
            onClick={onCheckAllUpdates}
            disabled={isCheckingAll || isScanning}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/60 dark:hover:bg-red-950/30 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Check updates across all discovered environments"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isCheckingAll ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">
              {isCheckingAll ? 'Checking All...' : 'Check All'}
            </span>
          </button>

          <button
            onClick={onRescan}
            disabled={isScanning}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/60 dark:hover:bg-red-950/30 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Rescan system and folders for Python environments"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isScanning ? 'Scanning...' : 'Rescan'}</span>
          </button>

          <div className="w-px h-5 bg-zinc-200 dark:bg-zinc-800 mx-0.5" />

          <button
            onClick={onOpenSettings}
            className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
            title="Scan folders & settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            onClick={onToggleTheme}
            className="p-1.5 rounded-lg text-zinc-600 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Custom frameless window controls */}
        <div className="flex items-center h-full border-l border-red-200/50 dark:border-zinc-800/80">
          <button
            onClick={() => void window.venvVault.minimizeWindow()}
            aria-label="Minimize window"
            title="Minimize"
            className="h-full w-11 flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => void window.venvVault.toggleMaximizeWindow()}
            aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
            title={isMaximized ? 'Restore' : 'Maximize'}
            className="h-full w-11 flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
          >
            {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
          </button>
          <button
            onClick={() => void window.venvVault.closeWindow()}
            aria-label="Close window"
            title="Close"
            className="h-full w-12 flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
