import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, ScrollText, Terminal } from 'lucide-react';
import type {
  ActivityLogEntry,
  OperationOutputChunk,
  PythonEnvironment,
} from '../../shared/types';
import { ActivityLogPanel } from './ActivityLogPanel';
import { TerminalPanel } from './TerminalPanel';

export type DrawerTab = 'terminal' | 'log';

interface BottomDrawerProps {
  activeTab: DrawerTab;
  isCollapsed: boolean;
  env: PythonEnvironment | null;
  theme: 'dark' | 'light';
  logs: ActivityLogEntry[];
  liveChunks: OperationOutputChunk[];
  onChangeTab: (tab: DrawerTab) => void;
  onToggleCollapse: () => void;
  onClearLogs: () => void;
  onExportLogs: (format: 'txt' | 'json') => void;
  onOpenExport: () => void;
}

export function BottomDrawer({
  activeTab,
  isCollapsed,
  env,
  theme,
  logs,
  liveChunks,
  onChangeTab,
  onToggleCollapse,
  onClearLogs,
  onExportLogs,
  onOpenExport,
}: BottomDrawerProps) {
  const [height, setHeight] = useState(260);
  const draggingRef = useRef(false);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    draggingRef.current = true;
    const startY = e.clientY;
    const startHeight = height;

    const onMove = (ev: MouseEvent) => {
      if (!draggingRef.current) return;
      const delta = startY - ev.clientY;
      setHeight(Math.max(150, Math.min(540, startHeight + delta)));
    };

    const onUp = () => {
      draggingRef.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <section
      style={{ height: isCollapsed ? 36 : height }}
      className="shrink-0 flex flex-col border-t border-red-200/70 dark:border-red-950/60 bg-white dark:bg-zinc-900 select-none"
    >
      {/* Drag resize bar */}
      {!isCollapsed && (
        <div
          onMouseDown={startResize}
          className="h-1 cursor-ns-resize hover:bg-red-500/60 transition-colors"
          title="Drag to resize drawer"
        />
      )}

      {/* Drawer tab header */}
      <div className="h-9 shrink-0 px-3 flex items-center justify-between border-b border-red-200/60 dark:border-zinc-800 bg-rose-50/50 dark:bg-zinc-900">
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              onChangeTab('terminal');
              if (isCollapsed) onToggleCollapse();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'terminal' && !isCollapsed
                ? 'bg-white dark:bg-zinc-950 text-red-600 dark:text-red-400 border border-red-200/70 dark:border-red-900/50 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-300'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            Terminal
          </button>

          <button
            onClick={() => {
              onChangeTab('log');
              if (isCollapsed) onToggleCollapse();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'log' && !isCollapsed
                ? 'bg-white dark:bg-zinc-950 text-red-600 dark:text-red-400 border border-red-200/70 dark:border-red-900/50 shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-300'
            }`}
          >
            <ScrollText className="w-3.5 h-3.5" />
            Activity Log
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300">
              {logs.length}
            </span>
          </button>
        </div>

        <button
          onClick={onToggleCollapse}
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
          title={isCollapsed ? 'Expand drawer' : 'Collapse drawer'}
        >
          {isCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* Drawer body */}
      <div className={`flex-1 min-h-0 relative ${isCollapsed ? 'hidden' : 'block'}`}>
        <div className={`h-full ${activeTab === 'terminal' ? 'block' : 'hidden'}`}>
          <TerminalPanel
            env={env}
            theme={theme}
            isVisible={!isCollapsed && activeTab === 'terminal'}
            onOpenExport={onOpenExport}
          />
        </div>
        <div className={`h-full ${activeTab === 'log' ? 'block' : 'hidden'}`}>
          <ActivityLogPanel
            logs={logs}
            liveChunks={liveChunks}
            onClearLogs={onClearLogs}
            onExportLogs={onExportLogs}
          />
        </div>
      </div>
    </section>
  );
}
