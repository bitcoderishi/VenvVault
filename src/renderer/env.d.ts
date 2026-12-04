import type { VenvVaultAPI } from '../shared/ipc';

declare global {
  interface Window {
    venvVault: VenvVaultAPI;
  }
}

export {};
