use crate::models::{CoordinatorSettings, ProcessActionResult, ProcessEntry};
use crate::storage::append_audit_log;
use parking_lot::Mutex;
use std::collections::HashSet;
use std::sync::OnceLock;
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};

static ECO_APPLIED_PIDS: OnceLock<Mutex<HashSet<u32>>> = OnceLock::new();
static PROC_MONITOR: OnceLock<Mutex<System>> = OnceLock::new();

fn eco_pids() -> &'static Mutex<HashSet<u32>> {
    ECO_APPLIED_PIDS.get_or_init(|| Mutex::new(HashSet::new()))
}

fn proc_system() -> &'static Mutex<System> {
    PROC_MONITOR.get_or_init(|| {
        let mut sys = System::new();
        sys.refresh_cpu_list(sysinfo::CpuRefreshKind::everything());
        sys.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::everything().without_environ().without_cmd(),
        );
        Mutex::new(sys)
    })
}

const PROTECTED_PROCESSES: &[&str] = &[
    "system",
    "registry",
    "memory compression",
    "smss.exe",
    "csrss.exe",
    "wininit.exe",
    "winlogon.exe",
    "services.exe",
    "lsass.exe",
    "lsaiso.exe",
    "svchost.exe",
    "dwm.exe",
    "explorer.exe",
    "sihost.exe",
    "taskhostw.exe",
    "fontdrvhost.exe",
    "ctfmon.exe",
    "audiodg.exe",
    "conhost.exe",
    "runtimebroker.exe",
    "startmenuexperiencehost.exe",
    "shellexperiencehost.exe",
    "searchhost.exe",
    "textinputhost.exe",
    "msmpeng.exe",
    "nissrv.exe",
    "securityhealthservice.exe",
    "securityhealthsystray.exe",
    "spoolsv.exe",
    "wudfhost.exe",
    "dashost.exe",
    "dllhost.exe",
    "aetherwin.exe",
];

const KNOWN_BACKGROUND_BLOAT: &[&str] = &[
    "onedrive.exe",
    "ms-teams.exe",
    "teams.exe",
    "widgetservice.exe",
    "widgets.exe",
    "phoneexperiencehost.exe",
    "yourphone.exe",
    "cortana.exe",
    "gamebar.exe",
    "gamebarftserver.exe",
    "ccxprocess.exe",
    "adobeupdateservice.exe",
    "adobearm.exe",
    "creative cloud.exe",
    "coresync.exe",
    "googleupdate.exe",
    "microsoftedgeupdate.exe",
    "epicwebhelper.exe",
    "steamwebhelper.exe",
    "originwebhelperservice.exe",
    "eadesktop.exe",
    "eabackgroundservice.exe",
    "skype.exe",
    "skypebackgroundhost.exe",
    "razercentral.exe",
    "armourycrate.usersessionhelper.exe",
    "jusched.exe",
    "acrotray.exe",
];

pub fn is_protected_name(name: &str) -> bool {
    let lower = name.to_lowercase();
    PROTECTED_PROCESSES.iter().any(|p| p.eq_ignore_ascii_case(&lower))
}

pub fn is_known_bloat(name: &str) -> bool {
    let lower = name.to_lowercase();
    KNOWN_BACKGROUND_BLOAT.iter().any(|p| p.eq_ignore_ascii_case(&lower))
}

