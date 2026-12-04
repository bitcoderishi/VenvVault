import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import type { AppSettings } from '../../shared/types';

export function getDefaultSettings(): AppSettings {
  return {
    theme: 'light',
    customScanFolders: [],
    defaultVenvFolder: path.join(os.homedir(), '.venvs'),
    scanCommonProjectFolders: true,
    maxScanDepth: 3,
  };
}

export class SettingsService {
  private readonly settingsPath: string;
  private cached: AppSettings | null = null;

  constructor(userDataDir: string) {
    this.settingsPath = path.join(userDataDir, 'venv-vault-settings.json');
  }

  async load(): Promise<AppSettings> {
    if (this.cached) return { ...this.cached };

    const defaults = getDefaultSettings();
    try {
      const raw = await fs.readFile(this.settingsPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      this.cached = {
        ...defaults,
        ...parsed,
        customScanFolders: Array.isArray(parsed.customScanFolders)
          ? parsed.customScanFolders.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          : defaults.customScanFolders,
      };
    } catch {
      this.cached = defaults;
    }

    return { ...this.cached };
  }

  async update(partial: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.load();
    const next: AppSettings = {
      ...current,
      ...partial,
      customScanFolders: partial.customScanFolders
        ? Array.from(new Set(partial.customScanFolders.map((p) => path.resolve(p))))
        : current.customScanFolders,
      maxScanDepth:
        typeof partial.maxScanDepth === 'number'
          ? Math.max(1, Math.min(6, partial.maxScanDepth))
          : current.maxScanDepth,
    };

    this.cached = next;
    await fs.mkdir(path.dirname(this.settingsPath), { recursive: true });
    await fs.writeFile(this.settingsPath, JSON.stringify(next, null, 2), 'utf8');
    return { ...next };
  }
}
