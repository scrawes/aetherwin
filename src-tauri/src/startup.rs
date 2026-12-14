use crate::models::StartupEntry;
use crate::storage::append_audit_log;
use crate::telemetry::is_elevated;
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, KEY_WRITE, REG_BINARY};
use winreg::{RegKey, RegValue};

const RUN_SUBKEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const APPROVED_RUN_SUBKEY: &str =
    r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";

fn estimate_impact(name: &str, cmd: &str) -> String {
    let combined = format!("{} {}", name.to_lowercase(), cmd.to_lowercase());
    if combined.contains("steam")
        || combined.contains("epic")
        || combined.contains("discord")
        || combined.contains("teams")
        || combined.contains("onedrive")
        || combined.contains("adobe")
        || combined.contains("spotify")
        || combined.contains("riot")
        || combined.contains("overwolf")
    {
        "high".to_string()
    } else if combined.contains("update")
        || combined.contains("helper")
        || combined.contains("tray")
        || combined.contains("nvidia")
    {
        "medium".to_string()
    } else {
        "low".to_string()
    }
}

fn is_startup_approved(root: &RegKey, name: &str) -> bool {
    let Ok(approved) = root.open_subkey_with_flags(APPROVED_RUN_SUBKEY, KEY_READ) else {
        return true;
    };
    if let Ok(raw) = approved.get_raw_value(name) {
        if let Some(&first_byte) = raw.bytes.first() {
            // Windows StartupApproved: 0x02 / 0x06 = enabled, 0x03 / 0x07 = disabled
            return first_byte == 0x02 || first_byte == 0x06 || first_byte == 0x00;
        }
    }
    true
}

fn read_scope(root: RegKey, scope: &str) -> Vec<StartupEntry> {
    let mut entries = Vec::new();
    let Ok(run_key) = root.open_subkey_with_flags(RUN_SUBKEY, KEY_READ) else {
        return entries;
    };
    for item in run_key.enum_values().flatten() {
        let (name, _val) = item;
        let command = run_key
            .get_value::<String, _>(&name)
            .unwrap_or_default()
            .trim_matches('\0')
            .to_string();
        let enabled = is_startup_approved(&root, &name);
        let impact = estimate_impact(&name, &command);
        entries.push(StartupEntry {
            id: format!("{scope}::{name}"),
            name,
            command,
            scope: scope.to_string(),
            enabled,
            impact,
        });
    }
    entries
}

pub fn list_startup_entries() -> Vec<StartupEntry> {
    let mut all = read_scope(RegKey::predef(HKEY_CURRENT_USER), "HKCU");
    all.extend(read_scope(RegKey::predef(HKEY_LOCAL_MACHINE), "HKLM"));
    all.sort_by_key(|a| a.name.to_lowercase());
    all
}

pub fn set_startup_enabled(scope: &str, name: &str, enabled: bool) -> Result<StartupEntry, String> {
    if scope == "HKLM" && !is_elevated() {
        return Err("Administrator privileges are required to modify HKLM startup items.".into());
    }

    let root = if scope == "HKLM" {
        RegKey::predef(HKEY_LOCAL_MACHINE)
    } else {
        RegKey::predef(HKEY_CURRENT_USER)
    };

    let (approved, _) = root
        .create_subkey(APPROVED_RUN_SUBKEY)
        .map_err(|e| format!("Failed opening StartupApproved: {e}"))?;

    // Standard 12-byte Windows 11 StartupApproved binary flag
    let mut bytes = [0u8; 12];
    bytes[0] = if enabled { 0x02 } else { 0x03 };
    let val = RegValue {
        vtype: REG_BINARY,
        bytes: bytes.to_vec(),
    };
    approved
        .set_raw_value(name, &val)
        .map_err(|e| format!("Failed updating startup state: {e}"))?;

    append_audit_log(
        "manual",
        "startup",
        format!(
            "{} startup app: {}",
            if enabled { "Enabled" } else { "Disabled" },
            name
        ),
        format!("Updated Windows StartupApproved flag in {scope}"),
        true,
    );

    let command = root
        .open_subkey_with_flags(RUN_SUBKEY, KEY_READ)
        .ok()
        .and_then(|k| k.get_value::<String, _>(name).ok())
        .unwrap_or_default();

    Ok(StartupEntry {
        id: format!("{scope}::{name}"),
        name: name.to_string(),
        impact: estimate_impact(name, &command),
        command,
        scope: scope.to_string(),
        enabled,
    })
}

pub fn delete_startup_entry(scope: &str, name: &str) -> Result<(), String> {
    if scope == "HKLM" && !is_elevated() {
        return Err("Administrator privileges are required to delete HKLM startup entries.".into());
    }
    let root = if scope == "HKLM" {
        RegKey::predef(HKEY_LOCAL_MACHINE)
    } else {
        RegKey::predef(HKEY_CURRENT_USER)
    };
    let key = root
        .open_subkey_with_flags(RUN_SUBKEY, KEY_WRITE)
        .map_err(|e| format!("Failed opening Run key: {e}"))?;
    key.delete_value(name)
        .map_err(|e| format!("Failed deleting startup value '{name}': {e}"))?;
    if let Ok(approved) = root.open_subkey_with_flags(APPROVED_RUN_SUBKEY, KEY_WRITE) {
        let _ = approved.delete_value(name);
    }
    append_audit_log(
        "manual",
        "startup",
        format!("Permanently deleted startup app: {name}"),
        format!("Removed from {scope}\\...\\Run"),
        true,
    );
    Ok(())
}

pub fn set_aetherwin_autostart(enable: bool) -> Result<(), String> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if enable {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let cmd = format!("\"{}\" --minimized", exe.to_string_lossy());
        let (key, _) = hkcu
            .create_subkey(RUN_SUBKEY)
            .map_err(|e| format!("Could not open Run key: {e}"))?;
        key.set_value("AetherWin", &cmd)
            .map_err(|e| format!("Could not write autostart value: {e}"))?;
    } else if let Ok(key) = hkcu.open_subkey_with_flags(RUN_SUBKEY, KEY_WRITE) {
        let _ = key.delete_value("AetherWin");
    }
    Ok(())
}
