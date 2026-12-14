use crate::models::{CoordinatorSettings, CoordinatorStatus, PerformanceMode};
use crate::performance::{current_mode, set_performance_mode};
use crate::processes::{boost_process_priority, throttle_background_bloat_eco, trim_ram_working_sets};
use crate::storage::{append_audit_log, load_settings, save_settings};
use chrono::Utc;
use parking_lot::Mutex;
use std::collections::HashSet;
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};
use sysinfo::{ProcessesToUpdate, System};
use tauri::{AppHandle, Emitter};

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

    pub fn update_settings(&self, new_settings: CoordinatorSettings) -> Result<CoordinatorSettings, String> {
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

pub fn spawn_background_coordinator(app_handle: AppHandle, state: Arc<CoordinatorState>) {
    thread::Builder::new()
        .name("aetherwin-coordinator".to_string())
        .spawn(move || {
            let mut sys = System::new();
            let mut last_ram_trim = Instant::now() - Duration::from_secs(600);
            let mut last_eco_sweep = Instant::now() - Duration::from_secs(120);
            let mut auto_boosted_app: Option<String> = None;

            loop {
                let settings = state.get_settings();
                let poll_secs = settings.poll_interval_seconds.clamp(3, 60);

                {
                    let mut st = state.status.lock();
                    st.auto_pilot_enabled = settings.auto_pilot_enabled;
                    st.current_mode = current_mode();
                    st.last_tick_at = Some(Utc::now().to_rfc3339());
                }

                if settings.auto_pilot_enabled {
                    sys.refresh_memory();
                    sys.refresh_processes(ProcessesToUpdate::All, true);

                    let total_mem = sys.total_memory().max(1);
                    let used_mem = sys.used_memory();
                    let ram_pct = (used_mem as f64 / total_mem as f64) * 100.0;

                    // 1. Heavy app / game detection -> auto Performance Mode + Priority Boost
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

                    // 2. Auto RAM Guard when usage crosses configured threshold (5 min cooldown)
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

                    // 3. Auto EcoQoS Efficiency Mode on background bloat every 60s
                    if settings.auto_eco_qos_bloat && last_eco_sweep.elapsed() >= Duration::from_secs(60) {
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
