import { AlertCircle, CheckCircle2, Loader2, Terminal, X, XCircle } from 'lucide-react';
import type { OperationEvent } from '../../shared/types';

interface OperationBannerProps {
  operation: OperationEvent | null;
  latestLine: string;
  onCancel: (operationId: string) => void;
  onDismiss: () => void;
  onOpenLog: () => void;
}

export function OperationBanner({
  operation,
  latestLine,
  onCancel,
  onDismiss,
  onOpenLog,
}: OperationBannerProps) {
  if (!operation) return null;

  const isRunning = operation.state === 'running';
  const isError = operation.state === 'error';
  const isSuccess = operation.state === 'success';

  const containerStyle = isRunning
    ? 'border-red-500/40 bg-red-500/8 text-red-950 dark:text-red-100'
    : isError
      ? 'border-rose-500/40 bg-rose-500/10 text-rose-900 dark:text-rose-100'
      : isSuccess
        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100'
        : 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-100';

  return (
    <div className={`mx-4 mt-3 px-3.5 py-2.5 rounded-xl border text-xs ${containerStyle}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {isRunning && <Loader2 className="w-4 h-4 animate-spin text-red-500 shrink-0" />}
          {isSuccess && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
          {isError && <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />}
          {operation.state === 'cancelled' && (
            <XCircle className="w-4 h-4 text-amber-500 shrink-0" />
          )}

          <div className="min-w-0">
            <div className="font-semibold truncate">
              {operation.title}
              {operation.envName ? ` — ${operation.envName}` : ''}
            </div>
            <div className="text-[11px] opacity-80 font-mono truncate">
              {isError
                ? operation.errorMessage
                : latestLine || operation.progressMessage || operation.command}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onOpenLog}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
          >
            <Terminal className="w-3 h-3" />
            Log
          </button>

          {isRunning ? (
            <button
              onClick={() => onCancel(operation.operationId)}
              className="px-2 py-1 rounded-md text-[11px] font-medium bg-red-600 hover:bg-red-500 text-white cursor-pointer"
            >
              Cancel
            </button>
          ) : (
            <button
              onClick={onDismiss}
              className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              title="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isRunning && (
        <div className="mt-2 h-1 w-full rounded-full overflow-hidden bg-red-500/20">
          <div className="h-full w-1/2 rounded-full bg-red-500 animate-pulse" />
        </div>
      )}
    </div>
  );
}
