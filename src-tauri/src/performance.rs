use crate::models::{CoordinatorSettings, PerformanceMode, PerformanceState, PowerPlanInfo};
use crate::processes::{close_unnecessary_background_apps, throttle_background_bloat_eco, trim_ram_working_sets};
use crate::storage::append_audit_log;
use parking_lot::Mutex;
use std::process::Command;
use std::sync::OnceLock;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

const HIGH_PERF_GUID: &str = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c";
const ULTIMATE_PERF_GUID: &str = "e9a42b02-d5df-448d-aa00-03f14749eb61";
const BALANCED_GUID: &str = "381b4222-f694-41f0-9685-ff5bb260df2e";
const POWER_SAVER_GUID: &str = "a1841308-3541-4fab-bc81-f71556f20b4a";

struct PerfRuntime {
    mode: PerformanceMode,
    previous_plan_guid: Option<String>,
    auto_activated_by: Option<String>,
    last_ram_reclaimed_bytes: u64,
}

static PERF_RUNTIME: OnceLock<Mutex<PerfRuntime>> = OnceLock::new();

fn runtime() -> &'static Mutex<PerfRuntime> {
    PERF_RUNTIME.get_or_init(|| {
        Mutex::new(PerfRuntime {
            mode: PerformanceMode::Balanced,
            previous_plan_guid: None,
            auto_activated_by: None,
            last_ram_reclaimed_bytes: 0,
        })
    })
}

