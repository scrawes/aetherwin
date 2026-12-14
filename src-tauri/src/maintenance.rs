use crate::models::{LatencyResult, MaintenanceResult};
use crate::storage::append_audit_log;
use crate::telemetry::is_elevated;
use std::net::TcpStream;
use std::process::Command;
use std::time::{Duration, Instant};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn run_hidden(bin: &str, args: &[&str]) -> Result<String, String> {
    let mut cmd = Command::new(bin);
    cmd.args(args);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let out = cmd.output().map_err(|e| format!("Failed launching {bin}: {e}"))?;
    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
    if out.status.success() {
        Ok(stdout)
    } else {
        Err(if stderr.is_empty() { stdout } else { stderr })
    }
}

pub fn flush_dns_cache() -> MaintenanceResult {
    match run_hidden("ipconfig", &["/flushdns"]) {
        Ok(out) => {
            append_audit_log(
                "manual",
                "maintenance",
                "Flushed DNS Resolver Cache",
                "Windows DNS cache cleared cleanly",
                true,
            );
            MaintenanceResult {
                success: true,
                action: "flush_dns".into(),
                message: "Windows DNS resolver cache flushed successfully.".into(),
                detail: Some(out),
            }
        }
        Err(e) => MaintenanceResult {
            success: false,
            action: "flush_dns".into(),
            message: format!("DNS flush failed: {e}"),
            detail: None,
        },
    }
}

pub fn restart_windows_explorer() -> MaintenanceResult {
    let script = "Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 400; Start-Process explorer.exe";
    match run_hidden("powershell", &["-NoProfile", "-NonInteractive", "-Command", script]) {
        Ok(_) => {
            append_audit_log(
                "manual",
                "maintenance",
                "Restarted Windows Explorer",
                "Refreshed taskbar, desktop shell, and UI tweaks",
                true,
            );
            MaintenanceResult {
                success: true,
                action: "restart_explorer".into(),
                message: "Windows Explorer restarted — UI & context menu tweaks are now live.".into(),
                detail: None,
            }
        }
        Err(e) => MaintenanceResult {
            success: false,
            action: "restart_explorer".into(),
            message: format!("Could not restart Explorer: {e}"),
            detail: None,
        },
    }
}

pub fn apply_dns_preset(preset: &str) -> MaintenanceResult {
    if !is_elevated() {
        return MaintenanceResult {
            success: false,
            action: "dns_preset".into(),
            message: "Administrator privileges are required to change Windows DNS servers.".into(),
            detail: None,
        };
    }

    let (label, ps_cmd) = match preset {
        "cloudflare" => (
            "Cloudflare (1.1.1.1)",
            "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses ('1.1.1.1','1.0.0.1') }",
        ),
        "google" => (
            "Google DNS (8.8.8.8)",
            "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses ('8.8.8.8','8.8.4.4') }",
        ),
        "quad9" => (
            "Quad9 Security (9.9.9.9)",
            "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses ('9.9.9.9','149.112.112.112') }",
        ),
        "dhcp" => (
            "Automatic (DHCP)",
            "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ResetServerAddresses }",
        ),
        _ => {
            return MaintenanceResult {
                success: false,
                action: "dns_preset".into(),
                message: "Unknown DNS preset.".into(),
                detail: None,
            };
        }
    };

    match run_hidden("powershell", &["-NoProfile", "-NonInteractive", "-Command", ps_cmd]) {
        Ok(_) => {
            let _ = run_hidden("ipconfig", &["/flushdns"]);
            append_audit_log(
                "manual",
                "maintenance",
                format!("DNS Updated: {label}"),
                "Applied across active network adapters and flushed DNS cache",
                true,
            );
            MaintenanceResult {
                success: true,
                action: "dns_preset".into(),
                message: format!("Active network adapters switched to {label}."),
                detail: None,
            }
        }
        Err(e) => MaintenanceResult {
            success: false,
            action: "dns_preset".into(),
            message: format!("Failed updating DNS: {e}"),
            detail: None,
        },
    }
}

pub fn check_windows_component_health() -> MaintenanceResult {
    if !is_elevated() {
        return MaintenanceResult {
            success: false,
            action: "dism_check".into(),
            message: "Administrator privileges are required to run DISM component health check.".into(),
            detail: None,
        };
    }

    match run_hidden("dism.exe", &["/Online", "/Cleanup-Image", "/CheckHealth"]) {
        Ok(out) => {
            let healthy = out.to_lowercase().contains("no component store corruption");
            append_audit_log(
                "manual",
                "maintenance",
                "DISM Component Store Check",
                if healthy {
                    "No Windows image corruption detected"
                } else {
                    "Check completed — review output"
                },
                true,
            );
            MaintenanceResult {
                success: true,
                action: "dism_check".into(),
                message: if healthy {
                    "Windows 11 Component Store is healthy (no corruption detected).".into()
                } else {
                    "DISM check completed.".into()
                },
                detail: Some(out),
            }
        }
        Err(e) => MaintenanceResult {
            success: false,
            action: "dism_check".into(),
            message: format!("DISM check failed: {e}"),
            detail: None,
        },
    }
}

/// Pure Rust TCP latency probe (no external ping subprocess, locale-independent)
pub fn measure_dns_latency() -> Vec<LatencyResult> {
    let targets = [
        ("Cloudflare 1.1.1.1", "1.1.1.1:443"),
        ("Google 8.8.8.8", "8.8.8.8:443"),
        ("Quad9 9.9.9.9", "9.9.9.9:443"),
    ];

    targets
        .iter()
        .map(|(label, addr)| {
            let Ok(sock_addr) = addr.parse() else {
                return LatencyResult {
                    target: (*label).to_string(),
                    avg_ms: None,
                    reachable: false,
                };
            };
            let start = Instant::now();
            match TcpStream::connect_timeout(&sock_addr, Duration::from_millis(900)) {
                Ok(_) => {
                    let ms = start.elapsed().as_secs_f32() * 1000.0;
                    LatencyResult {
                        target: (*label).to_string(),
                        avg_ms: Some((ms * 10.0).round() / 10.0),
                        reachable: true,
                    }
                }
                Err(_) => LatencyResult {
                    target: (*label).to_string(),
                    avg_ms: None,
                    reachable: false,
                },
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unknown_dns_preset_is_rejected_cleanly() {
        let res = apply_dns_preset("invalid_dns");
        assert!(!res.success);
    }
}
