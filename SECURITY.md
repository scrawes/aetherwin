# Security Policy

## Safety & Transparency Guarantees

Because **AetherWin** interacts with Windows 11 processes, power schemes, temporary folders, and registry keys, we maintain strict safety boundaries:

- **Protected System Processes:** Core Windows processes (`csrss.exe`, `lsass.exe`, `winlogon.exe`, `explorer.exe`, `dwm.exe`, `MsMpEng.exe`, etc.) are hardcoded as protected and cannot be terminated or throttled.
- **Reversible Registry Changes:** Every tweak snapshots existing registry values into `%LOCALAPPDATA%\AetherWin\tweak_backups.json` prior to modification.
- **No Network Telemetry:** AetherWin makes zero outbound analytics or telemetry requests.
- **Least Privilege:** Runs cleanly as a standard user for daily monitoring, RAM optimization, user temp cleaning, and HKCU tweaks; prompts for UAC elevation only when explicitly requested by the user for HKLM tweaks or System Restore Points.

## Reporting a Vulnerability

If you discover a security issue or unsafe system mutation path, please open a private security advisory on GitHub rather than a public issue so we can resolve it promptly.
