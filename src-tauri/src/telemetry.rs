use crate::models::{DiskInfo, SystemTelemetry};
use chrono::Utc;
use parking_lot::Mutex;
use std::sync::OnceLock;
use std::time::Instant;
use sysinfo::{Disks, Networks, ProcessRefreshKind, ProcessesToUpdate, System};
use winreg::enums::{HKEY_LOCAL_MACHINE, KEY_READ};
use winreg::RegKey;

struct TelemetryState {
    sys: System,
    networks: Networks,
    last_sample: Instant,
}

static TELEMETRY_STATE: OnceLock<Mutex<TelemetryState>> = OnceLock::new();
static CACHED_GPU_NAME: OnceLock<String> = OnceLock::new();

fn state() -> &'static Mutex<TelemetryState> {
    TELEMETRY_STATE.get_or_init(|| {
        let mut sys = System::new_all();
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let networks = Networks::new_with_refreshed_list();
        Mutex::new(TelemetryState {
            sys,
            networks,
            last_sample: Instant::now(),
        })
    })
}

/// Zero-overhead GPU detection directly from Windows Display Adapter Registry class
fn detect_gpu_name() -> String {
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let base = r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}";
    if let Ok(class_key) = hklm.open_subkey_with_flags(base, KEY_READ) {
        let mut fallback: Option<String> = None;
        for idx in 0..8 {
            let sub = format!("{idx:04}");
            if let Ok(adapter) = class_key.open_subkey_with_flags(&sub, KEY_READ) {
                if let Ok(desc) = adapter.get_value::<String, _>("DriverDesc") {
                    let trimmed = desc.trim().to_string();
                    if trimmed.is_empty() {
                        continue;
                    }
                    let lower = trimmed.to_lowercase();
                    // Prefer discrete GPU over Microsoft Basic Display Adapter
                    if lower.contains("nvidia")
                        || lower.contains("radeon")
                        || lower.contains("geforce")
                        || lower.contains("rtx")
                        || lower.contains("arc")
                    {
                        return trimmed;
                    }
                    if fallback.is_none() && !lower.contains("basic") {
                        fallback = Some(trimmed);
                    }
                }
            }
        }
        if let Some(f) = fallback {
            return f;
        }
    }
    "Integrated Display Adapter".to_string()
}

pub fn gpu_name() -> String {
    CACHED_GPU_NAME.get_or_init(detect_gpu_name).clone()
}

pub fn is_elevated() -> bool {
    #[cfg(windows)]
    unsafe {
        use std::mem::{size_of, zeroed};
        use windows::Win32::Foundation::{CloseHandle, HANDLE};
        use windows::Win32::Security::{
            GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY,
        };
        use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

        let mut token = HANDLE::default();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).is_err() {
            return false;
        }
        let mut elevation: TOKEN_ELEVATION = zeroed();
        let mut return_len: u32 = 0;
        let ok = GetTokenInformation(
            token,
            TokenElevation,
            Some(&mut elevation as *mut _ as *mut _),
            size_of::<TOKEN_ELEVATION>() as u32,
            &mut return_len,
        )
        .is_ok();
        let _ = CloseHandle(token);
        ok && elevation.TokenIsElevated != 0
    }
    #[cfg(not(windows))]
    {
        false
    }
}

pub fn compute_health_score(cpu_usage: f32, ram_percent: f32, min_disk_free_pct: f32) -> u8 {
    let mut score: f32 = 100.0;

    if ram_percent > 65.0 {
        score -= (ram_percent - 65.0) * 0.85;
    }
    if cpu_usage > 55.0 {
        score -= (cpu_usage - 55.0) * 0.55;
    }
    if min_disk_free_pct < 20.0 {
        score -= (20.0 - min_disk_free_pct) * 1.1;
    }

    score.clamp(15.0, 100.0).round() as u8
}

pub fn collect_telemetry() -> SystemTelemetry {
    let mut st = state().lock();
    let elapsed_secs = st.last_sample.elapsed().as_secs_f64().max(0.25);
    st.last_sample = Instant::now();

    st.sys.refresh_cpu_usage();
    st.sys.refresh_memory();
    // Lightweight process refresh (no env/cmd/disk I/O) purely for accurate count
    st.sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing(),
    );
    st.networks.refresh(false);

    let mut rx_total: u64 = 0;
    let mut tx_total: u64 = 0;
    for data in st.networks.list().values() {
        rx_total = rx_total.saturating_add(data.received());
        tx_total = tx_total.saturating_add(data.transmitted());
    }
    let net_rx_bytes_sec = (rx_total as f64 / elapsed_secs) as u64;
    let net_tx_bytes_sec = (tx_total as f64 / elapsed_secs) as u64;

    let cpu_usage = st.sys.global_cpu_usage();
    let cpus = st.sys.cpus();
    let cpu_brand = cpus
        .first()
        .map(|c| c.brand().trim().to_string())
        .unwrap_or_else(|| "Unknown CPU".to_string());
    let cpu_cores = cpus.len();
    let cpu_frequency_mhz = cpus.first().map(|c| c.frequency()).unwrap_or(0);

    let ram_total_bytes = st.sys.total_memory();
    let ram_used_bytes = st.sys.used_memory();
    let ram_available_bytes = st.sys.available_memory();
    let ram_usage_percent = if ram_total_bytes > 0 {
        (ram_used_bytes as f32 / ram_total_bytes as f32) * 100.0
    } else {
        0.0
    };

    let swap_total_bytes = st.sys.total_swap();
    let swap_used_bytes = st.sys.used_swap();
    let process_count = st.sys.processes().len();

    let disks_raw = Disks::new_with_refreshed_list();
    let mut disks: Vec<DiskInfo> = Vec::new();
    let mut min_free_pct: f32 = 100.0;

    for d in disks_raw.list() {
        let total = d.total_space();
        if total == 0 {
            continue;
        }
        let avail = d.available_space();
        let used = total.saturating_sub(avail);
        let usage_percent = (used as f32 / total as f32) * 100.0;
        let free_pct = 100.0 - usage_percent;
        if free_pct < min_free_pct {
            min_free_pct = free_pct;
        }
        disks.push(DiskInfo {
            name: d.name().to_string_lossy().to_string(),
            mount_point: d.mount_point().to_string_lossy().to_string(),
            file_system: d.file_system().to_string_lossy().to_string(),
            total_bytes: total,
            available_bytes: avail,
            used_bytes: used,
            usage_percent,
        });
    }

    let health_score = compute_health_score(cpu_usage, ram_usage_percent, min_free_pct);

    SystemTelemetry {
        cpu_usage,
        cpu_brand,
        cpu_cores,
        cpu_frequency_mhz,
        gpu_name: gpu_name(),
        ram_total_bytes,
        ram_used_bytes,
        ram_available_bytes,
        ram_usage_percent,
        swap_total_bytes,
        swap_used_bytes,
        net_rx_bytes_sec,
        net_tx_bytes_sec,
        uptime_seconds: System::uptime(),
        os_name: System::name().unwrap_or_else(|| "Windows 11".to_string()),
        os_version: System::long_os_version().unwrap_or_else(|| "Windows 11".to_string()),
        host_name: System::host_name().unwrap_or_else(|| "PC".to_string()),
        process_count,
        disks,
        health_score,
        is_admin: is_elevated(),
        timestamp: Utc::now().timestamp_millis(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn health_score_behaves_correctly() {
        assert_eq!(compute_health_score(10.0, 40.0, 50.0), 100);
        let stressed = compute_health_score(95.0, 95.0, 5.0);
        assert!((15..50).contains(&stressed));
    }
}
