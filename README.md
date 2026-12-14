<div align="center">

<img src="public/aetherwin-logo.svg" alt="AetherWin Logo" width="88" height="88" />

# AetherWin

**Modern, Open-Source Windows 11 Performance, Cleanup & Background Coordination Hub**

[![License: MIT](https://img.shields.io/badge/License-MIT-22d3ee.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows%2011-0078D4.svg)](https://www.microsoft.com/windows/windows-11)
[![Built with Tauri v2](https://img.shields.io/badge/Core-Tauri%20v2%20%2B%20Rust-f97316.svg)](https://v2.tauri.app)
[![UI](https://img.shields.io/badge/UI-React%2019%20%2B%20Tailwind%20v4-38bdf8.svg)](https://react.dev)

[English](README.md) · [Türkçe](README.tr.md)

</div>

---

## Why AetherWin?

Most PC "optimizers" are closed-source, ad-ridden Electron wrappers that consume 300+ MB of RAM in the background while making opaque, irreversible registry changes.

**AetherWin** takes the opposite engineering approach:

- **Native Rust + Win32 Core (Tauri v2):** Uses Windows 11's built-in WebView2 only while the hub window is open, and drops into a whisper-quiet Rust background coordinator thread in the system tray when closed.
- **100% Transparent & Reversible:** Every single Windows 11 Registry tweak is backed up to JSON (`%LOCALAPPDATA%\AetherWin\tweak_backups.json`) before modification, supports **1-click rollback**, **Revert All**, and **Windows System Restore Point** creation.
- **Zero Telemetry, Zero Ads, Open Source (MIT):** Inspect every target path, registry key, and Win32 API call directly in the source code.

---

## Screenshots

| Security Shield & Threat Hunter | Customizable Desktop Overlay (BT + Media) |
| :---: | :---: |
| ![Security Shield](docs/screenshots/06_security.png) | ![Desktop Overlay](docs/screenshots/07_overlay.png) |

| Overview Hub | Performance Mode & Power Plans |
| :---: | :---: |
| ![Overview Hub](docs/screenshots/01_overview.png) | ![Performance Mode](docs/screenshots/02_performance.png) |

| Smart Junk & Cache Cleaner | Network & System Care |
| :---: | :---: |
| ![Smart Junk Cleaner](docs/screenshots/03_cleaner.png) | ![Network and System Care](docs/screenshots/04_maintenance.png) |

<p align="center">
  <img src="docs/screenshots/05_tweaks.png" alt="Windows 11 Optimum System Tweaks — Obsidian Dark Theme" width="85%" />
</p>

---

## Key Features

### 1. Overview Hub & Real-Time Telemetry
- Live **System Health Score (0–100)** calculated from CPU load, RAM pressure, and disk capacity.
- Real-time CPU & RAM sparkline monitors, storage drive usage bars, and one-click **Smart Boost**, **RAM Optimize**, and **Background Sweep** actions.

### 2. Performance Mode & Windows 11 Power Schemes
- Instant switching between **Balanced**, **Performance / Game Mode**, and **Eco Efficiency** profiles.
- Unlocks Windows 11's hidden **Ultimate Performance** power plan with one click.
- Remembers your previous power plan and restores it automatically when leaving Performance Mode.

### 3. Smart Junk & Cache Cleaner (Dry-Run First)
- Scans and previews exact sizes and file counts before deleting anything:
  - User Temp (`%TEMP%`), System Temp (`C:\Windows\Temp`), Windows Update download cache, Prefetch, Crash Dumps & WER archives, Explorer Thumbnail caches, DirectX / NVIDIA / AMD GPU Shader caches, Recycle Bin (`SHEmptyRecycleBinW`), and Browser caches (Chrome, Edge, Brave, Firefox).
- **Strict privacy guarantee:** Passwords, cookies, bookmarks, and browsing history are **never** touched.
- Expandable path inspector on every category.

### 4. Background App Guardian & Win32 EcoQoS
- Hard-protected Windows system process list (`csrss.exe`, `lsass.exe`, `explorer.exe`, `dwm.exe`, Defender, etc.) that can never be terminated or throttled.
- Apply native **Windows 11 Efficiency Mode (EcoQoS)** via `SetProcessInformation(ProcessPowerThrottling)` to background bloat without killing apps.
- Safe RAM working-set optimization via Win32 `EmptyWorkingSet`.
- User-customizable **Protected Whitelist**.

### 5. Power-User Windows 11 Tweaks + Safety Net
- 14 curated, documented Windows 11 optimizations across **Gaming**, **Performance**, **UI**, **Privacy**, and **Network** (Game Mode, Game DVR off, HAGS, UWP Background restriction, 20ms Menu Delay, Classic Context Menu, Bing Start Search off, Telemetry minimization, Network Throttling off, etc.).
- Automatic pre-change JSON backup + **1-click Revert** + **Create Windows System Restore Point** + **1-click Restart as Administrator**.

### 6. Windows 11 Startup Manager
- Non-destructively toggles `HKCU` and `HKLM` startup apps via Windows 11's native `StartupApproved\Run` binary flags.

### 7. Autonomous Background Coordinator (Auto-Pilot) & System Tray
- **Auto Game / Heavy App Detection:** Automatically engages Performance Mode & boosts priority when watched games or creative tools launch, then restores Balanced Mode on exit.
- **Auto RAM Guard:** Trims idle background working sets when memory pressure crosses your configured threshold.
- **Auto EcoQoS:** Keeps known background bloat in Windows 11 Efficiency Mode.
- **System Tray Quick Actions** + complete **Audit Log** of every manual and autonomous action.
- **Bilingual UI:** Instant **Turkish (TR) / English (EN)** toggle.

---

## Architecture

```text
aetherwin/
├── src/                      # React 19 + TypeScript + Tailwind CSS v4 Hub UI
│   ├── components/           # Custom Win11 Titlebar, Sidebar, Sparklines, Toast
│   ├── views/                # Overview, Performance, Cleaner, Processes, Tweaks, Startup, Coordinator
│   └── lib/                  # Typed Tauri IPC bridge, TR/EN i18n, formatters
└── src-tauri/                # Native Rust + Win32 System Engine
    └── src/
        ├── telemetry.rs      # Real-time CPU/RAM/Disk & UAC elevation checks
        ├── cleaner.rs        # Safe junk scanner & cleaner + SHEmptyRecycleBinW
        ├── processes.rs      # Process guard, EcoQoS (Win32), EmptyWorkingSet
        ├── performance.rs    # Power plans (locale-independent GUID parser) & profiles
        ├── tweaks.rs         # Registry engine with JSON backups, rollback & Restore Points
        ├── startup.rs        # Native Windows StartupApproved manager
        ├── coordinator.rs    # Autonomous low-footprint background Auto-Pilot thread
        └── storage.rs        # Local JSON settings, backups & audit trail
```

---

## Development & Building from Source

### Prerequisites
- **Windows 11** (x64)
- **Rust** (1.80+ with `x86_64-pc-windows-msvc` toolchain & Visual Studio C++ Build Tools)
- **Node.js** (20+)

### Run in Development Mode
```powershell
npm install
npm run tauri dev
```

### Build Production Installer (NSIS `.exe` & `.msi`)
```powershell
npm run tauri build
```

### Run Automated Checks
```powershell
npm run typecheck
npm run build
cd src-tauri
cargo test
```

---

## Contributing & Security

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) before opening a pull request.

## License

Licensed under the [MIT License](LICENSE).
