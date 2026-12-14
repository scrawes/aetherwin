use crate::models::{AuditLogEntry, CoordinatorSettings, TweakBackupEntry};
use chrono::Utc;
use directories::ProjectDirs;
use parking_lot::Mutex;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::OnceLock;

static LOG_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn log_lock() -> &'static Mutex<()> {
    LOG_LOCK.get_or_init(|| Mutex::new(()))
}

pub fn app_data_dir() -> PathBuf {
    if let Some(proj) = ProjectDirs::from("io.github", "AetherWin", "AetherWin") {
        let dir = proj.data_local_dir().to_path_buf();
        let _ = fs::create_dir_all(&dir);
        return dir;
    }
    let fallback = std::env::temp_dir().join("AetherWin");
    let _ = fs::create_dir_all(&fallback);
    fallback
}

fn settings_path() -> PathBuf {
    app_data_dir().join("settings.json")
}

fn backups_path() -> PathBuf {
    app_data_dir().join("tweak_backups.json")
}

fn audit_log_path() -> PathBuf {
    app_data_dir().join("audit_log.json")
}

pub fn load_settings() -> CoordinatorSettings {
    let path = settings_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<CoordinatorSettings>(&raw) {
            return parsed;
        }
    }
    let defaults = CoordinatorSettings::default();
    let _ = save_settings(&defaults);
    defaults
}

pub fn save_settings(settings: &CoordinatorSettings) -> Result<(), String> {
    let path = settings_path();
    let content = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Failed to serialize settings: {e}"))?;
    fs::write(path, content).map_err(|e| format!("Failed to write settings: {e}"))
}

pub fn load_backups() -> HashMap<String, TweakBackupEntry> {
    let path = backups_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<HashMap<String, TweakBackupEntry>>(&raw) {
            return parsed;
        }
    }
    HashMap::new()
}

pub fn save_backups(backups: &HashMap<String, TweakBackupEntry>) -> Result<(), String> {
    let path = backups_path();
    let content = serde_json::to_string_pretty(backups)
        .map_err(|e| format!("Failed to serialize backups: {e}"))?;
    fs::write(path, content).map_err(|e| format!("Failed to write backups: {e}"))
}

pub fn load_audit_logs() -> Vec<AuditLogEntry> {
    let path = audit_log_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<Vec<AuditLogEntry>>(&raw) {
            return parsed;
        }
    }
    Vec::new()
}

pub fn append_audit_log(
    source: &str,
    category: &str,
    title: impl Into<String>,
    details: impl Into<String>,
    success: bool,
) {
    let _guard = log_lock().lock();
    let mut logs = load_audit_logs();
    let now = Utc::now();
    let entry = AuditLogEntry {
        id: format!("{}-{}", now.timestamp_millis(), logs.len()),
        timestamp: now.to_rfc3339(),
        source: source.to_string(),
        category: category.to_string(),
        title: title.into(),
        details: details.into(),
        success,
    };
    logs.insert(0, entry);
    if logs.len() > 250 {
        logs.truncate(250);
    }
    if let Ok(content) = serde_json::to_string_pretty(&logs) {
        let _ = fs::write(audit_log_path(), content);
    }
}

pub fn clear_audit_logs() -> Result<(), String> {
    let _guard = log_lock().lock();
    let empty: Vec<AuditLogEntry> = Vec::new();
    let content = serde_json::to_string_pretty(&empty).map_err(|e| e.to_string())?;
    fs::write(audit_log_path(), content).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_settings_are_sensible() {
        let s = CoordinatorSettings::default();
        assert!(s.auto_pilot_enabled);
        assert!(s.ram_trim_threshold_percent >= 70 && s.ram_trim_threshold_percent <= 95);
        assert!(!s.watched_heavy_apps.is_empty());
    }
}
