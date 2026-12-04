import { useState } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';

export interface ConfirmDialogState {
  title: string;
  description: string;
  items?: string[];
  warningBanner?: string;
  confirmLabel: string;
  danger?: boolean;
  requireTypedText?: string;
  onConfirm: () => void;
}

interface ConfirmActionModalProps {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}

export function ConfirmActionModal({ dialog, onClose }: ConfirmActionModalProps) {
  const [typedText, setTypedText] = useState('');

  if (!dialog) return null;

  const matchesRequired =
    !dialog.requireTypedText || typedText.trim() === dialog.requireTypedText;

  const handleConfirm = () => {
    if (!matchesRequired) return;
    setTypedText('');
    dialog.onConfirm();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-red-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden text-xs">
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-red-200/60 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            {dialog.danger ? (
              <AlertTriangle className="w-4 h-4 text-red-500" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-500" />
            )}
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {dialog.title}
            </h3>
          </div>
          <button
            onClick={() => {
              setTypedText('');
              onClose();
            }}
            className="p-1 rounded-lg text-zinc-400 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {dialog.description}
          </p>

          {dialog.warningBanner && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>{dialog.warningBanner}</span>
            </div>
          )}

          {dialog.items && dialog.items.length > 0 && (
            <div className="max-h-40 overflow-y-auto rounded-xl border border-red-200/60 dark:border-zinc-800 bg-rose-50/30 dark:bg-zinc-950 p-2.5 font-mono text-[11px] space-y-1">
              {dialog.items.map((item) => (
                <div key={item} className="text-zinc-800 dark:text-zinc-200">
                  • {item}
                </div>
              ))}
            </div>
          )}

          {dialog.requireTypedText && (
            <div>
              <label className="block mb-1 text-zinc-600 dark:text-zinc-300">
                Type <code className="font-mono font-bold text-red-500">{dialog.requireTypedText}</code> to confirm:
              </label>
              <input
                type="text"
                autoFocus
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-rose-50/30 dark:bg-zinc-950 font-mono text-zinc-900 dark:text-zinc-100"
              />
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-red-200/60 dark:border-zinc-800 flex justify-end gap-2 bg-rose-50/40 dark:bg-zinc-900/80">
          <button
            onClick={() => {
              setTypedText('');
              onClose();
            }}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!matchesRequired}
            className="px-4 py-1.5 rounded-lg font-medium text-white bg-red-600 hover:bg-red-500 disabled:opacity-40 cursor-pointer"
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
