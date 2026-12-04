import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import {
  Eraser,
  Play,
  RotateCcw,
  Terminal as TerminalIcon,
  Upload,
} from 'lucide-react';
import type { PythonEnvironment, TerminalSessionInfo } from '../../shared/types';

interface TerminalPanelProps {
  env: PythonEnvironment | null;
  theme: 'dark' | 'light';
  isVisible: boolean;
  onOpenExport: () => void;
}

export function TerminalPanel({ env, theme, isVisible, onOpenExport }: TerminalPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const activeEnvIdRef = useRef<string | null>(null);

  const [sessionInfo, setSessionInfo] = useState<TerminalSessionInfo | null>(null);
  const [quickPkgModal, setQuickPkgModal] = useState<'install' | 'uninstall' | null>(null);
  const [quickPkgName, setQuickPkgName] = useState('');

  // Initialize xterm instance once
  useEffect(() => {
    if (!containerRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 12.5,
      lineHeight: 1.35,
      fontFamily: '"Cascadia Code", "JetBrains Mono", "Fira Code", Consolas, monospace',
      scrollback: 5000,
      theme:
        theme === 'dark'
          ? {
              background: '#09090b',
              foreground: '#e4e4e7',
              cursor: '#ef4444',
              selectionBackground: '#7f1d1d',
            }
          : {
              background: '#fffafa',
              foreground: '#18181b',
              cursor: '#dc2626',
              selectionBackground: '#fecaca',
            },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);

    termRef.current = term;
    fitRef.current = fitAddon;

    const dataDispose = term.onData((data) => {
      if (activeEnvIdRef.current) {
        void window.venvVault.writeTerminal(activeEnvIdRef.current, data);
      }
    });

    const unsubData = window.venvVault.onTerminalData(({ envId, data }) => {
      if (envId === activeEnvIdRef.current) {
        term.write(data);
      }
    });

    const unsubExit = window.venvVault.onTerminalExit(({ envId, exitCode }) => {
      if (envId === activeEnvIdRef.current) {
        term.writeln(`\r\n\x1b[33m[Session exited with code ${exitCode}]\x1b[0m`);
        setSessionInfo((prev) => (prev ? { ...prev, active: false } : null));
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      if (!containerRef.current || containerRef.current.clientHeight === 0) return;
      try {
        fitAddon.fit();
        if (activeEnvIdRef.current && term.cols > 0 && term.rows > 0) {
          void window.venvVault.resizeTerminal(activeEnvIdRef.current, term.cols, term.rows);
        }
      } catch {
        // ignore transient layout errors
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      unsubData();
      unsubExit();
      dataDispose.dispose();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update terminal theme dynamically when dark/light mode toggles
  useEffect(() => {
    if (!termRef.current) return;
    termRef.current.options.theme =
      theme === 'dark'
        ? {
            background: '#09090b',
            foreground: '#e4e4e7',
            cursor: '#ef4444',
            selectionBackground: '#7f1d1d',
          }
        : {
            background: '#fffafa',
            foreground: '#18181b',
            cursor: '#dc2626',
            selectionBackground: '#fecaca',
          };
  }, [theme]);

  // Refit when drawer becomes visible
  useEffect(() => {
    if (!isVisible || !fitRef.current || !termRef.current) return;
    const id = setTimeout(() => {
      try {
        fitRef.current?.fit();
        if (activeEnvIdRef.current && termRef.current) {
          void window.venvVault.resizeTerminal(
            activeEnvIdRef.current,
            termRef.current.cols,
            termRef.current.rows
          );
        }
      } catch {
        // ignore
      }
    }, 50);
    return () => clearTimeout(id);
  }, [isVisible]);

  // Switch or initialize per-environment terminal session
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;

    if (!env || env.health === 'broken') {
      activeEnvIdRef.current = null;
      setSessionInfo(null);
      term.reset();
      if (env?.health === 'broken') {
        term.writeln('\x1b[31mCannot start terminal: selected Python environment is broken.\x1b[0m');
      } else {
        term.writeln('Select a Python environment to open an activated terminal.');
      }
      return;
    }

    let cancelled = false;
    activeEnvIdRef.current = env.id;
    term.reset();

    (async () => {
      const existingBuf = await window.venvVault.getTerminalBuffer(env.id);
      if (cancelled) return;
      if (existingBuf) {
        term.write(existingBuf);
      }

      const info = await window.venvVault.createOrGetTerminal(env.id);
      if (cancelled) return;
      setSessionInfo(info);

      setTimeout(() => {
        try {
          fitRef.current?.fit();
          if (termRef.current) {
            void window.venvVault.resizeTerminal(env.id, termRef.current.cols, termRef.current.rows);
          }
        } catch {
          // ignore
        }
      }, 60);
    })();

    return () => {
      cancelled = true;
    };
  }, [env?.id, env?.health]);

  const sendCommand = (cmd: string) => {
    if (!env || !activeEnvIdRef.current) return;
    void window.venvVault.writeTerminal(env.id, `${cmd}\r`);
    termRef.current?.focus();
  };

  const handleQuickPkgSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pkg = quickPkgName.trim();
    if (!pkg || !quickPkgModal) return;
    const cmd =
      quickPkgModal === 'install'
        ? `python -m pip install ${pkg}`
        : `python -m pip uninstall -y ${pkg}`;
    sendCommand(cmd);
    setQuickPkgModal(null);
    setQuickPkgName('');
  };

  const handleRestart = async () => {
    if (!env) return;
    termRef.current?.reset();
    const info = await window.venvVault.restartTerminal(env.id);
    setSessionInfo(info);
    termRef.current?.focus();
  };

  return (
    <div className="h-full flex flex-col">
      {/* Quick commands toolbar */}
      <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-red-200/60 dark:border-zinc-800 bg-rose-50/40 dark:bg-zinc-900/90 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium">
            <TerminalIcon className="w-3 h-3" />
            {env ? `Env: ${env.name}` : 'No env'}
          </span>

          <button
            onClick={() => sendCommand('python -m pip list')}
            disabled={!env || env.health === 'broken'}
            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/60 dark:hover:bg-red-950/30 font-mono disabled:opacity-40 cursor-pointer"
          >
            pip list
          </button>

          <button
            onClick={() => sendCommand('python -m pip list --outdated')}
            disabled={!env || env.health === 'broken'}
            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/60 dark:hover:bg-red-950/30 font-mono disabled:opacity-40 cursor-pointer"
          >
            pip list --outdated
          </button>

          <button
            onClick={() => {
              setQuickPkgModal('install');
              setQuickPkgName('');
            }}
            disabled={!env || env.health === 'broken'}
            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/60 dark:hover:bg-red-950/30 font-mono disabled:opacity-40 cursor-pointer"
          >
            pip install &lt;pkg&gt;
          </button>

          <button
            onClick={() => {
              setQuickPkgModal('uninstall');
              setQuickPkgName('');
            }}
            disabled={!env || env.health === 'broken'}
            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/60 dark:hover:bg-red-950/30 font-mono disabled:opacity-40 cursor-pointer"
          >
            pip uninstall &lt;pkg&gt;
          </button>

          <button
            onClick={() => sendCommand('python -m pip freeze')}
            disabled={!env || env.health === 'broken'}
            className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/60 dark:hover:bg-red-950/30 font-mono disabled:opacity-40 cursor-pointer"
          >
            pip freeze
          </button>

          <button
            onClick={onOpenExport}
            disabled={!env || env.health === 'broken'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 hover:bg-red-500/20 font-medium disabled:opacity-40 cursor-pointer"
          >
            <Upload className="w-3 h-3" />
            Export requirements
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
          {sessionInfo && (
            <span className="hidden md:inline font-mono text-[10px]">
              {sessionInfo.shellName} ({sessionInfo.backend})
            </span>
          )}
          <button
            onClick={() => termRef.current?.clear()}
            className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
            title="Clear terminal screen"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleRestart}
            disabled={!env || env.health === 'broken'}
            className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-40 cursor-pointer"
            title="Restart terminal session for this environment"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline quick package input bar when user clicks pip install/uninstall <pkg> */}
      {quickPkgModal && (
        <form
          onSubmit={handleQuickPkgSubmit}
          className="px-3 py-1.5 flex items-center gap-2 border-b border-red-200/60 dark:border-zinc-800 bg-red-500/10 text-xs"
        >
          <span className="font-mono font-semibold text-red-700 dark:text-red-300">
            python -m pip {quickPkgModal === 'install' ? 'install' : 'uninstall -y'}
          </span>
          <input
            type="text"
            autoFocus
            value={quickPkgName}
            onChange={(e) => setQuickPkgName(e.target.value)}
            placeholder="Enter package name or spec (e.g. requests==2.32.3)"
            className="flex-1 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-red-500/50"
          />
          <button
            type="submit"
            disabled={!quickPkgName.trim()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-medium disabled:opacity-40 cursor-pointer"
          >
            <Play className="w-3 h-3" />
            Run
          </button>
          <button
            type="button"
            onClick={() => setQuickPkgModal(null)}
            className="px-2 py-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            Cancel
          </button>
        </form>
      )}

      {/* xterm mount container */}
      <div
        ref={containerRef}
        className="flex-1 min-h-0 p-1.5 bg-[#fffafa] dark:bg-[#09090b] overflow-hidden"
      />
    </div>
  );
}
