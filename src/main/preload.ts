import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS, type VenvVaultAPI } from '../shared/ipc';

const api: VenvVaultAPI = {
  scanEnvironments: () => ipcRenderer.invoke(IPC_CHANNELS.ENV_SCAN),
  createEnvironment: (options) => ipcRenderer.invoke(IPC_CHANNELS.ENV_CREATE, options),
  deleteEnvironment: (envId) => ipcRenderer.invoke(IPC_CHANNELS.ENV_DELETE, envId),
  openEnvironmentFolder: (envId) => ipcRenderer.invoke(IPC_CHANNELS.ENV_OPEN_FOLDER, envId),
  computeDiskUsage: (envId) => ipcRenderer.invoke(IPC_CHANNELS.ENV_COMPUTE_DISK_USAGE, envId),

  listPackages: (envId) => ipcRenderer.invoke(IPC_CHANNELS.PKG_LIST, envId),
  checkUpdates: (envId) => ipcRenderer.invoke(IPC_CHANNELS.PKG_CHECK_UPDATES, envId),
  checkAllUpdates: () => ipcRenderer.invoke(IPC_CHANNELS.PKG_CHECK_ALL_UPDATES),
  installPackageSpec: (envId, specInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.PKG_INSTALL, envId, specInput),
  uninstallPackages: (envId, packageNames) =>
    ipcRenderer.invoke(IPC_CHANNELS.PKG_UNINSTALL, envId, packageNames),
  upgradePackages: (envId, packageNames) =>
    ipcRenderer.invoke(IPC_CHANNELS.PKG_UPGRADE, envId, packageNames),
  reinstallPackage: (envId, packageName, version) =>
    ipcRenderer.invoke(IPC_CHANNELS.PKG_REINSTALL, envId, packageName, version),
  installRequirementsFile: (envId, filePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.PKG_INSTALL_REQUIREMENTS, envId, filePath),
  exportPackages: (envId, format, packages, copyOnly) =>
    ipcRenderer.invoke(IPC_CHANNELS.PKG_EXPORT, envId, format, packages, copyOnly),

  searchPyPi: (query) => ipcRenderer.invoke(IPC_CHANNELS.PYPI_SEARCH, query),
  getPyPiPackageInfo: (packageName) =>
    ipcRenderer.invoke(IPC_CHANNELS.PYPI_PACKAGE_INFO, packageName),

  cancelOperation: (operationId) => ipcRenderer.invoke(IPC_CHANNELS.OP_CANCEL, operationId),
  onOperationEvent: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: Parameters<typeof cb>[0]) => cb(payload);
    ipcRenderer.on(IPC_CHANNELS.OP_EVENT, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.OP_EVENT, handler);
  },
  onOperationOutput: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: Parameters<typeof cb>[0]) => cb(payload);
    ipcRenderer.on(IPC_CHANNELS.OP_OUTPUT, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.OP_OUTPUT, handler);
  },

  getActivityLogs: () => ipcRenderer.invoke(IPC_CHANNELS.LOG_GET_ALL),
  clearActivityLogs: () => ipcRenderer.invoke(IPC_CHANNELS.LOG_CLEAR),
  exportActivityLogs: (format) => ipcRenderer.invoke(IPC_CHANNELS.LOG_EXPORT, format),
  onActivityLogAdded: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: Parameters<typeof cb>[0]) => cb(payload);
    ipcRenderer.on(IPC_CHANNELS.LOG_ADDED, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.LOG_ADDED, handler);
  },

  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
  updateSettings: (partial) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, partial),
  pickFolder: (title) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_PICK_FOLDER, title),
  pickRequirementsFile: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_PICK_REQUIREMENTS),

  createOrGetTerminal: (envId) => ipcRenderer.invoke(IPC_CHANNELS.TERM_CREATE_OR_GET, envId),
  writeTerminal: (envId, data) => ipcRenderer.invoke(IPC_CHANNELS.TERM_WRITE, envId, data),
  resizeTerminal: (envId, cols, rows) =>
    ipcRenderer.invoke(IPC_CHANNELS.TERM_RESIZE, envId, cols, rows),
  restartTerminal: (envId) => ipcRenderer.invoke(IPC_CHANNELS.TERM_RESTART, envId),
  closeTerminal: (envId) => ipcRenderer.invoke(IPC_CHANNELS.TERM_CLOSE, envId),
  getTerminalBuffer: (envId) => ipcRenderer.invoke(IPC_CHANNELS.TERM_GET_BUFFER, envId),
  onTerminalData: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: Parameters<typeof cb>[0]) => cb(payload);
    ipcRenderer.on(IPC_CHANNELS.TERM_DATA, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.TERM_DATA, handler);
  },
  onTerminalExit: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: Parameters<typeof cb>[0]) => cb(payload);
    ipcRenderer.on(IPC_CHANNELS.TERM_EXIT, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.TERM_EXIT, handler);
  },

  openExternalUrl: (url) => ipcRenderer.invoke(IPC_CHANNELS.APP_OPEN_EXTERNAL, url),
  getPlatform: () => ipcRenderer.invoke(IPC_CHANNELS.APP_PLATFORM),

  minimizeWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MINIMIZE),
  toggleMaximizeWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MAXIMIZE_TOGGLE),
  closeWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_CLOSE),
  isWindowMaximized: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_IS_MAXIMIZED),
  onWindowMaximizedChanged: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, isMaximized: boolean) => cb(isMaximized);
    ipcRenderer.on(IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, handler);
  },
};

contextBridge.exposeInMainWorld('venvVault', api);
