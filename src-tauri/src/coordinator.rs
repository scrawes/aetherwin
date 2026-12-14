use crate::models::{CoordinatorSettings, CoordinatorStatus, PerformanceMode, SecurityAlertEvent};
use crate::performance::{current_mode, set_performance_mode};
use crate::processes::{
    boost_process_priority, is_protected_name, throttle_background_bloat_eco, trim_ram_working_sets,
};
use crate::security::{has_suspicious_command_pattern, push_live_alert};
use crate::storage::{append_audit_log, load_settings, save_settings};
use chrono::Utc;
use parking_lot::Mutex;
use std::collections::HashSet;
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter};
use winreg::enums::{HKEY_CURRENT_USER, KEY_READ};
use winreg::RegKey;

pub struct CoordinatorState {
    pub settings: Mutex<CoordinatorSettings>,
    pub status: Mutex<CoordinatorStatus>,
}

impl CoordinatorState {
    pub fn new() -> Self {
        let settings = load_settings();
        let enabled = settings.auto_pilot_enabled;
        Self {
            settings: Mutex::new(settings),
            status: Mutex::new(CoordinatorStatus {
                running: true,
                auto_pilot_enabled: enabled,
                current_mode: PerformanceMode::Balanced,
                detected_heavy_app: None,
                total_auto_optimizations: 0,
                total_ram_reclaimed_bytes: 0,
                last_action_summary: None,
                last_tick_at: None,
            }),
        }
    }

    pub fn get_settings(&self) -> CoordinatorSettings {
        self.settings.lock().clone()
    }

    pub fn update_settings(
        &self,
        new_settings: CoordinatorSettings,
    ) -> Result<CoordinatorSettings, String> {
        save_settings(&new_settings)?;
        {
            let mut s = self.settings.lock();
            *s = new_settings.clone();
        }
        {
            let mut st = self.status.lock();
            st.auto_pilot_enabled = new_settings.auto_pilot_enabled;
        }
        Ok(new_settings)
    }

    pub fn get_status(&self) -> CoordinatorStatus {
        let mut st = self.status.lock().clone();
        st.current_mode = current_mode();
        st
    }
}

fn snapshot_hkcu_run_names() -> HashSet<String> {
    let mut set = HashSet::new();
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if let Ok(key) =
        hkcu.open_subkey_with_flags(r"Software\Microsoft\Windows\CurrentVersion\Run", KEY_READ)
    {
        for (name, _) in key.enum_values().flatten() {
            set.insert(name);
        }
    }
    set
}

