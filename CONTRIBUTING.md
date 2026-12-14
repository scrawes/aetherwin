# Contributing to AetherWin

Thank you for considering contributing to **AetherWin**! We welcome bug reports, new Windows 11 optimization tweaks, localization improvements, and performance enhancements.

## Core Engineering Principles

1. **Safety First:** Every system tweak MUST support deterministic backup and 1-click rollback. Never introduce destructive registry deletions or break core Windows 11 security services (Windows Defender, Windows Update core services, UAC).
2. **Low Footprint:** Keep the background coordinator lightweight. Avoid adding heavy runtime dependencies or polling loops that waste CPU wakeups.
3. **Full Transparency:** Cleaners must strictly target documented cache/temp directories and never touch user data, browser passwords, or cookies.
4. **Bilingual Parity:** Any user-facing UI string or tweak must include both English (`en`) and Turkish (`tr`) translations.

## Submitting a Pull Request

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Run verification checks locally:
   ```powershell
   npm run typecheck
   npm run build
   cd src-tauri && cargo test
   ```
3. Open a Pull Request describing the motivation, Windows 11 build tested on, and safety/rollback behavior.
