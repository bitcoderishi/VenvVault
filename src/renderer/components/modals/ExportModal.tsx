import { useState } from 'react';
import { Check, Copy, Download, Upload, X } from 'lucide-react';
import type { ExportFormat, InstalledPackage, PythonEnvironment } from '../../../shared/types';

interface ExportModalProps {
  env: PythonEnvironment;
  packages: InstalledPackage[];
  onClose: () => void;
}

const FORMATS: Array<{ id: ExportFormat; label: string; desc: string }> = [
  {
    id: 'requirements.txt',
    label: 'requirements.txt',
    desc: 'Standard pip freeze format (package==version)',
  },
  {
    id: 'requirements.lock',
    label: 'requirements.lock',
    desc: 'Pinned lockfile with environment metadata header',
  },
  {
    id: 'json',
    label: 'JSON (.json)',
    desc: 'Structured metadata including versions, locations, and summaries',
  },
  {
    id: 'csv',
    label: 'CSV (.csv)',
    desc: 'Spreadsheet-compatible package inventory',
  },
];

export function ExportModal({ env, packages, onClose }: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>('requirements.txt');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSave = async () => {
    setBusy(true);
    setStatusMsg(null);
    const res = await window.venvVault.exportPackages(env.id, format, packages, false);
    setBusy(false);
    if (res.success && res.savedPath) {
      setStatusMsg(`Saved to ${res.savedPath}`);
    } else if (res.error) {
      setStatusMsg(res.error);
    }
  };

  const handleCopy = async () => {
    setBusy(true);
    setStatusMsg(null);
    const res = await window.venvVault.exportPackages(env.id, format, packages, true);
    setBusy(false);
    if (res.success) {
      setCopied(true);
      setStatusMsg('Copied to clipboard.');
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-red-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden text-xs">
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-red-200/60 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-red-500" />
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              Export Packages ({packages.length})
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-zinc-600 dark:text-zinc-300">
            Choose an export format for <strong>{env.name}</strong>:
          </p>

          <div className="space-y-2">
            {FORMATS.map((f) => (
              <label
                key={f.id}
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                  format === f.id
                    ? 'border-red-500/60 bg-red-500/10'
                    : 'border-zinc-200 dark:border-zinc-800 hover:bg-rose-50/50 dark:hover:bg-zinc-800/50'
                }`}
              >
                <input
                  type="radio"
                  name="export-format"
                  checked={format === f.id}
                  onChange={() => setFormat(f.id)}
                  className="mt-0.5 accent-red-600"
                />
                <div>
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">{f.label}</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{f.desc}</div>
                </div>
              </label>
            ))}
          </div>

          {statusMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 break-all">
              {statusMsg}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-red-200/60 dark:border-zinc-800 flex justify-between gap-2 bg-rose-50/40 dark:bg-zinc-900/80">
          <button
            onClick={handleCopy}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            Copy to Clipboard
          </button>

          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-red-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Close
            </button>
            <button
              onClick={handleSave}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-medium bg-red-600 hover:bg-red-500 text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Save File
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
