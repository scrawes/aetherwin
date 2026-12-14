use crate::models::{
    RegistryBackupValue, RestorePointResult, TweakActionResult, TweakBackupEntry, TweakItem,
};
use crate::storage::{append_audit_log, load_backups, save_backups};
use crate::telemetry::is_elevated;
use chrono::Utc;
use std::process::Command;
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, KEY_WRITE};
use winreg::RegKey;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Clone)]
enum RegTargetVal {
    Dword(u32),
    Sz(&'static str),
    KeyOnlyEmptyDefault,
}

#[derive(Clone)]
struct RegOp {
    hive: &'static str, // "HKCU" | "HKLM"
    subkey: &'static str,
    value_name: &'static str,
    apply_value: RegTargetVal,
    default_revert_value: Option<RegTargetVal>,
}

struct TweakSpec {
    id: &'static str,
    category: &'static str,
    title_en: &'static str,
    title_tr: &'static str,
    description_en: &'static str,
    description_tr: &'static str,
    impact_en: &'static str,
    impact_tr: &'static str,
    risk: &'static str,
    requires_admin: bool,
    ops: Vec<RegOp>,
}

fn tweak_specs() -> Vec<TweakSpec> {
    vec![
        TweakSpec {
            id: "game_mode_on",
            category: "gaming",
            title_en: "Enable Windows 11 Game Mode",
            title_tr: "Windows 11 Oyun Modunu Etkinleştir",
            description_en: "Prioritizes foreground games and suppresses background Windows Update activity during play.",
            description_tr: "Ön plandaki oyunlara öncelik verir ve oyun sırasında arka plan güncelleme yükünü baskılar.",
            impact_en: "Steadier frame times in games",
            impact_tr: "Oyunlarda daha stabil kare süreleri",
            risk: "safe",
            requires_admin: false,
            ops: vec![RegOp {
                hive: "HKCU",
                subkey: r"Software\Microsoft\GameBar",
                value_name: "AutoGameModeEnabled",
                apply_value: RegTargetVal::Dword(1),
                default_revert_value: Some(RegTargetVal::Dword(0)),
            }],
        },
        TweakSpec {
            id: "disable_game_dvr",
            category: "gaming",
            title_en: "Disable Xbox Game DVR Background Capture",
            title_tr: "Xbox Game DVR Arka Plan Kaydını Kapat",
            description_en: "Stops continuous background video buffering by Game DVR to free GPU encoder and VRAM.",
            description_tr: "Game DVR'ın sürekli arka plan video kaydını durdurarak GPU ve VRAM yükünü azaltır.",
            impact_en: "+3–8% FPS & lower input lag",
            impact_tr: "+%3–8 FPS ve daha düşük giriş gecikmesi",
            risk: "safe",
            requires_admin: false,
            ops: vec![
                RegOp {
                    hive: "HKCU",
                    subkey: r"System\GameConfigStore",
                    value_name: "GameDVR_Enabled",
                    apply_value: RegTargetVal::Dword(0),
                    default_revert_value: Some(RegTargetVal::Dword(1)),
                },
                RegOp {
                    hive: "HKCU",
                    subkey: r"Software\Microsoft\Windows\CurrentVersion\GameDVR",
                    value_name: "AppCaptureEnabled",
                    apply_value: RegTargetVal::Dword(0),
                    default_revert_value: Some(RegTargetVal::Dword(1)),
                },
            ],
        },
        TweakSpec {
            id: "hw_gpu_scheduling",
            category: "gaming",
            title_en: "Hardware-Accelerated GPU Scheduling (HAGS)",
            title_tr: "Donanım Hızlandırmalı GPU Zamanlama (HAGS)",
            description_en: "Offloads GPU frame scheduling from the CPU to the GPU hardware scheduler (reboot required).",
            description_tr: "GPU kare zamanlamasını CPU'dan GPU donanımına aktarır (yeniden başlatma gerekir).",
            impact_en: "Lower CPU overhead & enables DLSS Frame Gen",
            impact_tr: "Daha düşük CPU yükü ve DLSS Frame Gen desteği",
            risk: "moderate",
            requires_admin: true,
            ops: vec![RegOp {
                hive: "HKLM",
                subkey: r"SYSTEM\CurrentControlSet\Control\GraphicsDrivers",
                value_name: "HwSchMode",
                apply_value: RegTargetVal::Dword(2),
                default_revert_value: Some(RegTargetVal::Dword(1)),
            }],
        },
        TweakSpec {
            id: "disable_background_apps",
            category: "performance",
            title_en: "Restrict UWP Store Background Apps",
            title_tr: "UWP Mağaza Arka Plan Uygulamalarını Kısıtla",
            description_en: "Prevents idle Microsoft Store apps from waking up, syncing, and consuming RAM in the background.",
            description_tr: "Boştaki Microsoft Store uygulamalarının arka planda uyanıp RAM ve CPU harcamasını engeller.",
            impact_en: "Lower idle RAM & CPU wakeups",
            impact_tr: "Daha düşük boşta RAM ve CPU kullanımı",
            risk: "safe",
            requires_admin: false,
            ops: vec![RegOp {
                hive: "HKCU",
                subkey: r"Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications",
                value_name: "GlobalUserDisabled",
                apply_value: RegTargetVal::Dword(1),
                default_revert_value: Some(RegTargetVal::Dword(0)),
            }],
        },
        TweakSpec {
            id: "menu_show_delay",
            category: "ui",
            title_en: "Snappy UI Menu Response (20ms)",
            title_tr: "Hızlı Menü Tepki Süresi (20ms)",
            description_en: "Reduces Windows Explorer context & hover menu animation delay from 400ms to 20ms.",
            description_tr: "Windows menü açılma gecikmesini varsayılan 400ms yerine 20ms seviyesine indirir.",
            impact_en: "Noticeably snappier desktop feel",
            impact_tr: "Çok daha akıcı ve tepkisel masaüstü hissi",
            risk: "safe",
            requires_admin: false,
            ops: vec![RegOp {
                hive: "HKCU",
                subkey: r"Control Panel\Desktop",
                value_name: "MenuShowDelay",
                apply_value: RegTargetVal::Sz("20"),
                default_revert_value: Some(RegTargetVal::Sz("400")),
            }],
        },
        TweakSpec {
            id: "fast_shutdown",
            category: "performance",
            title_en: "Faster App Shutdown Timeout",
            title_tr: "Hızlı Kapanış Zaman Aşımı",
            description_en: "Reduces the wait timeout for unresponsive apps during Windows shutdown/restart to 2 seconds.",
            description_tr: "Windows kapanırken yanıt vermeyen uygulamalar için bekleme süresini 2 saniyeye düşürür.",
            impact_en: "Quicker system restarts & shutdowns",
            impact_tr: "Daha hızlı sistem kapanışı ve yeniden başlatma",
            risk: "safe",
            requires_admin: false,
            ops: vec![RegOp {
                hive: "HKCU",
                subkey: r"Control Panel\Desktop",
                value_name: "WaitToKillAppTimeout",
                apply_value: RegTargetVal::Sz("2000"),
                default_revert_value: Some(RegTargetVal::Sz("20000")),
            }],
        },
        TweakSpec {
            id: "disable_transparency_perf",
            category: "ui",
            title_en: "Disable Window Transparency Effects",
            title_tr: "Pencere Şeffaflık Efektlerini Kapat",
            description_en: "Turns off DWM Acrylic/Mica blur compositing across Windows 11 for reduced GPU compositing load.",
            description_tr: "GPU kompozitör yükünü azaltmak için Windows 11 genelindeki bulanıklık/şeffaflık efektlerini kapatır.",
            impact_en: "Lower DWM GPU usage & longer battery",
            impact_tr: "Daha düşük DWM GPU yükü ve pil tasarrufu",
            risk: "safe",
            requires_admin: false,
            ops: vec![RegOp {
                hive: "HKCU",
                subkey: r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
                value_name: "EnableTransparency",
                apply_value: RegTargetVal::Dword(0),
                default_revert_value: Some(RegTargetVal::Dword(1)),
            }],
        },
        TweakSpec {
            id: "disable_taskbar_widgets",
            category: "ui",
            title_en: "Disable Taskbar Widgets & News Feed",
            title_tr: "Görev Çubuğu Widget ve Haber Akışını Kapat",
            description_en: "Stops the Edge WebView-powered Windows 11 Widgets feed from consuming background memory.",
            description_tr: "Arka planda bellek tüketen Windows 11 Görev Çubuğu Widget akışını devre dışı bırakır.",
            impact_en: "Saves ~150–300 MB idle RAM",
            impact_tr: "Boşta ~150–300 MB RAM tasarrufu",
            risk: "safe",
            requires_admin: false,
            ops: vec![RegOp {
                hive: "HKCU",
                subkey: r"Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced",
                value_name: "TaskbarDa",
                apply_value: RegTargetVal::Dword(0),
                default_revert_value: Some(RegTargetVal::Dword(1)),
            }],
        },
        TweakSpec {
            id: "disable_bing_search",
            category: "privacy",
            title_en: "Disable Bing Web Results in Start Menu",
            title_tr: "Başlat Menüsünde Bing Web Aramalarını Kapat",
            description_en: "Keeps Windows 11 Start Menu search strictly local — faster results and zero web search telemetry.",
            description_tr: "Başlat Menüsü aramasını sadece yerel dosya ve uygulamalarla sınırlar, anında sonuç verir.",
            impact_en: "Instant Start search + better privacy",
            impact_tr: "Anında Başlat araması + yüksek gizlilik",
            risk: "safe",
            requires_admin: false,
            ops: vec![RegOp {
                hive: "HKCU",
                subkey: r"Software\Policies\Microsoft\Windows\Explorer",
                value_name: "DisableSearchBoxSuggestions",
                apply_value: RegTargetVal::Dword(1),
                default_revert_value: None,
            }],
        },
        TweakSpec {
            id: "disable_advertising_id",
            category: "privacy",
            title_en: "Disable Windows Advertising ID",
            title_tr: "Windows Reklam Kimliğini Devre Dışı Bırak",
            description_en: "Stops Windows and apps from tracking your unique advertising identifier across sessions.",
            description_tr: "Windows ve uygulamaların benzersiz reklam kimliği üzerinden profilleme yapmasını engeller.",
            impact_en: "Stronger OS-level privacy",
            impact_tr: "Daha güçlü sistem düzeyi gizlilik",
            risk: "safe",
            requires_admin: false,
            ops: vec![RegOp {
                hive: "HKCU",
                subkey: r"Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo",
                value_name: "Enabled",
                apply_value: RegTargetVal::Dword(0),
                default_revert_value: Some(RegTargetVal::Dword(1)),
            }],
        },
        TweakSpec {
            id: "classic_context_menu",
            category: "ui",
            title_en: "Classic Full Windows 11 Right-Click Menu",
            title_tr: "Klasik Tam Sağ Tık Menüsünü Etkinleştir",
            description_en: "Bypasses the 'Show more options' extra click in Windows 11 File Explorer (takes effect after Explorer restart).",
            description_tr: "Windows 11'de 'Daha fazla seçenek göster' adımını kaldırarak tam sağ tık menüsünü doğrudan açar.",
            impact_en: "Faster File Explorer power-user workflow",
            impact_tr: "Dosya Gezgini'nde daha hızlı iş akışı",
            risk: "safe",
            requires_admin: false,
            ops: vec![RegOp {
                hive: "HKCU",
                subkey: r"Software\Classes\CLSID\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\InprocServer32",
                value_name: "",
                apply_value: RegTargetVal::KeyOnlyEmptyDefault,
                default_revert_value: None,
            }],
        },
        TweakSpec {
            id: "disable_telemetry",
            category: "privacy",
            title_en: "Minimize Windows Diagnostic Telemetry",
            title_tr: "Windows Tanılama Telemetrisini En Aza İndir",
            description_en: "Sets Windows DataCollection AllowTelemetry policy to minimum required level (0).",
            description_tr: "Windows veri toplama telemetrisini minimum zorunlu seviyeye (0) çeker.",
            impact_en: "Less background telemetry network & disk I/O",
            impact_tr: "Daha az arka plan telemetri ağ ve disk trafiği",
            risk: "moderate",
            requires_admin: true,
            ops: vec![RegOp {
                hive: "HKLM",
                subkey: r"SOFTWARE\Policies\Microsoft\Windows\DataCollection",
                value_name: "AllowTelemetry",
                apply_value: RegTargetVal::Dword(0),
                default_revert_value: None,
            }],
        },
        TweakSpec {
            id: "network_throttling_off",
            category: "network",
            title_en: "Disable Multimedia Network Throttling",
            title_tr: "Multimedya Ağ Kısıtlamasını (Throttling) Kapat",
            description_en: "Removes Windows 11's 10 packets/ms network throttle during multimedia playback for lower ping jitter.",
            description_tr: "Ağ paket kısıtlamasını kaldırarak çevrimiçi oyunlarda ve VoIP'te daha stabil ping sağlar.",
            impact_en: "Lower latency jitter in online games",
            impact_tr: "Çevrimiçi oyunlarda daha düşük ping dalgalanması",
            risk: "advanced",
            requires_admin: true,
            ops: vec![RegOp {
                hive: "HKLM",
                subkey: r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile",
                value_name: "NetworkThrottlingIndex",
                apply_value: RegTargetVal::Dword(0xFFFF_FFFF),
                default_revert_value: Some(RegTargetVal::Dword(10)),
            }],
        },
        TweakSpec {
            id: "power_throttling_off",
            category: "performance",
            title_en: "Disable Global CPU Power Throttling",
            title_tr: "Genel CPU Güç Kısıtlamasını Kapat",
            description_en: "Prevents aggressive Windows power throttling on desktop PCs for maximum sustained clock speeds.",
            description_tr: "Masaüstü sistemlerde agresif CPU frekans düşürmeyi engelleyerek kararlı saat hızı sağlar.",
            impact_en: "Consistent peak CPU clocks (best for desktops)",
            impact_tr: "Kararlı maksimum CPU frekansı (masaüstü için ideal)",
            risk: "advanced",
            requires_admin: true,
            ops: vec![RegOp {
                hive: "HKLM",
                subkey: r"SYSTEM\CurrentControlSet\Control\Power\PowerThrottling",
                value_name: "PowerThrottlingOff",
                apply_value: RegTargetVal::Dword(1),
                default_revert_value: Some(RegTargetVal::Dword(0)),
            }],
        },
    ]
}

fn root_hive(hive: &str) -> RegKey {
    if hive == "HKLM" {
        RegKey::predef(HKEY_LOCAL_MACHINE)
    } else {
        RegKey::predef(HKEY_CURRENT_USER)
    }
}

fn is_op_applied(op: &RegOp) -> bool {
    let root = root_hive(op.hive);
    let Ok(key) = root.open_subkey_with_flags(op.subkey, KEY_READ) else {
        return false;
    };
    match op.apply_value {
        RegTargetVal::Dword(expected) => key
            .get_value::<u32, _>(op.value_name)
            .map(|v| v == expected)
            .unwrap_or(false),
        RegTargetVal::Sz(expected) => key
            .get_value::<String, _>(op.value_name)
            .map(|v| v.trim() == expected)
            .unwrap_or(false),
        RegTargetVal::KeyOnlyEmptyDefault => true,
    }
}

fn capture_op_backup(op: &RegOp) -> RegistryBackupValue {
    let root = root_hive(op.hive);
    match op.apply_value {
        RegTargetVal::Dword(_) => {
            let existing = root
                .open_subkey_with_flags(op.subkey, KEY_READ)
                .ok()
                .and_then(|k| k.get_value::<u32, _>(op.value_name).ok());
            RegistryBackupValue {
                hive: op.hive.to_string(),
                subkey: op.subkey.to_string(),
                value_name: op.value_name.to_string(),
                existed: existing.is_some(),
                value_type: "dword".to_string(),
                dword_val: existing,
                string_val: None,
            }
        }
        RegTargetVal::Sz(_) => {
            let existing = root
                .open_subkey_with_flags(op.subkey, KEY_READ)
                .ok()
                .and_then(|k| k.get_value::<String, _>(op.value_name).ok());
            RegistryBackupValue {
                hive: op.hive.to_string(),
                subkey: op.subkey.to_string(),
                value_name: op.value_name.to_string(),
                existed: existing.is_some(),
                value_type: "string".to_string(),
                dword_val: None,
                string_val: existing,
            }
        }
        RegTargetVal::KeyOnlyEmptyDefault => {
            let exists = root.open_subkey_with_flags(op.subkey, KEY_READ).is_ok();
            RegistryBackupValue {
                hive: op.hive.to_string(),
                subkey: op.subkey.to_string(),
                value_name: op.value_name.to_string(),
                existed: exists,
                value_type: "key_only".to_string(),
                dword_val: None,
                string_val: None,
            }
        }
    }
}

pub fn list_tweaks() -> Vec<TweakItem> {
    let backups = load_backups();
    tweak_specs()
        .into_iter()
        .map(|spec| {
            let is_applied = spec.ops.iter().all(is_op_applied);
            let reg_path = spec
                .ops
                .first()
                .map(|o| format!("{}\\{}", o.hive, o.subkey))
                .unwrap_or_default();
            TweakItem {
                id: spec.id.to_string(),
                category: spec.category.to_string(),
                title_en: spec.title_en.to_string(),
                title_tr: spec.title_tr.to_string(),
                description_en: spec.description_en.to_string(),
                description_tr: spec.description_tr.to_string(),
                impact_en: spec.impact_en.to_string(),
                impact_tr: spec.impact_tr.to_string(),
                risk: spec.risk.to_string(),
                requires_admin: spec.requires_admin,
                registry_path: reg_path,
                is_applied,
                has_backup: backups.contains_key(spec.id),
            }
        })
        .collect()
}

pub fn apply_tweak(tweak_id: &str) -> TweakActionResult {
    let Some(spec) = tweak_specs().into_iter().find(|s| s.id == tweak_id) else {
        return TweakActionResult {
            tweak_id: tweak_id.to_string(),
            applied: false,
            success: false,
            message: "Unknown tweak identifier.".into(),
        };
    };

    if spec.requires_admin && !is_elevated() {
        return TweakActionResult {
            tweak_id: tweak_id.to_string(),
            applied: false,
            success: false,
            message: "Administrator privileges required for this HKLM system tweak.".into(),
        };
    }

    // Save original values before first mutation
    let mut backups = load_backups();
    if !backups.contains_key(tweak_id) {
        let entries: Vec<RegistryBackupValue> = spec.ops.iter().map(capture_op_backup).collect();
        backups.insert(
            tweak_id.to_string(),
            TweakBackupEntry {
                tweak_id: tweak_id.to_string(),
                captured_at: Utc::now().to_rfc3339(),
                entries,
            },
        );
        let _ = save_backups(&backups);
    }

    for op in &spec.ops {
        let root = root_hive(op.hive);
        let (key, _) = match root.create_subkey(op.subkey) {
            Ok(pair) => pair,
            Err(e) => {
                return TweakActionResult {
                    tweak_id: tweak_id.to_string(),
                    applied: false,
                    success: false,
                    message: format!("Registry write failed ({}): {e}", op.subkey),
                };
            }
        };

        let write_res = match op.apply_value {
            RegTargetVal::Dword(v) => key.set_value(op.value_name, &v),
            RegTargetVal::Sz(v) => key.set_value(op.value_name, &v),
            RegTargetVal::KeyOnlyEmptyDefault => key.set_value("", &""),
        };
        if let Err(e) = write_res {
            return TweakActionResult {
                tweak_id: tweak_id.to_string(),
                applied: false,
                success: false,
                message: format!("Failed setting {}: {e}", op.value_name),
            };
        }
    }

    append_audit_log(
        "manual",
        "tweak",
        format!("Applied: {}", spec.title_en),
        "Original Windows registry state backed up for 1-click rollback",
        true,
    );

    TweakActionResult {
        tweak_id: tweak_id.to_string(),
        applied: true,
        success: true,
        message: format!("Applied '{}' with backup saved.", spec.title_en),
    }
}

pub fn revert_tweak(tweak_id: &str) -> TweakActionResult {
    let Some(spec) = tweak_specs().into_iter().find(|s| s.id == tweak_id) else {
        return TweakActionResult {
            tweak_id: tweak_id.to_string(),
            applied: false,
            success: false,
            message: "Unknown tweak identifier.".into(),
        };
    };

    if spec.requires_admin && !is_elevated() {
        return TweakActionResult {
            tweak_id: tweak_id.to_string(),
            applied: true,
            success: false,
            message: "Administrator privileges required to revert this HKLM tweak.".into(),
        };
    }

    let mut backups = load_backups();
    if let Some(backup) = backups.get(tweak_id) {
        for entry in &backup.entries {
            let root = root_hive(&entry.hive);
            if entry.value_type == "key_only" {
                if !entry.existed {
                    let _ = root.delete_subkey_all(&entry.subkey);
                    // Also clean parent CLSID if classic_context_menu
                    if entry.subkey.ends_with(r"\InprocServer32") {
                        let parent = entry.subkey.trim_end_matches(r"\InprocServer32");
                        let _ = root.delete_subkey_all(parent);
                    }
                }
                continue;
            }
            if entry.existed {
                if let Ok((key, _)) = root.create_subkey(&entry.subkey) {
                    if let Some(v) = entry.dword_val {
                        let _ = key.set_value(&entry.value_name, &v);
                    } else if let Some(ref s) = entry.string_val {
                        let _ = key.set_value(&entry.value_name, s);
                    }
                }
            } else if let Ok(key) = root.open_subkey_with_flags(&entry.subkey, KEY_WRITE) {
                let _ = key.delete_value(&entry.value_name);
            }
        }
        backups.remove(tweak_id);
        let _ = save_backups(&backups);
    } else {
        // Fallback to Windows defaults if user toggled without prior backup
        for op in &spec.ops {
            let root = root_hive(op.hive);
            if matches!(op.apply_value, RegTargetVal::KeyOnlyEmptyDefault) {
                let _ = root.delete_subkey_all(op.subkey);
                if op.subkey.ends_with(r"\InprocServer32") {
                    let parent = op.subkey.trim_end_matches(r"\InprocServer32");
                    let _ = root.delete_subkey_all(parent);
                }
                continue;
            }
            match &op.default_revert_value {
                Some(RegTargetVal::Dword(v)) => {
                    if let Ok((key, _)) = root.create_subkey(op.subkey) {
                        let _ = key.set_value(op.value_name, v);
                    }
                }
                Some(RegTargetVal::Sz(s)) => {
                    if let Ok((key, _)) = root.create_subkey(op.subkey) {
                        let _ = key.set_value(op.value_name, s);
                    }
                }
                _ => {
                    if let Ok(key) = root.open_subkey_with_flags(op.subkey, KEY_WRITE) {
                        let _ = key.delete_value(op.value_name);
                    }
                }
            }
        }
    }

    append_audit_log(
        "manual",
        "tweak",
        format!("Reverted: {}", spec.title_en),
        "Restored original Windows 11 setting",
        true,
    );

    TweakActionResult {
        tweak_id: tweak_id.to_string(),
        applied: false,
        success: true,
        message: format!("Reverted '{}' to original state.", spec.title_en),
    }
}

pub fn apply_recommended_tweaks() -> Vec<TweakActionResult> {
    let admin = is_elevated();
    let mut results = Vec::new();
    for spec in tweak_specs() {
        if spec.risk == "safe" && (!spec.requires_admin || admin) {
            results.push(apply_tweak(spec.id));
        }
    }
    results
}

pub fn revert_all_tweaks() -> Vec<TweakActionResult> {
    let backups = load_backups();
    let ids: Vec<String> = backups.keys().cloned().collect();
    ids.into_iter().map(|id| revert_tweak(&id)).collect()
}

pub fn create_restore_point(label: Option<String>) -> RestorePointResult {
    let now = Utc::now().to_rfc3339();
    if !is_elevated() {
        return RestorePointResult {
            success: false,
            message: "Administrator privileges are required to create a Windows System Restore Point. Use 'Restart as Admin' first.".into(),
            created_at: now,
        };
    }

    let desc = label
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "AetherWin Pre-Optimization Snapshot".to_string())
        .replace(['\'', '"'], "");