pub fn list_processes(settings: &CoordinatorSettings) -> Vec<ProcessEntry> {
    let mut sys = proc_system().lock();
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::everything().without_environ().without_cmd(),
    );

    let cpu_count = sys.cpus().len().max(1) as f32;
    let eco_set = eco_pids().lock().clone();
    let self_pid = std::process::id();
    let whitelist_lower: HashSet<String> = settings
        .user_whitelist
        .iter()
        .map(|s| s.to_lowercase())
        .collect();
    let heavy_lower: HashSet<String> = settings
        .watched_heavy_apps
        .iter()
        .map(|s| s.to_lowercase())
        .collect();

    let mut items: Vec<ProcessEntry> = sys
        .processes()
        .iter()
        .filter_map(|(pid, proc_info)| {
            let pid_u32 = pid.as_u32();
            let name = proc_info.name().to_string_lossy().to_string();
            if name.is_empty() || pid_u32 <= 4 {
                return None;
            }
            let lower = name.to_lowercase();
            let is_protected = pid_u32 == self_pid || is_protected_name(&lower);
            let is_whitelisted = whitelist_lower.contains(&lower);
            let category = if is_protected {
                "protected"
            } else if heavy_lower.contains(&lower) {
                "heavy_app"
            } else if is_known_bloat(&lower) {
                "background_bloat"
            } else {
                "user_app"
            };

            // Normalize CPU % across logical cores (matches Windows Task Manager scale 0–100%)
            let normalized_cpu = (proc_info.cpu_usage() / cpu_count).clamp(0.0, 100.0);

            Some(ProcessEntry {
                pid: pid_u32,
                name,
                memory_bytes: proc_info.memory(),
                cpu_usage: normalized_cpu,
                category: category.to_string(),
                is_protected,
                is_whitelisted,
                eco_mode_applied: eco_set.contains(&pid_u32),
                exe_path: proc_info
                    .exe()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_default(),
            })
        })
        .collect();

    items.sort_by_key(|a| std::cmp::Reverse(a.memory_bytes));
    items.truncate(160);
    items
}

pub fn terminate_process(pid: u32, settings: &CoordinatorSettings) -> ProcessActionResult {
    if pid == std::process::id() || pid <= 4 {
        return ProcessActionResult {
            success: false,
            affected_count: 0,
            reclaimed_bytes: 0,
            message: "Cannot terminate protected system process.".into(),
        };
    }

    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::Some(&[Pid::from_u32(pid)]), true);

    if let Some(p) = sys.process(Pid::from_u32(pid)) {
        let name = p.name().to_string_lossy().to_string();
        let lower = name.to_lowercase();
        if is_protected_name(&lower)
            || settings
                .user_whitelist
                .iter()
                .any(|w| w.eq_ignore_ascii_case(&lower))
        {
            return ProcessActionResult {
                success: false,
                affected_count: 0,
                reclaimed_bytes: 0,
                message: format!("{name} is protected or whitelisted."),
            };
        }
        let mem = p.memory();
        let killed = p.kill();
        if killed {
            eco_pids().lock().remove(&pid);
            append_audit_log(
                "manual",
                "process",
                format!("Closed {name}"),
                format!(
                    "PID {} terminated (~{:.1} MB freed)",
                    pid,
                    mem as f64 / (1024.0 * 1024.0)
                ),
                true,
            );
            ProcessActionResult {
                success: true,
                affected_count: 1,
                reclaimed_bytes: mem,
                message: format!("Terminated {name} (PID {pid})."),
            }
        } else {
            ProcessActionResult {
                success: false,
                affected_count: 0,
                reclaimed_bytes: 0,
                message: format!(
                    "Permission denied terminating {name}. Run as Administrator for elevated processes."
                ),
            }
        }
    } else {
        ProcessActionResult {
            success: false,
            affected_count: 0,
            reclaimed_bytes: 0,
            message: format!("Process PID {pid} not found."),
        }
    }
}

