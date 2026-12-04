import type {
  ActivityLogEntry,
  AppSettings,
  CreateVenvOptions,
  ExportFormat,
  InstalledPackage,
  OperationEvent,
  OperationOutputChunk,
  PyPiSearchResult,
  PythonEnvironment,
  TerminalSessionInfo,
} from './types';

export const IPC_CHANNELS = {
  ENV_SCAN: 'env:scan',
  ENV_CREATE: 'env:create',
  ENV_DELETE: 'env:delete',
  ENV_OPEN_FOLDER: 'env:openFolder',
  ENV_COMPUTE_DISK_USAGE: 'env:computeDiskUsage',

  PKG_LIST: 'pkg:list',
  PKG_CHECK_UPDATES: 'pkg:checkUpdates',
  PKG_CHECK_ALL_UPDATES: 'pkg:checkAllUpdates',
  PKG_INSTALL: 'pkg:install',
  PKG_UNINSTALL: 'pkg:uninstall',
  PKG_UPGRADE: 'pkg:upgrade',
  PKG_REINSTALL: 'pkg:reinstall',
  PKG_INSTALL_REQUIREMENTS: 'pkg:installRequirements',
  PKG_EXPORT: 'pkg:export',

  PYPI_SEARCH: 'pypi:search',
  PYPI_PACKAGE_INFO: 'pypi:packageInfo',

  OP_CANCEL: 'op:cancel',
  OP_EVENT: 'op:event',
  OP_OUTPUT: 'op:output',

  LOG_GET_ALL: 'log:getAll',
  LOG_CLEAR: 'log:clear',
  LOG_EXPORT: 'log:export',
  LOG_ADDED: 'log:added',

  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_PICK_FOLDER: 'settings:pickFolder',
  SETTINGS_PICK_REQUIREMENTS: 'settings:pickRequirements',

  TERM_CREATE_OR_GET: 'term:createOrGet',
  TERM_WRITE: 'term:write',
  TERM_RESIZE: 'term:resize',
  TERM_RESTART: 'term:restart',
  TERM_CLOSE: 'term:close',
  TERM_GET_BUFFER: 'term:getBuffer',
  TERM_DATA: 'term:data',
  TERM_EXIT: 'term:exit',

  APP_OPEN_EXTERNAL: 'app:openExternal',
  APP_PLATFORM: 'app:platform',

  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE_TOGGLE: 'window:maximizeToggle',
  WINDOW_CLOSE: 'window:close',
  WINDOW_IS_MAXIMIZED: 'window:isMaximized',
  WINDOW_MAXIMIZED_CHANGED: 'window:maximizedChanged',
} as const;

export interface VenvVaultAPI {
  scanEnvironments: () => Promise<PythonEnvironment[]>;
  createEnvironment: (options: CreateVenvOptions) => Promise<{
    success: boolean;
    environment?: PythonEnvironment;
    error?: string;
  }>;
  deleteEnvironment: (envId: string) => Promise<{ success: boolean; error?: string }>;
  openEnvironmentFolder: (envId: string) => Promise<{ success: boolean; error?: string }>;
  computeDiskUsage: (envId: string) => Promise<number | null>;

  listPackages: (envId: string) => Promise<{
    packages: InstalledPackage[];
    error?: string;
  }>;
  checkUpdates: (envId: string) => Promise<{
    packages: InstalledPackage[];
    outdatedCount: number;
    error?: string;
  }>;
  checkAllUpdates: () => Promise<{
    results: Record<string, { outdatedCount: number; error?: string }>;
  }>;
  installPackageSpec: (
    envId: string,
    specInput: string
  ) => Promise<{ success: boolean; error?: string }>;
  uninstallPackages: (
    envId: string,
    packageNames: string[]
  ) => Promise<{ success: boolean; error?: string }>;
  upgradePackages: (
    envId: string,
    packageNames: string[]
  ) => Promise<{ success: boolean; error?: string }>;
  reinstallPackage: (
    envId: string,
    packageName: string,
    version?: string
  ) => Promise<{ success: boolean; error?: string }>;
  installRequirementsFile: (
    envId: string,
    filePath: string
  ) => Promise<{ success: boolean; error?: string }>;
  exportPackages: (
    envId: string,
    format: ExportFormat,
    packages: InstalledPackage[],
    copyOnly?: boolean
  ) => Promise<{ success: boolean; content?: string; savedPath?: string; error?: string }>;

  searchPyPi: (query: string) => Promise<{
    results: PyPiSearchResult[];
    error?: string;
  }>;
  getPyPiPackageInfo: (packageName: string) => Promise<{
    info: PyPiSearchResult | null;
    error?: string;
  }>;

  cancelOperation: (operationId: string) => Promise<boolean>;
  onOperationEvent: (cb: (event: OperationEvent) => void) => () => void;
  onOperationOutput: (cb: (chunk: OperationOutputChunk) => void) => () => void;

  getActivityLogs: () => Promise<ActivityLogEntry[]>;
  clearActivityLogs: () => Promise<void>;
  exportActivityLogs: (format: 'txt' | 'json') => Promise<{ success: boolean; savedPath?: string; error?: string }>;
  onActivityLogAdded: (cb: (entry: ActivityLogEntry) => void) => () => void;

  getSettings: () => Promise<AppSettings>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  pickFolder: (title?: string) => Promise<string | null>;
  pickRequirementsFile: () => Promise<{ filePath: string; content: string } | null>;

  createOrGetTerminal: (envId: string) => Promise<TerminalSessionInfo>;
  writeTerminal: (envId: string, data: string) => Promise<void>;
  resizeTerminal: (envId: string, cols: number, rows: number) => Promise<void>;
  restartTerminal: (envId: string) => Promise<TerminalSessionInfo>;
  closeTerminal: (envId: string) => Promise<void>;
  getTerminalBuffer: (envId: string) => Promise<string>;
  onTerminalData: (cb: (payload: { envId: string; data: string }) => void) => () => void;
  onTerminalExit: (cb: (payload: { envId: string; exitCode: number }) => void) => () => void;

  openExternalUrl: (url: string) => Promise<boolean>;
  getPlatform: () => Promise<NodeJS.Platform>;

  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
  onWindowMaximizedChanged: (cb: (isMaximized: boolean) => void) => () => void;
}
