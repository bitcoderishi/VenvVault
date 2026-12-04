import { randomUUID } from 'crypto';
import type { ActivityLogEntry, LogLevel } from '../../shared/types';

export class ActivityLogService {
  private entries: ActivityLogEntry[] = [];
  private listeners = new Set<(entry: ActivityLogEntry) => void>();
  private readonly maxEntries: number;

  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
  }

  log(params: {
    level: LogLevel;
    source: string;
    message: string;
    envId?: string;
    envName?: string;
    details?: string;
  }): ActivityLogEntry {
    const entry: ActivityLogEntry = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      level: params.level,
      source: params.source,
      envId: params.envId,
      envName: params.envName,
      message: params.message,
      details: params.details,
    };

    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.splice(0, this.entries.length - this.maxEntries);
    }

    for (const listener of this.listeners) {
      listener(entry);
    }
    return entry;
  }

  getAll(): ActivityLogEntry[] {
    return [...this.entries];
  }

  clear(): void {
    this.entries = [];
  }

  subscribe(listener: (entry: ActivityLogEntry) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  formatExport(format: 'txt' | 'json'): string {
    if (format === 'json') {
      return JSON.stringify(this.entries, null, 2);
    }
    return this.entries
      .map((e) => {
        const envTag = e.envName ? ` [${e.envName}]` : '';
        const detailBlock = e.details ? `\n    ${e.details.replace(/\r?\n/g, '\n    ')}` : '';
        return `${e.timestamp} [${e.level}] (${e.source})${envTag} ${e.message}${detailBlock}`;
      })
      .join('\n');
  }
}