pub fn set_process_eco_mode(pid: u32, enable: bool) -> ProcessActionResult {
    if pid == std::process::id() || pid <= 4 {
        return ProcessActionResult {
            success: false,
            affected_count: 0,
            reclaimed_bytes: 0,
            message: "Cannot throttle protected process.".into(),
        };
    }

    #[cfg(windows)]
    unsafe {
        use std::ffi::c_void;
        use std::mem::size_of;
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{
            OpenProcess, ProcessPowerThrottling, SetPriorityClass, SetProcessInformation,
            IDLE_PRIORITY_CLASS, NORMAL_PRIORITY_CLASS, PROCESS_POWER_THROTTLING_CURRENT_VERSION,
            PROCESS_POWER_THROTTLING_EXECUTION_SPEED, PROCESS_POWER_THROTTLING_STATE,
            PROCESS_SET_INFORMATION,
        };

        let handle = match OpenProcess(PROCESS_SET_INFORMATION, false, pid) {
            Ok(h) => h,
            Err(e) => {
                return ProcessActionResult {
                    success: false,
                    affected_count: 0,
                    reclaimed_bytes: 0,
                    message: format!("Access denied for PID {pid}: {e}"),
                };
            }
        };

        let state = PROCESS_POWER_THROTTLING_STATE {
            Version: PROCESS_POWER_THROTTLING_CURRENT_VERSION,
            ControlMask: PROCESS_POWER_THROTTLING_EXECUTION_SPEED,
            StateMask: if enable {
                PROCESS_POWER_THROTTLING_EXECUTION_SPEED
            } else {
                0
            },
        };

        let qos_res = SetProcessInformation(
            handle,
            ProcessPowerThrottling,
            &state as *const _ as *const c_void,
            size_of::<PROCESS_POWER_THROTTLING_STATE>() as u32,
        );
        let prio_res = SetPriorityClass(
            handle,
            if enable {
                IDLE_PRIORITY_CLASS
            } else {
                NORMAL_PRIORITY_CLASS
            },
        );
        let _ = CloseHandle(handle);

        if qos_res.is_ok() || prio_res.is_ok() {
            if enable {
                eco_pids().lock().insert(pid);
            } else {
                eco_pids().lock().remove(&pid);
            }
            ProcessActionResult {
                success: true,
                affected_count: 1,
                reclaimed_bytes: 0,
                message: if enable {
                    format!("Windows 11 EcoQoS Efficiency Mode enabled for PID {pid}.")
                } else {
                    format!("Normal scheduling restored for PID {pid}.")
                },
            }
        } else {
            ProcessActionResult {
                success: false,
                affected_count: 0,
                reclaimed_bytes: 0,
                message: format!("Could not change EcoQoS state for PID {pid}."),
            }
        }
    }

    #[cfg(not(windows))]
    {
        ProcessActionResult {
            success: false,
            affected_count: 0,
            reclaimed_bytes: 0,
            message: "Windows only.".into(),
        }
    }
}

pub fn boost_process_priority(pid: u32) -> bool {
    #[cfg(windows)]
    unsafe {
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{
            OpenProcess, SetPriorityClass, HIGH_PRIORITY_CLASS, PROCESS_SET_INFORMATION,
        };
        if let Ok(handle) = OpenProcess(PROCESS_SET_INFORMATION, false, pid) {
            let ok = SetPriorityClass(handle, HIGH_PRIORITY_CLASS).is_ok();
            let _ = CloseHandle(handle);
            return ok;
        }
        false
    }
    #[cfg(not(windows))]
    {
        let _ = pid;
        false
    }
}

