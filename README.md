<div align="center">
  <img src="assets/icon.png" alt="VenvVault Logo" width="84" height="84" />
  <h1>VenvVault</h1>
  <p><strong>A modern, cross-platform desktop application for managing Python installations, virtual environments, packages, and activated terminal sessions.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Electron-36-47848F?style=flat-square&logo=electron&logoColor=white" alt="Electron" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/License-MIT-dc2626?style=flat-square" alt="MIT License" />
  </p>
</div>

---

## Overview

**VenvVault** removes the guesswork from managing multiple Python environments. It automatically discovers global, user, Conda, and project virtual environments across your system, lets you inspect and update packages safely via `python -m pip`, and gives each environment its own auto-activated integrated terminal.

## Features

### Environment Discovery & Lifecycle
- **Automatic Discovery**: Detects global/system Python installations, user-installed Python versions (`py -0p`, `where.exe`/`which`, standard install directories, `pyenv`, `uv`), Conda environments (`conda info --json`), Poetry virtualenvs, and project `.venv`/`venv`/`virtualenv` folders.
- **Custom Scan Folders**: Add or remove custom project directories from the UI and configure scan depth.
- **Health & Alias Filtering**: Filters out Windows Store App Execution Alias stubs (`Microsoft\WindowsApps\python*.exe`) and surfaces broken or pip-less environments without crashing.
- **Create & Delete Venvs**: Create new virtual environments from any discovered Python interpreter (with optional `pip` upgrade and initial packages) and delete virtual environments only after explicit name confirmation.
- **Environment Inspector**: View interpreter path, base prefix, `pip` version, `site-packages` path, disk usage, package statistics, and `pyvenv.cfg` contents, or open the environment folder directly in your native file explorer.

### Package Management & PyPI
- **Searchable, Sortable Package Table**: View package name, installed version, latest available version, update status, location, summary, and homepage links.
- **Explicit Interpreter Execution**: Every package command runs via `<targetPython> -m pip ...` with `shell: false`—never bare `pip` or ambient shell state.
- **Install & Version Control**:
  - Manual pip specification input supporting `requests`, `django==5.1.2`, `pandas>=2.0`, extras, Git URLs, and local paths.
  - Built-in **Search PyPI** modal with live metadata and release version picker.
  - Multi-select uninstall, single/selected/all-outdated upgrades, force reinstall, downgrade/version selection, and copy package name actions.
- **Live Streaming & Safety**: Streams real-time `stdout`/`stderr` output with cancellation support, classifies common pip/OS/network errors (PEP 668, permissions, offline, invalid spec), and always warns before modifying global/system Python installations.

### Integrated Terminal & Activity Log
- **Auto-Activated Per-Environment Terminal**: Powered by `@xterm/xterm` and `@lydell/node-pty` (with automatic `child_process` fallback), opening automatically inside the selected environment (`PATH`, `VIRTUAL_ENV`, `CONDA_PREFIX`) while preserving scrollback per environment.
- **Quick Command Bar**: One-click `pip list`, `pip list --outdated`, `pip install <pkg>`, `pip uninstall <pkg>`, `pip freeze`, and `Export requirements`.
- **Activity Log**: Timestamped `INFO`, `CMD`, `SUCCESS`, `WARN`, and `ERROR` entries with level filtering, live pip console output, clipboard copy, and `.txt` / `.json` export.

### Updates, Import/Export & UI
- **Safe Update Checks**: Check updates for the selected environment or across all healthy environments (`pip list --outdated --format=json`), displaying sidebar outdated badges. Packages are never upgraded automatically.
- **Export & Import**: Export inventories to `requirements.txt`, `requirements.lock`, `JSON`, or `CSV` (save to disk or copy to clipboard), and preview/install from `requirements.txt`.
- **Custom Frameless Desktop UI**: Custom window controls (minimize, maximize/restore, close), matching app & taskbar icons, and **Light** (default) + **Dark** crimson-red themes.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Desktop Shell | Electron 36 (`contextIsolation: true`, typed IPC `contextBridge`) |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons |
| Terminal | `@xterm/xterm`, `@xterm/addon-fit`, `@lydell/node-pty` |
| Testing | Vitest (unit + real Python venv integration tests) |

---

## Project Structure

```text
VenvVault/
├── assets/                     # App & taskbar icons (icon.png, icon.ico)
├── public/                     # Static assets served by Vite
├── scripts/
│   └── launch-electron.js      # Cross-platform Electron launcher (clears ELECTRON_RUN_AS_NODE)
├── src/
│   ├── shared/
│   │   ├── types.ts            # Shared TypeScript domain interfaces
│   │   └── ipc.ts              # Typed IPC channels and VenvVaultAPI contract
│   ├── main/
│   │   ├── main.ts             # Electron BrowserWindow, frameless controls, IPC handlers
│   │   ├── preload.ts          # Secure contextBridge preload API
│   │   └── services/
│   │       ├── activityLogService.ts
│   │       ├── commandRunner.ts
│   │       ├── discoveryService.ts
│   │       ├── pipService.ts
│   │       ├── pypiService.ts
│   │       ├── settingsService.ts
│   │       └── terminalService.ts
│   └── renderer/
│       ├── App.tsx             # Main layout & state orchestration
│       ├── main.tsx            # React root + RootErrorBoundary
│       ├── index.css           # Tailwind CSS v4 & xterm styling
│       ├── utils/formatters.ts
│       └── components/         # HeaderBar, Sidebar, PackageToolbar, PackageTable,
│                               # OperationBanner, BottomDrawer, TerminalPanel,
│                               # ActivityLogPanel, and modals/
└── tests/                      # Vitest unit & integration test suites
```

---

## Getting Started

### Prerequisites
- **Node.js** 20+ and **npm**
- **Python** 3.8+ installed on your machine (for local environment discovery and management)

### Installation

```bash
git clone <your-repo-url>
cd VenvVault
npm install
```

> **Note for npm 11+ users:** If npm blocks install scripts for `electron` or `esbuild`, approve them before launching:
> ```bash
> npm approve-scripts
> ```

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server with HMR and launch Electron |
| `npm run build` | Build production renderer (`dist/`) and main process (`dist-electron/`) |
| `npm start` | Build and launch the production Electron app |
| `npm run dist:win` | Package Windows installer (`VenvVault-Setup-*.exe`) and portable `.exe` into `release/` |
| `npm run dist` | Package distributable for the current OS into `release/` |
| `npm run typecheck` | Run TypeScript typechecking for both renderer and main/shared code |
| `npm test` | Run the Vitest unit and integration test suite |
| `npm run test:watch` | Run Vitest in watch mode |

---

## License

This project is licensed under the [MIT License](package.json).
