use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskInfo {
    pub name: String,
    pub mount_point: String,
    pub file_system: String,
    pub total_bytes: u64,
    pub available_bytes: u64,
    pub used_bytes: u64,
    pub usage_percent: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemTelemetry {
    pub cpu_usage: f32,
    pub cpu_brand: String,
    pub cpu_cores: usize,
    pub cpu_frequency_mhz: u64,
    pub gpu_name: String,
    pub ram_total_bytes: u64,
    pub ram_used_bytes: u64,
    pub ram_available_bytes: u64,
    pub ram_usage_percent: f32,
    pub swap_total_bytes: u64,
    pub swap_used_bytes: u64,
    pub net_rx_bytes_sec: u64,
    pub net_tx_bytes_sec: u64,
    pub uptime_seconds: u64,
    pub os_name: String,
    pub os_version: String,
    pub host_name: String,
    pub process_count: usize,
    pub disks: Vec<DiskInfo>,
    pub health_score: u8,
    pub is_admin: bool,
    pub timestamp: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessEntry {
    pub pid: u32,
    pub name: String,
    pub memory_bytes: u64,
    pub cpu_usage: f32,
    pub category: String, // "protected" | "background_bloat" | "heavy_app" | "user_app"
    pub is_protected: bool,
    pub is_whitelisted: bool,
    pub eco_mode_applied: bool,
    pub exe_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessActionResult {
    pub success: bool,
    pub affected_count: usize,
    pub reclaimed_bytes: u64,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanerCategory {
    pub id: String,
    pub name_en: String,
    pub name_tr: String,
    pub description_en: String,
    pub description_tr: String,
    pub risk: String, // "safe" | "moderate"
    pub requires_admin: bool,
    pub paths: Vec<String>,
    pub size_bytes: u64,
    pub file_count: usize,
    pub recommended: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanResult {
    pub freed_bytes: u64,
    pub deleted_files: usize,
    pub skipped_files: usize,
    pub categories_cleaned: Vec<String>,
    pub errors: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PowerPlanInfo {
    pub guid: String,
    pub name: String,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PerformanceMode {
    Balanced,
    Performance,
    Eco,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PerformanceState {
    pub mode: PerformanceMode,
    pub active_power_plan: Option<PowerPlanInfo>,
    pub available_plans: Vec<PowerPlanInfo>,
    pub previous_plan_guid: Option<String>,
    pub auto_activated_by: Option<String>,
    pub last_ram_reclaimed_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TweakItem {
    pub id: String,
    pub category: String, // "performance" | "gaming" | "privacy" | "ui" | "network"
    pub title_en: String,
    pub title_tr: String,
    pub description_en: String,
    pub description_tr: String,
    pub impact_en: String,
    pub impact_tr: String,
    pub risk: String, // "safe" | "moderate" | "advanced"
    pub requires_admin: bool,
    pub registry_path: String,
    pub is_applied: bool,
    pub has_backup: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TweakBackupEntry {
    pub tweak_id: String,
    pub captured_at: String,
    pub entries: Vec<RegistryBackupValue>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegistryBackupValue {
    pub hive: String, // "HKCU" | "HKLM"
    pub subkey: String,
    pub value_name: String,
    pub existed: bool,
    pub value_type: String, // "dword" | "string" | "key_only"
    pub dword_val: Option<u32>,
    pub string_val: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TweakActionResult {
    pub tweak_id: String,
    pub applied: bool,
    pub success: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestorePointResult {
    pub success: bool,
    pub message: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MaintenanceResult {
    pub success: bool,
    pub action: String,
    pub message: String,
    pub detail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LatencyResult {
    pub target: String,
    pub avg_ms: Option<f32>,
    pub reachable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupEntry {
    pub id: String,
    pub name: String,
    pub command: String,
    pub scope: String, // "HKCU" | "HKLM"
    pub enabled: bool,
    pub impact: String, // "high" | "medium" | "low"
}

fn default_theme() -> String {
    "light".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CoordinatorSettings {
    pub language: String, // "en" | "tr"
    #[serde(default = "default_theme")]
    pub theme: String, // "light" | "dark"
    pub auto_pilot_enabled: bool,
    pub auto_game_boost: bool,
    pub auto_ram_trim_enabled: bool,
    pub ram_trim_threshold_percent: u8,
    pub auto_eco_qos_bloat: bool,
    pub close_bloat_on_performance_mode: bool,
    pub minimize_to_tray_on_close: bool,
    pub start_with_windows: bool,
    pub poll_interval_seconds: u64,
    pub watched_heavy_apps: Vec<String>,
    pub user_whitelist: Vec<String>,
}

impl Default for CoordinatorSettings {
    fn default() -> Self {
        Self {
            language: "tr".to_string(),
            theme: "light".to_string(),
            auto_pilot_enabled: true,
            auto_game_boost: true,
            auto_ram_trim_enabled: true,
            ram_trim_threshold_percent: 82,
            auto_eco_qos_bloat: true,
            close_bloat_on_performance_mode: false,
            minimize_to_tray_on_close: true,
            start_with_windows: false,
            poll_interval_seconds: 5,
            watched_heavy_apps: vec![
                "cs2.exe".into(),
                "valorant-win64-shipping.exe".into(),
                "cyberpunk2077.exe".into(),
                "eldenring.exe".into(),
                "gta5.exe".into(),
                "r5apex.exe".into(),
                "fortniteclient-win64-shipping.exe".into(),
                "league of legends.exe".into(),
                "dota2.exe".into(),
                "blender.exe".into(),
                "adobe premiere pro.exe".into(),
                "afterfx.exe".into(),
                "obs64.exe".into(),
                "unrealeditor.exe".into(),
                "davinci resolve.exe".into(),
            ],
            user_whitelist: vec![
                "discord.exe".into(),
                "spotify.exe".into(),
                "code.exe".into(),
            ],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CoordinatorStatus {
    pub running: bool,
    pub auto_pilot_enabled: bool,
    pub current_mode: PerformanceMode,
    pub detected_heavy_app: Option<String>,
    pub total_auto_optimizations: u64,
    pub total_ram_reclaimed_bytes: u64,
    pub last_action_summary: Option<String>,
    pub last_tick_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditLogEntry {
    pub id: String,
    pub timestamp: String,
    pub source: String, // "manual" | "autopilot" | "system"
    pub category: String, // "cleaner" | "performance" | "process" | "tweak" | "startup" | "restore" | "maintenance"
    pub title: String,
    pub details: String,
    pub success: bool,
}