pub fn trim_ram_working_sets(settings: &CoordinatorSettings, source: &str) -> ProcessActionResult {
    let mut sys = System::new();
    sys.refresh_memory();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let before_used = sys.used_memory();
    let self_pid = std::process::id();

    let heavy_lower: HashSet<String> = settings
        .watched_heavy_apps
        .iter()
        .map(|s| s.to_lowercase())
        .collect();

    let mut trimmed_count: usize = 0;

    #[cfg(windows)]
    unsafe {
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::ProcessStatus::EmptyWorkingSet;
        use windows::Win32::System::Threading::{
            OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SET_QUOTA,
        };

        for (pid, proc_info) in sys.processes() {
            let pid_u32 = pid.as_u32();
            if pid_u32 <= 4 || pid_u32 == self_pid {
                continue;
            }
            let lower = proc_info.name().to_string_lossy().to_lowercase();
            if is_protected_name(&lower) || heavy_lower.contains(&lower) {
                continue;
            }
            if proc_info.memory() < 25 * 1024 * 1024 {
                continue;
            }
            if let Ok(handle) = OpenProcess(
                PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SET_QUOTA,
                false,
                pid_u32,
            ) {
                if EmptyWorkingSet(handle).is_ok() {
                    trimmed_count += 1;
                }
                let _ = CloseHandle(handle);
            }
        }
    }

    sys.refresh_memory();
    let after_used = sys.used_memory();
    let reclaimed = before_used.saturating_sub(after_used);

    append_audit_log(
        source,
        "process",
        "RAM Working Set Optimization",
        format!(
            "Trimmed {} background processes, reclaimed {:.1} MB RAM",
            trimmed_count,
            reclaimed as f64 / (1024.0 * 1024.0)
        ),
        true,
    );

    ProcessActionResult {
        success: true,
        affected_count: trimmed_count,
        reclaimed_bytes: reclaimed,
        message: format!(
            "Optimized {} processes and reclaimed {:.1} MB RAM.",
            trimmed_count,
            reclaimed as f64 / (1024.0 * 1024.0)
        ),
    }
}

pub fn close_unnecessary_background_apps(
    settings: &CoordinatorSettings,
    source: &str,
) -> ProcessActionResult {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);

    let whitelist_lower: HashSet<String> = settings
        .user_whitelist
        .iter()
        .map(|s| s.to_lowercase())
        .collect();
    let self_pid = std::process::id();

    let mut closed = 0usize;
    let mut reclaimed = 0u64;

    for (pid, proc_info) in sys.processes() {
        let pid_u32 = pid.as_u32();
        if pid_u32 <= 4 || pid_u32 == self_pid {
            continue;
        }
        let lower = proc_info.name().to_string_lossy().to_lowercase();
        if is_protected_name(&lower) || whitelist_lower.contains(&lower) {
            continue;
        }
        if is_known_bloat(&lower) {
            let mem = proc_info.memory();
            if proc_info.kill() {
                closed += 1;
                reclaimed = reclaimed.saturating_add(mem);
                eco_pids().lock().remove(&pid_u32);
            }
        }
    }

    append_audit_log(
        source,
        "process",
        "Background Bloat Sweep",
        format!(
            "Closed {} background apps (~{:.1} MB freed)",
            closed,
            reclaimed as f64 / (1024.0 * 1024.0)
        ),
        true,
    );

    ProcessActionResult {
        success: true,
        affected_count: closed,
        reclaimed_bytes: reclaimed,
        message: format!(
            "Closed {} unnecessary background processes (~{:.1} MB).",
            closed,
            reclaimed as f64 / (1024.0 * 1024.0)
        ),
    }
}

pub fn throttle_background_bloat_eco(settings: &CoordinatorSettings) -> usize {
    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let whitelist_lower: HashSet<String> = settings
        .user_whitelist
        .iter()
        .map(|s| s.to_lowercase())
        .collect();
    let eco_existing = eco_pids().lock().clone();
    let mut throttled = 0usize;

    for (pid, proc_info) in sys.processes() {
        let pid_u32 = pid.as_u32();
        if eco_existing.contains(&pid_u32) {
            continue;
        }
        let lower = proc_info.name().to_string_lossy().to_lowercase();
        if is_protected_name(&lower) || whitelist_lower.contains(&lower) {
            continue;
        }
        if is_known_bloat(&lower) && set_process_eco_mode(pid_u32, true).success {
            throttled += 1;
        }
    }
    throttled
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn critical_windows_processes_are_always_protected() {
        assert!(is_protected_name("csrss.exe"));
        assert!(is_protected_name("EXPLORER.EXE"));
        assert!(is_protected_name("lsass.exe"));
        assert!(is_protected_name("aetherwin.exe"));
        assert!(!is_protected_name("OneDrive.exe"));
    }
}
