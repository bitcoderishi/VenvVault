import { useMemo, useState } from 'react';
import { Check, Copy, Download, Trash2 } from 'lucide-react';
import type { ActivityLogEntry, LogLevel, OperationOutputChunk } from '../../shared/types';
import { formatTime } from '../utils/formatters';

interface ActivityLogPanelProps {
  logs: ActivityLogEntry[];
  liveChunks: OperationOutputChunk[];
  onClearLogs: () => void;
  onExportLogs: (format: 'txt' | 'json') => void;
}

export function ActivityLogPanel({
  logs,
  liveChunks,
  onClearLogs,
  onExportLogs,
}: ActivityLogPanelProps) {
  const [levelFilter, setLevelFilter] = useState<'ALL' | LogLevel>('ALL');
  const [copied, setCopied] = useState(false);

  const filteredLogs = useMemo(() => {
    if (levelFilter === 'ALL') return logs;
    return logs.filter((l) => l.level === levelFilter);
  }, [logs, levelFilter]);

  const handleCopyAll = async () => {
    const text = filteredLogs
      .map(
        (e) =>
          `${e.timestamp} [${e.level}] (${e.source})${e.envName ? ` [${e.envName}]` : ''} ${e.message}${e.details ? `\n  ${e.details}` : ''}`
      )
      .join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const levelBadgeClass = (level: LogLevel) => {
    switch (level) {
      case 'SUCCESS':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
      case 'WARN':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
      case 'ERROR':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
      case 'CMD':
        return 'bg-red-500/15 text-red-700 dark:text-red-300';
      default:
        return 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300';
    }
  };

  return (
    <div className="h-full flex flex-col bg-white dark:bg-[#09090b]">
      <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-red-200/60 dark:border-zinc-800 bg-rose-50/40 dark:bg-zinc-900/90 text-[11px]">
        <div className="flex items-center gap-1">
          {(['ALL', 'CMD', 'INFO', 'SUCCESS', 'WARN', 'ERROR'] as const).map((lvl) => (
            <button
              key={lvl}
              onClick={() => setLevelFilter(lvl)}
              className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                levelFilter === lvl
                  ? 'bg-red-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-700 dark:hover:text-red-300'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleCopyAll}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/60 dark:hover:bg-red-950/30 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
            Copy
          </button>
          <button
            onClick={() => onExportLogs('txt')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/60 dark:hover:bg-red-950/30 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            Export .txt
          </button>
          <button
            onClick={() => onExportLogs('json')}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 hover:border-red-300 dark:hover:border-red-900/70 hover:bg-red-50/60 dark:hover:bg-red-950/30 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            .json
          </button>
          <button
            onClick={onClearLogs}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Clear
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex divide-x divide-red-200/60 dark:divide-zinc-800 overflow-hidden">
        {/* Structured timestamped events */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-1 font-mono text-[11px]">
          {filteredLogs.length === 0 ? (
            <div className="text-zinc-400 p-4 text-center">No activity log entries yet.</div>
          ) : (
            [...filteredLogs].reverse().map((entry) => (
              <div
                key={entry.id}
                className="flex items-start gap-2 px-2 py-1 rounded hover:bg-rose-50/60 dark:hover:bg-zinc-900/80"
              >
                <span className="text-zinc-400 shrink-0">{formatTime(entry.timestamp)}</span>
                <span className={`px-1.5 py-0.2 rounded text-[10px] font-semibold shrink-0 ${levelBadgeClass(entry.level)}`}>
                  {entry.level}
                </span>
                {entry.envName && (
                  <span className="text-red-600 dark:text-red-400 shrink-0">[{entry.envName}]</span>
                )}
                <div className="min-w-0 flex-1 text-zinc-800 dark:text-zinc-200 break-words">
                  <span>{entry.message}</span>
                  {entry.details && (
                    <div className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400 break-all">
                      {entry.details}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Live command stdout/stderr console */}
        <div className="w-2/5 hidden lg:flex flex-col bg-zinc-950 text-zinc-200">
          <div className="px-2.5 py-1 text-[10px] uppercase tracking-wider text-zinc-400 border-b border-zinc-800">
            Live Pip Output
          </div>
          <pre className="flex-1 overflow-y-auto p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words m-0">
            {liveChunks.length === 0
              ? 'Command output will stream here when pip operations run.'
              : liveChunks.map((c, idx) => (
                  <span
                    key={`${c.operationId}-${idx}`}
                    className={c.stream === 'stderr' ? 'text-amber-300' : 'text-zinc-200'}
                  >
                    {c.text}
                  </span>
                ))}
          </pre>
        </div>
      </div>
    </div>
  );
}