pub fn spawn_background_coordinator(app_handle: AppHandle, state: Arc<CoordinatorState>) {
    thread::Builder::new()
        .name("aetherwin-coordinator".to_string())
        .spawn(move || {
            let mut sys = System::new();
            let mut last_ram_trim = Instant::now() - Duration::from_secs(600);
            let mut last_eco_sweep = Instant::now() - Duration::from_secs(120);
            let mut auto_boosted_app: Option<String> = None;

            // Active Security Shield baselines (processes + HKCU Run keys)
            let mut seen_pids: HashSet<u32> = HashSet::new();
            sys.refresh_processes_specifics(
                ProcessesToUpdate::All,
                true,
                ProcessRefreshKind::nothing(),
            );
            for pid in sys.processes().keys() {
                seen_pids.insert(pid.as_u32());
            }
            let mut baseline_run_keys = snapshot_hkcu_run_names();

            loop {
                let settings = state.get_settings();
                let poll_secs = settings.poll_interval_seconds.clamp(3, 60);

                {
                    let mut st = state.status.lock();
                    st.auto_pilot_enabled = settings.auto_pilot_enabled;
                    st.current_mode = current_mode();
                    st.last_tick_at = Some(Utc::now().to_rfc3339());
                }

                let need_procs = settings.auto_pilot_enabled || settings.active_shield_enabled;
                if need_procs {
                    sys.refresh_memory();
                    sys.refresh_processes_specifics(
                        ProcessesToUpdate::All,
                        true,
                        ProcessRefreshKind::everything().without_environ(),
                    );
                }

                // === ACTIVE SECURITY SHIELD ===
                if settings.active_shield_enabled {
                    let whitelist_lower: HashSet<String> = settings
                        .user_whitelist
                        .iter()
                        .map(|s| s.to_lowercase())
                        .collect();
                    let self_pid = std::process::id();

                    // A) Watch newly spawned processes for suspicious Temp/Public/LOLBin execution
                    let mut current_pids = HashSet::new();
                    for (pid, proc_info) in sys.processes() {
                        let pid_u32 = pid.as_u32();
                        current_pids.insert(pid_u32);
                        if pid_u32 <= 4 || pid_u32 == self_pid || seen_pids.contains(&pid_u32) {
                            continue;
                        }
                        let name = proc_info.name().to_string_lossy().to_string();
                        let lower_name = name.to_lowercase();
                        if is_protected_name(&lower_name) || whitelist_lower.contains(&lower_name) {
                            continue;
                        }
                        let exe_path = proc_info
                            .exe()
                            .map(|p| p.to_string_lossy().to_string())
                            .unwrap_or_default();
                        let cmd_str = proc_info
                            .cmd()
                            .iter()
                            .map(|s| s.to_string_lossy().to_string())
                            .collect::<Vec<_>>()
                            .join(" ");
                        let combined = format!("{exe_path} {cmd_str}");

                        if let Some((risk, reason_en, _)) = has_suspicious_command_pattern(&combined)
                        {
                            let mut auto_blocked = false;
                            if risk == "critical" && settings.auto_terminate_critical_threats {
                                auto_blocked = proc_info.kill();
                            }
                            let alert = SecurityAlertEvent {
                                id: format!("sec-{}", Utc::now().timestamp_millis()),
                                timestamp: Utc::now().to_rfc3339(),
                                title: if auto_blocked {
                                    format!("Blocked suspicious process: {name}")
                                } else {
                                    format!("Suspicious process detected: {name}")
                                },
                                details: format!("{reason_en} (PID {pid_u32})"),
                                risk_level: risk.to_string(),
                                exe_name: name.clone(),
                                auto_blocked,
                            };
                            push_live_alert(alert.clone());
                            append_audit_log(
                                "autopilot",
                                "security",
                                &alert.title,
                                &alert.details,
                                true,
                            );
                            let _ = app_handle.emit("security-alert", alert);
                        }
                    }
                    seen_pids = current_pids;

                    // B) Startup Registry Guard — alert if a new HKCU Run entry appears unexpectedly
                    let current_run_keys = snapshot_hkcu_run_names();
                    for added in current_run_keys.difference(&baseline_run_keys) {
                        if added.eq_ignore_ascii_case("AetherWin") {
                            continue;
                        }
                        let alert = SecurityAlertEvent {
                            id: format!("reg-{}", Utc::now().timestamp_millis()),
                            timestamp: Utc::now().to_rfc3339(),
                            title: format!("New Startup Entry Added: {added}"),
                            details: "An application added itself to HKCU\\...\\Run startup registry".into(),
                            risk_level: "high".to_string(),
                            exe_name: added.clone(),
                            auto_blocked: false,
                        };
                        push_live_alert(alert.clone());
                        append_audit_log(
                            "autopilot",
                            "security",
                            &alert.title,
                            &alert.details,
                            true,
                        );
                        let _ = app_handle.emit("security-alert", alert);
                    }
                    baseline_run_keys = current_run_keys;
                }

                // === PERFORMANCE AUTO-PILOT ===
                if settings.auto_pilot_enabled {
                    let total_mem = sys.total_memory().max(1);
                    let used_mem = sys.used_memory();
                    let ram_pct = (used_mem as f64 / total_mem as f64) * 100.0;

                    if settings.auto_game_boost {
                        let watched: HashSet<String> = settings
                            .watched_heavy_apps
                            .iter()
                            .map(|a| a.to_lowercase())
                            .collect();

                        let mut matched: Option<(u32, String)> = None;
                        for (pid, p) in sys.processes() {
                            let name = p.name().to_string_lossy().to_string();
                            if watched.contains(&name.to_lowercase()) {
                                matched = Some((pid.as_u32(), name));
                                break;
                            }
                        }

                        match (matched, auto_boosted_app.clone()) {
                            (Some((pid, app_name)), None) => {
                                let _ = boost_process_priority(pid);
                                if current_mode() != PerformanceMode::Performance {
                                    let perf = set_performance_mode(
                                        PerformanceMode::Performance,
                                        &settings,
                                        "autopilot",
                                        Some(app_name.clone()),
                                    );
                                    let mut st = state.status.lock();
                                    st.detected_heavy_app = Some(app_name.clone());
                                    st.current_mode = perf.mode;
                                    st.total_auto_optimizations += 1;
                                    st.total_ram_reclaimed_bytes = st
                                        .total_ram_reclaimed_bytes
                                        .saturating_add(perf.last_ram_reclaimed_bytes);
                                    st.last_action_summary = Some(format!(
                                        "Auto-Pilot engaged Performance Mode for {app_name}"
                                    ));
                                } else {
                                    let mut st = state.status.lock();
                                    st.detected_heavy_app = Some(app_name.clone());
                                }
                                auto_boosted_app = Some(app_name);
                                let _ = app_handle.emit("coordinator-update", state.get_status());
                            }
                            (None, Some(prev_app)) => {
                                auto_boosted_app = None;
                                if current_mode() == PerformanceMode::Performance {
                                    let perf = set_performance_mode(
                                        PerformanceMode::Balanced,
                                        &settings,
                                        "autopilot",
                                        None,
                                    );
                                    let mut st = state.status.lock();
                                    st.detected_heavy_app = None;
                                    st.current_mode = perf.mode;
                                    st.last_action_summary = Some(format!(
                                        "{prev_app} exited — restored Balanced Mode"
                                    ));
                                } else {
                                    let mut st = state.status.lock();
                                    st.detected_heavy_app = None;
                                }
                                let _ = app_handle.emit("coordinator-update", state.get_status());
                            }
                            _ => {}
                        }
                    }

                    if settings.auto_ram_trim_enabled
                        && ram_pct >= settings.ram_trim_threshold_percent as f64
                        && last_ram_trim.elapsed() >= Duration::from_secs(300)
                    {
                        let res = trim_ram_working_sets(&settings, "autopilot");
                        last_ram_trim = Instant::now();
                        let mut st = state.status.lock();
                        st.total_auto_optimizations += 1;
                        st.total_ram_reclaimed_bytes = st
                            .total_ram_reclaimed_bytes
                            .saturating_add(res.reclaimed_bytes);
                        st.last_action_summary = Some(format!(
                            "Auto RAM Guard reclaimed {:.1} MB at {:.0}% usage",
                            res.reclaimed_bytes as f64 / (1024.0 * 1024.0),
                            ram_pct
                        ));
                        drop(st);
                        let _ = app_handle.emit("coordinator-update", state.get_status());
                    }

                    if settings.auto_eco_qos_bloat
                        && last_eco_sweep.elapsed() >= Duration::from_secs(60)
                    {
                        let throttled = throttle_background_bloat_eco(&settings);
                        last_eco_sweep = Instant::now();
                        if throttled > 0 {
                            append_audit_log(
                                "autopilot",
                                "process",
                                format!("EcoQoS applied to {throttled} background apps"),
                                "Windows 11 Efficiency Mode reduced background CPU/power draw",
                                true,
                            );
                            let mut st = state.status.lock();
                            st.total_auto_optimizations += 1;
                            st.last_action_summary = Some(format!(
                                "EcoQoS Efficiency Mode applied to {throttled} background apps"
                            ));
                            drop(st);
                            let _ = app_handle.emit("coordinator-update", state.get_status());
                        }
                    }
                }

                thread::sleep(Duration::from_secs(poll_secs));
            }
        })
        .expect("Failed to spawn AetherWin background coordinator thread");
}
