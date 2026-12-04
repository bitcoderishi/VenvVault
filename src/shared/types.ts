export type EnvironmentType =
  | 'global'
  | 'system'
  | 'user'
  | 'venv'
  | 'virtualenv'
  | 'conda'
  | 'poetry'
  | 'uv'
  | 'pyenv';

export type EnvironmentHealth = 'healthy' | 'broken' | 'no-pip';

export interface PythonEnvironment {
  id: string;
  name: string;
  displayPath: string;
  rootPath: string;
  executablePath: string;
  binDir: string;
  type: EnvironmentType;
  pythonVersion: string;
  pipVersion: string | null;
  architecture: string;
  packageCount: number;
  outdatedCount: number | null;
  lastUpdateCheck: string | null;
  isActive: boolean;
  isDefault: boolean;
  isProtected: boolean;
  health: EnvironmentHealth;
  healthMessage?: string;
  basePrefix?: string;
  sitePackagesPath?: string;
  pyvenvCfg?: Record<string, string>;
  diskUsageBytes: number | null;
  discoveredFrom: string;
}

export type PackageUpdateStatus =
  | 'up-to-date'
  | 'outdated'
  | 'unknown'
  | 'error';

export interface InstalledPackage {
  name: string;
  normalizedName: string;
  version: string;
  latestVersion: string | null;
  updateStatus: PackageUpdateStatus;
  location: string;
  summary: string;
  homePage: string | null;
  installer: string | null;
  requiresCount: number;
}

export interface PyPiSearchResult {
  name: string;
  version: string;
  summary: string;
  homePage: string | null;
  author: string | null;
  license: string | null;
  requiresPython: string | null;
  versions: string[];
}

export type OperationKind =
  | 'scan'
  | 'list-packages'
  | 'check-updates'
  | 'install'
  | 'uninstall'
  | 'upgrade'
  | 'reinstall'
  | 'downgrade'
  | 'import-requirements'
  | 'create-venv'
  | 'delete-venv';

export type OperationState = 'running' | 'success' | 'error' | 'cancelled';

export interface OperationEvent {
  operationId: string;
  kind: OperationKind;
  envId?: string;
  envName?: string;
  title: string;
  command?: string;
  state: OperationState;
  progressMessage?: string;
  exitCode?: number | null;
  errorMessage?: string;
  startedAt: string;
  finishedAt?: string;
}

export interface OperationOutputChunk {
  operationId: string;
  stream: 'stdout' | 'stderr' | 'info';
  text: string;
  timestamp: string;
}

export type LogLevel = 'INFO' | 'CMD' | 'SUCCESS' | 'WARN' | 'ERROR';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  source: string;
  envId?: string;
  envName?: string;
  message: string;
  details?: string;
}

export type ExportFormat = 'requirements.txt' | 'requirements.lock' | 'json' | 'csv';

export interface AppSettings {
  theme: 'dark' | 'light' | 'system';
  customScanFolders: string[];
  defaultVenvFolder: string;
  scanCommonProjectFolders: boolean;
  maxScanDepth: number;
}

export interface CreateVenvOptions {
  basePythonExecutable: string;
  targetParentDir: string;
  name: string;
  upgradePip: boolean;
  initialPackages: string[];
}

export interface TerminalSessionInfo {
  envId: string;
  envName: string;
  backend: 'pty' | 'shell';
  shellName: string;
  active: boolean;
}
