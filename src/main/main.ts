import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron';
import fs from 'fs/promises';
import path from 'path';
import { IPC_CHANNELS } from '../shared/ipc';
import type {
  AppSettings,
  CreateVenvOptions,
  ExportFormat,
  InstalledPackage,
  OperationEvent,
  OperationOutputChunk,
  PythonEnvironment,
} from '../shared/types';
import { ActivityLogService } from './services/activityLogService';
import { cancelStreamingCommand, type StreamingCallbacks } from './services/commandRunner';
import { computeDirectorySizeBytes, DiscoveryService } from './services/discoveryService';
import { PipService } from './services/pipService';
import { PyPiService } from './services/pypiService';
import { SettingsService } from './services/settingsService';
import { TerminalService } from './services/terminalService';

let mainWindow: BrowserWindow | null = null;
const envCache = new Map<string, PythonEnvironment>();

let settingsService: SettingsService;
const activityLog = new ActivityLogService();
const discoveryService = new DiscoveryService();
const pipService = new PipService();
const pypiService = new PyPiService();
const terminalService = new TerminalService();

function sendToRenderer(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function makeStreamingCallbacks(): StreamingCallbacks {
  return {
    onEvent: (event: OperationEvent) => {
      sendToRenderer(IPC_CHANNELS.OP_EVENT, event);
      if (event.state === 'running' && event.command) {
        activityLog.log({
          level: 'CMD',
          source: event.kind,
          envId: event.envId,
          envName: event.envName,
          message: event.title,
          details: event.command,
        });
      } else if (event.state === 'success') {
        activityLog.log({
          level: 'SUCCESS',
          source: event.kind,
          envId: event.envId,
          envName: event.envName,
          message: `${event.title} completed.`,
        });
      } else if (event.state === 'error') {
        activityLog.log({
          level: 'ERROR',
          source: event.kind,
          envId: event.envId,
          envName: event.envName,
          message: `${event.title} failed: ${event.errorMessage ?? 'Unknown error'}`,
        });
      } else if (event.state === 'cancelled') {
        activityLog.log({
          level: 'WARN',
          source: event.kind,
          envId: event.envId,
          envName: event.envName,
          message: `${event.title} was cancelled.`,
        });
      }
    },
    onOutput: (chunk: OperationOutputChunk) => {
      sendToRenderer(IPC_CHANNELS.OP_OUTPUT, chunk);
    },
  };
}

function getEnvOrThrow(envId: string): PythonEnvironment {
  const env = envCache.get(envId);
  if (!env) {
    throw new Error('Selected environment was not found. Please rescan environments.');
  }
  return env;
}

function getWindowIconPath(): string {
  const fileName = process.platform === 'win32' ? 'icon.ico' : 'icon.png';
  return path.join(app.getAppPath(), 'assets', fileName);
}

function createWindow(): void {
  const isDev = !app.isPackaged && process.env.VENVVAULT_DEV === '1';
  const iconPath = getWindowIconPath();

  mainWindow = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'VenvVault',
    icon: iconPath,
    frame: false,
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  mainWindow.on('maximize', () => {
    sendToRenderer(IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, true);
  });
  mainWindow.on('unmaximize', () => {
    sendToRenderer(IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, false);
  });

  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    const csp = isDev
      ? "default-src 'self' http://localhost:5173 ws://localhost:5173; script-src 'self' 'unsafe-inline' http://localhost:5173; style-src 'self' 'unsafe-inline' http://localhost:5173; img-src 'self' data:; font-src 'self' data:;"
      : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:;";
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp],
      },
    });
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
  }

  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error(`Failed to load ${url} (${code}): ${desc}`);
    if (isDev) {
      mainWindow?.loadFile(path.join(app.getAppPath(), 'dist', 'index.html')).catch(() => {});
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  activityLog.subscribe((entry) => {
    sendToRenderer(IPC_CHANNELS.LOG_ADDED, entry);
  });

  terminalService.setListeners(
    (envId, data) => sendToRenderer(IPC_CHANNELS.TERM_DATA, { envId, data }),
    (envId, exitCode) => sendToRenderer(IPC_CHANNELS.TERM_EXIT, { envId, exitCode })
  );

  ipcMain.handle(IPC_CHANNELS.ENV_SCAN, async () => {
    const settings = await settingsService.load();
    activityLog.log({
      level: 'INFO',
      source: 'discovery',
      message: 'Scanning for Python installations and virtual environments...',
    });

    const previousMeta = new Map<string, Pick<PythonEnvironment, 'outdatedCount' | 'lastUpdateCheck' | 'diskUsageBytes'>>();
    for (const [id, oldEnv] of envCache.entries()) {
      previousMeta.set(id, {
        outdatedCount: oldEnv.outdatedCount,
        lastUpdateCheck: oldEnv.lastUpdateCheck,
        diskUsageBytes: oldEnv.diskUsageBytes,
      });
    }

    const envs = await discoveryService.discoverAll(
      settings,
      terminalService.getActiveSessionEnvIds()
    );

    envCache.clear();
    for (const env of envs) {
      const prev = previousMeta.get(env.id);
      if (prev) {
        env.outdatedCount = prev.outdatedCount;
        env.lastUpdateCheck = prev.lastUpdateCheck;
        env.diskUsageBytes = prev.diskUsageBytes;
      }
      envCache.set(env.id, env);
    }

    activityLog.log({
      level: 'SUCCESS',
      source: 'discovery',
      message: `Discovered ${envs.length} Python environment${envs.length === 1 ? '' : 's'}.`,
    });

    return envs;
  });

  ipcMain.handle(IPC_CHANNELS.ENV_CREATE, async (_e, options: CreateVenvOptions) => {
    const result = await pipService.createVirtualEnv(options, makeStreamingCallbacks());
    if (!result.success) {
      return { success: false, error: result.errorMessage };
    }

    const settings = await settingsService.load();
    const envs = await discoveryService.discoverAll(
      settings,
      terminalService.getActiveSessionEnvIds()
    );
    envCache.clear();
    for (const env of envs) envCache.set(env.id, env);

    const created = envs.find(
      (env) => path.resolve(env.rootPath).toLowerCase() === path.resolve(result.targetPath).toLowerCase()
    );
    return { success: true, environment: created };
  });

  ipcMain.handle(IPC_CHANNELS.ENV_DELETE, async (_e, envId: string) => {
    const env = envCache.get(envId);
    if (!env) return { success: false, error: 'Environment not found.' };

    terminalService.closeSession(envId);
    const res = await pipService.deleteVirtualEnv(env);
    if (res.success) {
      envCache.delete(envId);
      activityLog.log({
        level: 'WARN',
        source: 'env',
        envId: env.id,
        envName: env.name,
        message: `Deleted virtual environment at ${env.rootPath}`,
      });
    } else {
      activityLog.log({
        level: 'ERROR',
        source: 'env',
        envId: env.id,
        envName: env.name,
        message: `Failed to delete environment: ${res.error}`,
      });
    }
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.ENV_OPEN_FOLDER, async (_e, envId: string) => {
    const env = envCache.get(envId);
    if (!env) return { success: false, error: 'Environment not found.' };
    const errStr = await shell.openPath(env.rootPath);
    if (errStr) {
      return { success: false, error: errStr };
    }
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.ENV_COMPUTE_DISK_USAGE, async (_e, envId: string) => {
    const env = envCache.get(envId);
    if (!env) return null;
    const bytes = await computeDirectorySizeBytes(env.rootPath);
    env.diskUsageBytes = bytes;
    return bytes;
  });

  ipcMain.handle(IPC_CHANNELS.PKG_LIST, async (_e, envId: string) => {
    const env = getEnvOrThrow(envId);
    const res = await pipService.listPackages(env);
    if (res.error) {
      activityLog.log({
        level: 'ERROR',
        source: 'pip',
        envId: env.id,
        envName: env.name,
        message: res.error,
      });
    } else {
      env.packageCount = res.packages.length;
    }
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.PKG_CHECK_UPDATES, async (_e, envId: string) => {
    const env = getEnvOrThrow(envId);
    activityLog.log({
      level: 'INFO',
      source: 'updates',
      envId: env.id,
      envName: env.name,
      message: `Checking PyPI updates for ${env.name}...`,
    });

    const res = await pipService.checkUpdates(env);
    if (res.error) {
      activityLog.log({
        level: 'ERROR',
        source: 'updates',
        envId: env.id,
        envName: env.name,
        message: `Update check failed: ${res.error}`,
      });
    } else {
      env.outdatedCount = res.outdatedCount;
      env.lastUpdateCheck = new Date().toISOString();
      activityLog.log({
        level: res.outdatedCount > 0 ? 'WARN' : 'SUCCESS',
        source: 'updates',
        envId: env.id,
        envName: env.name,
        message:
          res.outdatedCount > 0
            ? `Found ${res.outdatedCount} outdated package(s) in ${env.name}.`
            : `All packages in ${env.name} are up to date.`,
      });
    }
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.PKG_CHECK_ALL_UPDATES, async () => {
    const envs = Array.from(envCache.values()).filter((e) => e.health === 'healthy');
    activityLog.log({
      level: 'INFO',
      source: 'updates',
      message: `Checking updates across ${envs.length} healthy environments...`,
    });

    const results: Record<string, { outdatedCount: number; error?: string }> = {};
    const concurrency = 3;
    let idx = 0;

    const worker = async () => {
      while (idx < envs.length) {
        const env = envs[idx++];
        const res = await pipService.checkUpdates(env);
        if (!res.error) {
          env.outdatedCount = res.outdatedCount;
          env.lastUpdateCheck = new Date().toISOString();
        }
        results[env.id] = { outdatedCount: res.outdatedCount, error: res.error };
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, envs.length) }, () => worker()));

    activityLog.log({
      level: 'SUCCESS',
      source: 'updates',
      message: `Finished checking updates across ${envs.length} environments.`,
    });

    return { results };
  });

  ipcMain.handle(IPC_CHANNELS.PKG_INSTALL, async (_e, envId: string, specInput: string) => {
    const env = getEnvOrThrow(envId);
    const res = await pipService.installPackageSpec(env, specInput, makeStreamingCallbacks());
    return { success: res.success, error: res.errorMessage };
  });

  ipcMain.handle(IPC_CHANNELS.PKG_UNINSTALL, async (_e, envId: string, packageNames: string[]) => {
    const env = getEnvOrThrow(envId);
    const res = await pipService.uninstallPackages(env, packageNames, makeStreamingCallbacks());
    return { success: res.success, error: res.errorMessage };
  });

  ipcMain.handle(IPC_CHANNELS.PKG_UPGRADE, async (_e, envId: string, packageNames: string[]) => {
    const env = getEnvOrThrow(envId);
    const res = await pipService.upgradePackages(env, packageNames, makeStreamingCallbacks());
    return { success: res.success, error: res.errorMessage };
  });

  ipcMain.handle(
    IPC_CHANNELS.PKG_REINSTALL,
    async (_e, envId: string, packageName: string, version?: string) => {
      const env = getEnvOrThrow(envId);
      const res = await pipService.reinstallPackage(
        env,
        packageName,
        version,
        makeStreamingCallbacks()
      );
      return { success: res.success, error: res.errorMessage };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.PKG_INSTALL_REQUIREMENTS,
    async (_e, envId: string, filePath: string) => {
      const env = getEnvOrThrow(envId);
      const res = await pipService.installRequirementsFile(
        env,
        filePath,
        makeStreamingCallbacks()
      );
      return { success: res.success, error: res.errorMessage };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.PKG_EXPORT,
    async (
      _e,
      envId: string,
      format: ExportFormat,
      packages: InstalledPackage[],
      copyOnly?: boolean
    ) => {
      const env = getEnvOrThrow(envId);
      const content = await pipService.generateExportContent(env, format, packages);

      if (copyOnly) {
        clipboard.writeText(content);
        activityLog.log({
          level: 'SUCCESS',
          source: 'export',
          envId: env.id,
          envName: env.name,
          message: `Copied ${format} export to clipboard.`,
        });
        return { success: true, content };
      }

      const extMap: Record<ExportFormat, { name: string; ext: string; defaultFile: string }> = {
        'requirements.txt': { name: 'Requirements', ext: 'txt', defaultFile: 'requirements.txt' },
        'requirements.lock': { name: 'Lockfile', ext: 'lock', defaultFile: 'requirements.lock' },
        json: { name: 'JSON', ext: 'json', defaultFile: `${env.name}-packages.json` },
        csv: { name: 'CSV', ext: 'csv', defaultFile: `${env.name}-packages.csv` },
      };

      const meta = extMap[format];
      const saveRes = await dialog.showSaveDialog(mainWindow!, {
        title: `Export Packages (${format})`,
        defaultPath: meta.defaultFile,
        filters: [{ name: meta.name, extensions: [meta.ext] }],
      });

      if (saveRes.canceled || !saveRes.filePath) {
        return { success: false };
      }

      await fs.writeFile(saveRes.filePath, content, 'utf8');
      activityLog.log({
        level: 'SUCCESS',
        source: 'export',
        envId: env.id,
        envName: env.name,
        message: `Exported ${packages.length} packages to ${saveRes.filePath}`,
      });
      return { success: true, content, savedPath: saveRes.filePath };
    }
  );

  ipcMain.handle(IPC_CHANNELS.PYPI_SEARCH, async (_e, query: string) => {
    return pypiService.searchPackages(query);
  });

  ipcMain.handle(IPC_CHANNELS.PYPI_PACKAGE_INFO, async (_e, packageName: string) => {
    return pypiService.getPackageInfo(packageName);
  });

  ipcMain.handle(IPC_CHANNELS.OP_CANCEL, async (_e, operationId: string) => {
    return cancelStreamingCommand(operationId);
  });

  ipcMain.handle(IPC_CHANNELS.LOG_GET_ALL, async () => activityLog.getAll());
  ipcMain.handle(IPC_CHANNELS.LOG_CLEAR, async () => {
    activityLog.clear();
  });
  ipcMain.handle(IPC_CHANNELS.LOG_EXPORT, async (_e, format: 'txt' | 'json') => {
    const saveRes = await dialog.showSaveDialog(mainWindow!, {
      title: 'Export Activity Log',
      defaultPath: `venvvault-log.${format}`,
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { success: false };
    }
    await fs.writeFile(saveRes.filePath, activityLog.formatExport(format), 'utf8');
    return { success: true, savedPath: saveRes.filePath };
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, async () => settingsService.load());
  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, async (_e, partial: Partial<AppSettings>) =>
    settingsService.update(partial)
  );
  ipcMain.handle(IPC_CHANNELS.SETTINGS_PICK_FOLDER, async (_e, title?: string) => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      title: title || 'Select Folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });
  ipcMain.handle(IPC_CHANNELS.SETTINGS_PICK_REQUIREMENTS, async () => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      title: 'Select requirements.txt File',
      properties: ['openFile'],
      filters: [
        { name: 'Requirements Files', extensions: ['txt', 'in', 'lock'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const filePath = res.filePaths[0];
    const content = await fs.readFile(filePath, 'utf8');
    return { filePath, content };
  });

  ipcMain.handle(IPC_CHANNELS.TERM_CREATE_OR_GET, async (_e, envId: string) => {
    const env = getEnvOrThrow(envId);
    const info = await terminalService.createOrGetSession(env);
    env.isActive = true;
    return info;
  });
  ipcMain.handle(IPC_CHANNELS.TERM_WRITE, async (_e, envId: string, data: string) => {
    terminalService.write(envId, data);
  });
  ipcMain.handle(IPC_CHANNELS.TERM_RESIZE, async (_e, envId: string, cols: number, rows: number) => {
    terminalService.resize(envId, cols, rows);
  });
  ipcMain.handle(IPC_CHANNELS.TERM_RESTART, async (_e, envId: string) => {
    const env = getEnvOrThrow(envId);
    return terminalService.restartSession(env);
  });
  ipcMain.handle(IPC_CHANNELS.TERM_CLOSE, async (_e, envId: string) => {
    terminalService.closeSession(envId);
    const env = envCache.get(envId);
    if (env) env.isActive = false;
  });
  ipcMain.handle(IPC_CHANNELS.TERM_GET_BUFFER, async (_e, envId: string) => {
    return terminalService.getBuffer(envId);
  });

  ipcMain.handle(IPC_CHANNELS.APP_OPEN_EXTERNAL, async (_e, url: string) => {
    if (!/^https?:\/\//i.test(url)) return false;
    await shell.openExternal(url);
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.APP_PLATFORM, async () => process.platform);

  ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE, () => {
    mainWindow?.minimize();
  });
  ipcMain.handle(IPC_CHANNELS.WINDOW_MAXIMIZE_TOGGLE, () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
    return mainWindow.isMaximized();
  });
  ipcMain.handle(IPC_CHANNELS.WINDOW_CLOSE, () => {
    mainWindow?.close();
  });
  ipcMain.handle(IPC_CHANNELS.WINDOW_IS_MAXIMIZED, () => {
    return mainWindow?.isMaximized() ?? false;
  });
}

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.venvvault.app');
  }
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setIcon(path.join(app.getAppPath(), 'assets', 'icon.png'));
  }
  settingsService = new SettingsService(app.getPath('userData'));
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  terminalService.closeAll();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