    let ps_script = format!(
        "Enable-ComputerRestore -Drive 'C:\\' -ErrorAction SilentlyContinue; Checkpoint-Computer -Description '{}' -RestorePointType MODIFY_SETTINGS",
        desc
    );

    let mut cmd = Command::new("powershell");
    cmd.args(["-NoProfile", "-NonInteractive", "-Command", &ps_script]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    match cmd.output() {
        Ok(out) if out.status.success() => {
            append_audit_log(
                "manual",
                "restore",
                "System Restore Point Created",
                format!("Snapshot '{desc}' saved to Windows System Protection"),
                true,
            );
            RestorePointResult {
                success: true,
                message: format!("Windows System Restore Point '{desc}' created successfully."),
                created_at: now,
            }
        }
        Ok(out) => {
            let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
            let friendly = if err.to_lowercase().contains("frequency") || err.contains("1440") {
                "Windows limits restore points to once per 24 hours (a recent restore point already exists).".to_string()
            } else if err.is_empty() {
                "Could not create restore point. Ensure System Protection is enabled on drive C:.".to_string()
            } else {
                err
            };
            append_audit_log("manual", "restore", "Restore Point Skipped", &friendly, false);
            RestorePointResult {
                success: false,
                message: friendly,
                created_at: now,
            }
        }
        Err(e) => RestorePointResult {
            success: false,
            message: format!("Failed invoking PowerShell: {e}"),
            created_at: now,
        },
    }
}

pub fn relaunch_as_admin() -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_str = exe.to_string_lossy().replace('\'', "''");
    let mut cmd = Command::new("powershell");
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        &format!("Start-Process -FilePath '{}' -Verb RunAs", exe_str),
    ]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd.spawn().map_err(|e| format!("UAC relaunch failed: {e}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tweak_specs_ids_are_unique() {
        let specs = tweak_specs();
        assert!(specs.len() >= 12);
        let mut ids: Vec<&str> = specs.iter().map(|s| s.id).collect();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), specs.len());
    }
}