fn run_powercfg(args: &[&str]) -> Result<String, String> {
    let mut cmd = Command::new("powercfg");
    cmd.args(args);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let output = cmd.output().map_err(|e| format!("powercfg failed: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
    if output.status.success() {
        Ok(stdout)
    } else {
        Err(if stderr.trim().is_empty() { stdout } else { stderr })
    }
}

fn is_guid_token(s: &str) -> bool {
    let bytes = s.as_bytes();
    if bytes.len() != 36 {
        return false;
    }
    for (i, b) in bytes.iter().enumerate() {
        let is_dash = matches!(i, 8 | 13 | 18 | 23);
        if is_dash {
            if *b != b'-' {
                return false;
            }
        } else if !b.is_ascii_hexdigit() {
            return false;
        }
    }
    true
}

pub fn list_power_plans() -> Vec<PowerPlanInfo> {
    let Ok(output) = run_powercfg(&["/list"]) else {
        return Vec::new();
    };
    let mut plans = Vec::new();
    for line in output.lines() {
        let tokens: Vec<&str> = line.split_whitespace().collect();
        let guid = tokens.iter().copied().find(|t| is_guid_token(t));
        if let Some(g) = guid {
            let name = if let (Some(open), Some(close)) = (line.find('('), line.rfind(')')) {
                if close > open {
                    line[open + 1..close].trim().to_string()
                } else {
                    g.to_string()
                }
            } else {
                g.to_string()
            };
            let is_active = line.trim_end().ends_with('*');
            plans.push(PowerPlanInfo {
                guid: g.to_lowercase(),
                name,
                is_active,
            });
        }
    }
    plans
}

pub fn set_power_plan(guid: &str) -> Result<(), String> {
    if !is_guid_token(guid) {
        return Err("Invalid power plan GUID.".into());
    }
    run_powercfg(&["/setactive", guid]).map(|_| ())
}

pub fn unlock_ultimate_performance_plan() -> Result<Vec<PowerPlanInfo>, String> {
    let existing = list_power_plans();
    if !existing
        .iter()
        .any(|p| p.name.to_lowercase().contains("ultimate") || p.name.to_lowercase().contains("nihai"))
    {
        run_powercfg(&["-duplicatescheme", ULTIMATE_PERF_GUID])?;
        append_audit_log(
            "manual",
            "performance",
            "Unlocked Ultimate Performance Plan",
            "Duplicated hidden Windows 11 Ultimate Performance power scheme",
            true,
        );
    }
    Ok(list_power_plans())
}

pub fn get_performance_state() -> PerformanceState {
    let plans = list_power_plans();
    let active_power_plan = plans.iter().find(|p| p.is_active).cloned();
    let rt = runtime().lock();
    PerformanceState {
        mode: rt.mode.clone(),
        active_power_plan,
        available_plans: plans,
        previous_plan_guid: rt.previous_plan_guid.clone(),
        auto_activated_by: rt.auto_activated_by.clone(),
        last_ram_reclaimed_bytes: rt.last_ram_reclaimed_bytes,
    }
}

pub fn set_performance_mode(
    target: PerformanceMode,
    settings: &CoordinatorSettings,
    source: &str,
    trigger_app: Option<String>,
) -> PerformanceState {
    let plans = list_power_plans();
    let active_guid = plans.iter().find(|p| p.is_active).map(|p| p.guid.clone());

    let mut reclaimed_bytes = 0u64;

    match target {
        PerformanceMode::Performance => {
            // Save prior plan if transitioning out of Balanced/Eco
            {
                let mut rt = runtime().lock();
                if rt.mode != PerformanceMode::Performance && rt.previous_plan_guid.is_none() {
                    rt.previous_plan_guid = active_guid.clone();
                }
            }

            // Pick Ultimate Performance > High Performance > fallback to active
            let best_perf = plans
                .iter()
                .find(|p| {
                    let n = p.name.to_lowercase();
                    n.contains("ultimate") || n.contains("nihai")
                })
                .or_else(|| {
                    plans.iter().find(|p| {
                        p.guid == HIGH_PERF_GUID
                            || p.name.to_lowercase().contains("high")
                            || p.name.to_lowercase().contains("yüksek")
                    })
                });
            if let Some(plan) = best_perf {
                let _ = set_power_plan(&plan.guid);
            }

            // Trim idle RAM working sets
            let trim_res = trim_ram_working_sets(settings, source);
            reclaimed_bytes = reclaimed_bytes.saturating_add(trim_res.reclaimed_bytes);

            // EcoQoS or close background bloat
            let throttled = throttle_background_bloat_eco(settings);
            let mut closed_count = 0usize;
            if settings.close_bloat_on_performance_mode {
                let sweep = close_unnecessary_background_apps(settings, source);
                closed_count = sweep.affected_count;
                reclaimed_bytes = reclaimed_bytes.saturating_add(sweep.reclaimed_bytes);
            }

            {
                let mut rt = runtime().lock();
                rt.mode = PerformanceMode::Performance;
                rt.auto_activated_by = trigger_app.clone();
                rt.last_ram_reclaimed_bytes = reclaimed_bytes;
            }

            append_audit_log(
                source,
                "performance",
                "Performance Mode Activated",
                format!(
                    "Trigger: {} | EcoQoS: {} apps | Closed: {} | RAM reclaimed: {:.1} MB",
                    trigger_app.as_deref().unwrap_or("Manual"),
                    throttled,
                    closed_count,
                    reclaimed_bytes as f64 / (1024.0 * 1024.0)
                ),
                true,
            );
        }
        PerformanceMode::Balanced => {
            let restore_guid = {
                let mut rt = runtime().lock();
                let prev = rt.previous_plan_guid.take();
                rt.mode = PerformanceMode::Balanced;
                rt.auto_activated_by = None;
                prev
            };

            if let Some(prev) = restore_guid {
                let _ = set_power_plan(&prev);
            } else if let Some(bal) = plans.iter().find(|p| p.guid == BALANCED_GUID) {
                let _ = set_power_plan(&bal.guid);
            }

            append_audit_log(
                source,
                "performance",
                "Balanced Mode Restored",
                "Restored balanced Windows 11 power profile",
                true,
            );
        }
        PerformanceMode::Eco => {
            {
                let mut rt = runtime().lock();
                if rt.previous_plan_guid.is_none() {
                    rt.previous_plan_guid = active_guid.clone();
                }
                rt.mode = PerformanceMode::Eco;
                rt.auto_activated_by = None;
            }

            let eco_plan = plans
                .iter()
                .find(|p| {
                    p.guid == POWER_SAVER_GUID
                        || p.name.to_lowercase().contains("saver")
                        || p.name.to_lowercase().contains("tasarruf")
                })
                .or_else(|| plans.iter().find(|p| p.guid == BALANCED_GUID));
            if let Some(plan) = eco_plan {
                let _ = set_power_plan(&plan.guid);
            }
            let throttled = throttle_background_bloat_eco(settings);

            append_audit_log(
                source,
                "performance",
                "Eco Efficiency Mode Activated",
                format!("Power Saver active | EcoQoS applied to {throttled} background apps"),
                true,
            );
        }
    }

    get_performance_state()
}

pub fn current_mode() -> PerformanceMode {
    runtime().lock().mode.clone()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guid_validator_matches_standard_uuids() {
        assert!(is_guid_token(BALANCED_GUID));
        assert!(is_guid_token(ULTIMATE_PERF_GUID));
        assert!(!is_guid_token("not-a-guid"));
        assert!(!is_guid_token("381b4222-f694-41f0-9685-ff5bb260df2z"));
    }
}
