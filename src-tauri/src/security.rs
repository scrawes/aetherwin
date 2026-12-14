use crate::models::{
    BlockedAppEntry, QuarantineEntry, SecurityActionResult, SecurityAlertEvent,
    SecurityPostureCheck, SecurityScanReport, SecurityThreatItem,
};
use crate::processes::is_protected_name;
use crate::storage::{app_data_dir, append_audit_log};
use crate::telemetry::is_elevated;
use chrono::Utc;
use parking_lot::Mutex;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System};
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, KEY_WRITE};
use winreg::RegKey;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

const IFEO_BASE: &str =
    r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options";
const IFEO_BLOCK_DEBUGGER: &str = "systray.exe";

static LIVE_ALERTS: OnceLock<Mutex<Vec<SecurityAlertEvent>>> = OnceLock::new();

fn alerts_store() -> &'static Mutex<Vec<SecurityAlertEvent>> {
    LIVE_ALERTS.get_or_init(|| Mutex::new(Vec::new()))
}

pub fn push_live_alert(alert: SecurityAlertEvent) {
    let mut guard = alerts_store().lock();
    guard.insert(0, alert);
    if guard.len() > 40 {
        guard.truncate(40);
    }
}

pub fn get_live_alerts() -> Vec<SecurityAlertEvent> {
    alerts_store().lock().clone()
}

pub fn clear_live_alerts() {
    alerts_store().lock().clear();
}

fn blocked_list_path() -> PathBuf {
    app_data_dir().join("blocked_apps.json")
}

fn quarantine_dir() -> PathBuf {
    let dir = app_data_dir().join("quarantine");
    let _ = fs::create_dir_all(&dir);
    dir
}

fn quarantine_index_path() -> PathBuf {
    app_data_dir().join("quarantine_index.json")
}

pub fn load_blocked_apps() -> Vec<BlockedAppEntry> {
    if let Ok(raw) = fs::read_to_string(blocked_list_path()) {
        if let Ok(parsed) = serde_json::from_str::<Vec<BlockedAppEntry>>(&raw) {
            return parsed;
        }
    }
    Vec::new()
}

fn save_blocked_apps(items: &[BlockedAppEntry]) {
    if let Ok(json) = serde_json::to_string_pretty(items) {
        let _ = fs::write(blocked_list_path(), json);
    }
}

pub fn load_quarantine() -> Vec<QuarantineEntry> {
    if let Ok(raw) = fs::read_to_string(quarantine_index_path()) {
        if let Ok(parsed) = serde_json::from_str::<Vec<QuarantineEntry>>(&raw) {
            return parsed;
        }
    }
    Vec::new()
}

fn save_quarantine(items: &[QuarantineEntry]) {
    if let Ok(json) = serde_json::to_string_pretty(items) {
        let _ = fs::write(quarantine_index_path(), json);
    }
}

fn run_ps(script: &str) -> Result<String, String> {
    let mut cmd = Command::new("powershell");
    cmd.args(["-NoProfile", "-NonInteractive", "-Command", script]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let out = cmd.output().map_err(|e| format!("PowerShell error: {e}"))?;
    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
    if out.status.success() {
        Ok(stdout)
    } else {
        Err(if stderr.is_empty() { stdout } else { stderr })
    }
}

/// Ironclad list of executables that must NEVER be IFEO-blocked or quarantined
fn is_unblockable_system_exe(exe_name: &str) -> bool {
    let lower = exe_name.to_lowercase();
    if is_protected_name(&lower) {
        return true;
    }
    matches!(
        lower.as_str(),
        "cmd.exe"
            | "powershell.exe"
            | "pwsh.exe"
            | "regedit.exe"
            | "taskmgr.exe"
            | "msiexec.exe"
            | "rundll32.exe"
            | "mmc.exe"
            | "consent.exe"
            | "userinit.exe"
            | "ntoskrnl.exe"
            | "winresume.exe"
            | "systray.exe"
            | "net.exe"
            | "sc.exe"
            | "schtasks.exe"
            | "dism.exe"
    )
}

/// Extract clean executable path from a Windows registry Run command line
pub fn extract_executable_path(cmd: &str) -> String {
    let trimmed = cmd.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let candidate = if let Some(rest) = trimmed.strip_prefix('"') {
        rest.split('"').next().unwrap_or("").trim().to_string()
    } else {
        // Handle unquoted paths containing spaces by scanning up to common extensions
        let lower = trimmed.to_lowercase();
        let mut found = None;
        for ext in [".exe", ".bat", ".cmd", ".vbs", ".js", ".ps1", ".lnk", ".scr"] {
            if let Some(pos) = lower.find(ext) {
                found = Some(trimmed[..pos + ext.len()].trim().to_string());
                break;
            }
        }
        found.unwrap_or_else(|| trimmed.split_whitespace().next().unwrap_or("").to_string())
    };
    expand_env_vars(&candidate)
}

fn expand_env_vars(raw: &str) -> String {
    let mut out = raw.to_string();
    for var in [
        "APPDATA",
        "LOCALAPPDATA",
        "TEMP",
        "TMP",
        "USERPROFILE",
        "PROGRAMDATA",
        "SYSTEMROOT",
        "WINDIR",
        "PROGRAMFILES",
        "PROGRAMFILES(X86)",
    ] {
        if let Ok(val) = std::env::var(var) {
            let needle = format!("%{var}%");
            if out.to_lowercase().contains(&needle.to_lowercase()) {
                // Case-insensitive replace
                let lower = out.to_lowercase();
                let n_lower = needle.to_lowercase();
                if let Some(idx) = lower.find(&n_lower) {
                    out.replace_range(idx..idx + needle.len(), &val);
                }
            }
        }
    }
    out
}

/// Batch-check Windows Authenticode digital signatures for a list of unique file paths
fn batch_check_signatures(paths: &[String]) -> HashMap<String, (String, String)> {
    let mut result = HashMap::new();
    let unique: Vec<String> = paths
        .iter()
        .filter(|p| !p.is_empty() && Path::new(p).is_file())
        .cloned()
        .collect::<HashSet<_>>()
        .into_iter()
        .take(65)
        .collect();

    if unique.is_empty() {
        return result;
    }

    let escaped: Vec<String> = unique
        .iter()
        .map(|p| format!("'{}'", p.replace('\'', "''")))
        .collect();
    let script = format!(
        "@({}) | ForEach-Object {{ \
            $s = Get-AuthenticodeSignature -FilePath $_ -ErrorAction SilentlyContinue; \
            $st = if ($s) {{ $s.Status.ToString() }} else {{ 'Unknown' }}; \
            $sub = if ($s -and $s.SignerCertificate) {{ $s.SignerCertificate.Subject }} else {{ '' }}; \
            [PSCustomObject]@{{ Path = $_; Status = $st; Subject = $sub }} \
        }} | ConvertTo-Json -Compress",
        escaped.join(",")
    );

    if let Ok(json_out) = run_ps(&script) {
        if json_out.is_empty() {
            return result;
        }
        let parsed: Vec<serde_json::Value> = if json_out.starts_with('[') {
            serde_json::from_str(&json_out).unwrap_or_default()
        } else {
            serde_json::from_str::<serde_json::Value>(&json_out)
                .map(|v| vec![v])
                .unwrap_or_default()
        };

        for item in parsed {
            let p = item["Path"].as_str().unwrap_or("").to_lowercase();
            let raw_status = item["Status"].as_str().unwrap_or("Unknown");
            let subject = item["Subject"].as_str().unwrap_or("");
            let publisher = extract_cn(subject);
            let norm_status = match raw_status {
                "Valid" => "valid",
                "NotSigned" => "unsigned",
                "HashMismatch" | "NotTrusted" | "Revoked" => "invalid",
                _ => "unknown",
            };
            result.insert(p, (norm_status.to_string(), publisher));
        }
    }
    result
}

fn extract_cn(subject: &str) -> String {
    for part in subject.split(',') {
        let t = part.trim();
        if let Some(cn) = t.strip_prefix("CN=") {
            return cn.trim_matches('"').to_string();
        }
    }
    String::new()
}

pub fn has_suspicious_command_pattern(cmd: &str) -> Option<(&'static str, &'static str, &'static str)> {
    let lower = cmd.to_lowercase();
    if lower.contains("-encodedcommand")
        || lower.contains(" -enc ")
        || lower.contains("frombase64string")
        || lower.contains("invoke-expression")
        || lower.contains("downloadstring(")
    {
        return Some((
            "critical",
            "Obfuscated / encoded PowerShell command detected",
            "Gizlenmiş veya kodlanmış (encoded) şüpheli PowerShell komutu tespit edildi",
        ));
    }
    if lower.contains("mshta") || lower.contains("regsvr32 /s /n /u") || lower.contains("certutil -urlcache") {
        return Some((
            "critical",
            "Known LOLBin script/dropper execution technique detected",
            "Zararlı yazılımların sık kullandığı LOLBin betik yürütme tekniği tespit edildi",
        ));
    }
    if lower.contains("wscript") || lower.contains("cscript") || lower.ends_with(".vbs") || lower.ends_with(".js") {
        return Some((
            "high",
            "Windows Script Host persistence (.vbs/.js) detected",
            "Windows Script Host (.vbs/.js) kalıcılık komutu tespit edildi",
        ));
    }
    if lower.contains("\\temp\\") || lower.contains("\\tmp\\") || lower.contains("\\users\\public\\") {
        return Some((
            "high",
            "Runs directly from temporary or Public user folder",
            "Doğrudan geçici (%TEMP%) veya Public klasöründen çalışıyor",
        ));
    }
    None
}

fn classify_risk(
    path: &str,
    cmd: &str,
    sig_status: &str,
    source_type: &str,
) -> Option<(&'static str, &'static str, &'static str)> {
    if let Some(hit) = has_suspicious_command_pattern(cmd) {
        return Some(hit);
    }

    let lower_path = path.to_lowercase();

    if sig_status == "invalid" {
        return Some((
            "critical",
            "Tampered or revoked digital signature detected",
            "Bozulmuş, geçersiz veya iptal edilmiş dijital imza tespit edildi",
        ));
    }

    let in_temp_or_public = lower_path.contains("\\temp\\")
        || lower_path.contains("\\tmp\\")
        || lower_path.contains("\\users\\public\\")
        || lower_path.contains("\\downloads\\");

    let in_appdata = lower_path.contains("\\appdata\\") || lower_path.contains("\\programdata\\");

    if in_temp_or_public && sig_status != "valid" {
        return Some((
            "critical",
            "Unsigned binary executing from Temp/Downloads/Public directory",
            "Temp, İndirilenler veya Public klasöründen çalışan imzasız dosya",
        ));
    }

    if sig_status == "unsigned" && in_appdata {
        return Some((
            "high",
            "Unsigned unknown-source binary running from AppData/ProgramData",
            "AppData/ProgramData içinde kaynağı belirsiz (imzasız) uygulama",
        ));
    }

    if sig_status == "unsigned" && source_type != "running_process" {
        return Some((
            "high",
            "Unsigned persistent startup entry with unverified publisher",
            "Dijital imzası olmayan, yayıncısı belirsiz başlangıç/kalıcılık kaydı",
        ));
    }

    if !path.is_empty() && !Path::new(path).exists() && source_type != "running_process" {
        return Some((
            "medium",
            "Orphaned startup/task pointing to a missing executable",
            "Artık mevcut olmayan bir dosyayı tetikleyen kırık başlangıç/görev kaydı",
        ));
    }

    if sig_status == "unsigned" && source_type == "running_process" {
        return Some((
            "medium",
            "Unsigned background process with unverified origin",
            "Arka planda çalışan imzasız / kaynağı doğrulanmamış işlem",
        ));
    }

    None
}

struct RawCandidate {
    name: String,
    source_type: String,
    location: String,
    target_path: String,
    command_line: String,
    pid: Option<u32>,
}

fn collect_registry_run_candidates() -> Vec<RawCandidate> {
    let mut out = Vec::new();
    let targets = [
        ("HKCU", HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run"),
        ("HKCU", HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\RunOnce"),
        ("HKLM", HKEY_LOCAL_MACHINE, r"Software\Microsoft\Windows\CurrentVersion\Run"),
        ("HKLM", HKEY_LOCAL_MACHINE, r"Software\Microsoft\Windows\CurrentVersion\RunOnce"),
        (
            "HKLM",
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Run",
        ),
    ];

    for (hive_name, hive, subkey) in targets {
        let root = RegKey::predef(hive);
        let Ok(key) = root.open_subkey_with_flags(subkey, KEY_READ) else {
            continue;
        };
        for (name, val) in key.enum_values().flatten() {
            if name.eq_ignore_ascii_case("AetherWin") {
                continue;
            }
            let cmd = String::from_utf8_lossy(&val.bytes)
                .trim_matches('\0')
                .to_string();
            let exe = extract_executable_path(&cmd);
            out.push(RawCandidate {
                name: name.clone(),
                source_type: "registry_run".to_string(),
                location: format!("{hive_name}\\{subkey}::{name}"),
                target_path: exe,
                command_line: cmd,
                pid: None,
            });
        }
    }
    out
}

fn collect_startup_folder_candidates() -> Vec<RawCandidate> {
    let mut out = Vec::new();
    let mut folders = vec![PathBuf::from(
        r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Startup",
    )];
    if let Ok(appdata) = std::env::var("APPDATA") {
        folders.push(
            PathBuf::from(appdata).join(r"Microsoft\Windows\Start Menu\Programs\Startup"),
        );
    }

    for folder in folders {
        let Ok(entries) = fs::read_dir(&folder) else {
            continue;
        };
        for entry in entries.flatten() {
            let p = entry.path();
            if !p.is_file() {
                continue;
            }
            let fname = entry.file_name().to_string_lossy().to_string();
            if fname.eq_ignore_ascii_case("desktop.ini") {
                continue;
            }
            let path_str = p.to_string_lossy().to_string();
            out.push(RawCandidate {
                name: fname,
                source_type: "startup_folder".to_string(),
                location: path_str.clone(),
                target_path: path_str.clone(),
                command_line: path_str,
                pid: None,
            });
        }
    }
    out
}

fn collect_scheduled_task_candidates() -> Vec<RawCandidate> {
    let mut out = Vec::new();
    let script = r#"
Get-ScheduledTask -ErrorAction SilentlyContinue |
  Where-Object { $_.State -ne 'Disabled' -and $_.TaskPath -notlike '\Microsoft\*' } |
  ForEach-Object {
    $act = $_.Actions | Select-Object -First 1
    if ($act -and $act.Execute) {
      [PSCustomObject]@{
        Name = $_.TaskName
        FullPath = ($_.TaskPath + $_.TaskName)
        Execute = $act.Execute
        Args = ($act.Arguments -as [string])
      }
    }
  } | Select-Object -First 40 | ConvertTo-Json -Compress
"#;

    let Ok(json_out) = run_ps(script) else {
        return out;
    };
    if json_out.is_empty() {
        return out;
    }

    let parsed: Vec<serde_json::Value> = if json_out.starts_with('[') {
        serde_json::from_str(&json_out).unwrap_or_default()
    } else {
        serde_json::from_str::<serde_json::Value>(&json_out)
            .map(|v| vec![v])
            .unwrap_or_default()
    };

    for item in parsed {
        let name = item["Name"].as_str().unwrap_or("").to_string();
        let full_path = item["FullPath"].as_str().unwrap_or("").to_string();
        let execute = item["Execute"].as_str().unwrap_or("").to_string();
        let args = item["Args"].as_str().unwrap_or("");
        let cmd = if args.is_empty() {
            execute.clone()
        } else {
            format!("{execute} {args}")
        };
        let target_path = extract_executable_path(&execute);
        out.push(RawCandidate {
            name,
            source_type: "scheduled_task".to_string(),
            location: full_path,
            target_path,
            command_line: cmd,
            pid: None,
        });
    }
    out
}

fn collect_running_process_candidates() -> Vec<RawCandidate> {
    let mut out = Vec::new();
    let mut sys = System::new();
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::everything().without_environ(),
    );

    let self_pid = std::process::id();
    let mut seen_paths = HashSet::new();

    for (pid, p) in sys.processes() {
        let pid_u32 = pid.as_u32();
        if pid_u32 <= 4 || pid_u32 == self_pid {
            continue;
        }
        let name = p.name().to_string_lossy().to_string();
        if is_protected_name(&name) {
            continue;
        }
        let exe_path = p
            .exe()
            .map(|e| e.to_string_lossy().to_string())
            .unwrap_or_default();
        if exe_path.is_empty() {
            continue;
        }
        let lower_exe = exe_path.to_lowercase();
        // Skip standard signed Windows system32 binaries unless script host with suspicious cmd
        let cmd_str = p
            .cmd()
            .iter()
            .map(|s| s.to_string_lossy().to_string())
            .collect::<Vec<_>>()
            .join(" ");

        let is_win_sys = lower_exe.starts_with(r"c:\windows\system32\")
            || lower_exe.starts_with(r"c:\windows\syswow64\");
        if is_win_sys && has_suspicious_command_pattern(&cmd_str).is_none() {
            continue;
        }

        // Only inspect user-writable locations or suspicious commands to stay fast & relevant
        let interesting_loc = lower_exe.contains("\\appdata\\")
            || lower_exe.contains("\\temp\\")
            || lower_exe.contains("\\users\\public\\")
            || lower_exe.contains("\\programdata\\")
            || lower_exe.contains("\\downloads\\")
            || has_suspicious_command_pattern(&cmd_str).is_some();

        if !interesting_loc {
            continue;
        }
        if !seen_paths.insert(lower_exe) {
            continue;
        }

        out.push(RawCandidate {
            name,
            source_type: "running_process".to_string(),
            location: format!("PID {pid_u32}"),
            target_path: exe_path.clone(),
            command_line: if cmd_str.is_empty() { exe_path } else { cmd_str },
            pid: Some(pid_u32),
        });
    }
    out
}

pub fn audit_security_posture() -> Vec<SecurityPostureCheck> {
    let mut checks = Vec::new();
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);

    // 1. Windows Defender Real-Time Protection
    let defender_on = run_ps("(Get-MpComputerStatus -ErrorAction SilentlyContinue).RealTimeProtectionEnabled")
        .map(|s| s.eq_ignore_ascii_case("true"))
        .unwrap_or(false);
    checks.push(SecurityPostureCheck {
        id: "defender_rtp".into(),
        title_en: "Windows Defender Real-Time Protection".into(),
        title_tr: "Windows Defender Gerçek Zamanlı Koruma".into(),
        description_en: "Blocks malware, trojans, and unknown scripts at execution time.".into(),
        description_tr: "Zararlı yazılımları, truva atlarını ve şüpheli betikleri anında engeller.".into(),
        status: if defender_on { "secure" } else { "vulnerable" }.into(),
        detail_en: if defender_on {
            "Active and protecting".into()
        } else {
            "Real-time antivirus shield appears disabled!".into()
        },
        detail_tr: if defender_on {
            "Aktif ve koruma sağlıyor".into()
        } else {
            "Gerçek zamanlı antivirüs koruması kapalı görünüyor!".into()
        },
        requires_admin: true,
        fixable: !defender_on,
    });

    // 2. Windows Firewall (All Profiles)
    let fw_disabled = run_ps(
        "(Get-NetFirewallProfile -ErrorAction SilentlyContinue | Where-Object { -not $_.Enabled }).Count",
    )
    .ok()
    .and_then(|s| s.parse::<u32>().ok())
    .unwrap_or(0);
    let fw_ok = fw_disabled == 0;
    checks.push(SecurityPostureCheck {
        id: "firewall".into(),
        title_en: "Windows Defender Firewall".into(),
        title_tr: "Windows Güvenlik Duvarı".into(),
        description_en: "Filters unauthorized inbound and outbound network connections across all profiles.".into(),
        description_tr: "Tüm ağ profillerinde yetkisiz gelen ve giden bağlantıları filtreler.".into(),
        status: if fw_ok { "secure" } else { "vulnerable" }.into(),
        detail_en: if fw_ok {
            "All 3 firewall profiles enabled".into()
        } else {
            format!("{fw_disabled} firewall profile(s) disabled")
        },
        detail_tr: if fw_ok {
            "3 güvenlik duvarı profili de aktif".into()
        } else {
            format!("{fw_disabled} güvenlik duvarı profili kapalı")
        },
        requires_admin: true,
        fixable: !fw_ok,
    });

    // 3. User Account Control (UAC)
    let uac_on = hklm
        .open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System",
            KEY_READ,
        )
        .ok()
        .and_then(|k| k.get_value::<u32, _>("EnableLUA").ok())
        .map(|v| v == 1)
        .unwrap_or(true);
    checks.push(SecurityPostureCheck {
        id: "uac".into(),
        title_en: "User Account Control (UAC)".into(),
        title_tr: "Kullanıcı Hesabı Denetimi (UAC)".into(),
        description_en: "Prevents silent privilege escalation by unauthorized programs.".into(),
        description_tr: "İzinsiz yazılımların sessizce yönetici yetkisi almasını engeller.".into(),
        status: if uac_on { "secure" } else { "vulnerable" }.into(),
        detail_en: if uac_on {
            "UAC elevation prompts active".into()
        } else {
            "UAC is disabled — silent admin elevation possible".into()
        },
        detail_tr: if uac_on {
            "UAC yetki koruması aktif".into()
        } else {
            "UAC kapalı — uygulamalar sessizce yönetici yetkisi alabilir".into()
        },
        requires_admin: true,
        fixable: !uac_on,
    });

    // 4. SmartScreen App Filter
    let smartscreen_val = hklm
        .open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer",
            KEY_READ,
        )
        .ok()
        .and_then(|k| k.get_value::<String, _>("SmartScreenEnabled").ok())
        .unwrap_or_else(|| "Warn".to_string());
    let ss_on = !smartscreen_val.eq_ignore_ascii_case("Off");
    checks.push(SecurityPostureCheck {
        id: "smartscreen".into(),
        title_en: "Microsoft SmartScreen Filter".into(),
        title_tr: "Microsoft SmartScreen Filtresi".into(),
        description_en: "Warns before running unrecognized or unsigned downloaded apps.".into(),
        description_tr: "İnternetten indirilen kaynağı belirsiz imzasız programlar çalışmadan önce uyarır.".into(),
        status: if ss_on { "secure" } else { "warning" }.into(),
        detail_en: if ss_on {
            format!("Enabled ({smartscreen_val})")
        } else {
            "SmartScreen is turned off".into()
        },
        detail_tr: if ss_on {
            format!("Aktif ({smartscreen_val})")
        } else {
            "SmartScreen koruması kapalı".into()
        },
        requires_admin: true,
        fixable: !ss_on,
    });

    // 5. Remote Desktop (RDP) Exposure
    let rdp_denied = hklm
        .open_subkey_with_flags(
            r"SYSTEM\CurrentControlSet\Control\Terminal Server",
            KEY_READ,
        )
        .ok()
        .and_then(|k| k.get_value::<u32, _>("fDenyTSConnections").ok())
        .map(|v| v != 0)
        .unwrap_or(true);
    checks.push(SecurityPostureCheck {
        id: "rdp_closed".into(),
        title_en: "Remote Desktop (RDP) Hardening".into(),
        title_tr: "Uzak Masaüstü (RDP) Kapatma".into(),
        description_en: "Keeps port 3389 closed unless you actively need remote desktop access.".into(),
        description_tr: "Uzak masaüstü kullanmıyorsanız 3389 portunu kapalı tutarak sızma riskini önler.".into(),
        status: if rdp_denied { "secure" } else { "warning" }.into(),
        detail_en: if rdp_denied {
            "Remote Desktop connections disabled".into()
        } else {
            "RDP is currently enabled (exposed on network)".into()
        },
        detail_tr: if rdp_denied {
            "Uzak Masaüstü bağlantıları kapalı".into()
        } else {
            "Uzak Masaüstü (RDP) şu an açık".into()
        },
        requires_admin: true,
        fixable: !rdp_denied,
    });

    // 6. Windows Script Host (.vbs / .js Dropper Blocker)
    let wsh_disabled = hkcu
        .open_subkey_with_flags(r"Software\Microsoft\Windows Script Host\Settings", KEY_READ)
        .ok()
        .and_then(|k| k.get_value::<u32, _>("Enabled").ok())
        .map(|v| v == 0)
        .unwrap_or(false);
    checks.push(SecurityPostureCheck {
        id: "wsh_block".into(),
        title_en: "Block Windows Script Host (.vbs / .js)".into(),
        title_tr: "Windows Script Host (.vbs / .js) Koruması".into(),
        description_en: "Stops accidental execution of malicious .vbs/.js dropper scripts.".into(),
        description_tr: "Zararlı .vbs ve .js betik dosyalarının doğrudan çalıştırılmasını engeller.".into(),
        status: if wsh_disabled { "secure" } else { "warning" }.into(),
        detail_en: if wsh_disabled {
            "WSH script execution hardened".into()
        } else {
            "WSH enabled by default (recommended to disable for safety)".into()
        },
        detail_tr: if wsh_disabled {
            "WSH betik çalıştırma kısıtlı (güvenli)".into()
        } else {
            "WSH açık (zararlı .vbs/.js betiklerine karşı kapatılması önerilir)".into()
        },
        requires_admin: false,
        fixable: !wsh_disabled,
    });

    // 7. SMBv1 Legacy Protocol Check
    let smbv1_enabled = hklm
        .open_subkey_with_flags(
            r"SYSTEM\CurrentControlSet\Services\LanmanServer\Parameters",
            KEY_READ,
        )
        .ok()
        .and_then(|k| k.get_value::<u32, _>("SMB1").ok())
        .map(|v| v == 1)
        .unwrap_or(false);
    checks.push(SecurityPostureCheck {
        id: "smbv1_off".into(),
        title_en: "Legacy SMBv1 Protocol Disabled".into(),
        title_tr: "Eski SMBv1 Protokolü Kapalı".into(),
        description_en: "Ensures the deprecated SMBv1 ransomware attack vector stays disabled.".into(),
        description_tr: "Fidye yazılımlarının hedef aldığı eski SMBv1 protokolünün kapalı olmasını doğrular.".into(),
        status: if !smbv1_enabled { "secure" } else { "vulnerable" }.into(),
        detail_en: if !smbv1_enabled {
            "SMBv1 is disabled".into()
        } else {
            "Vulnerable SMBv1 protocol is enabled!".into()
        },
        detail_tr: if !smbv1_enabled {
            "SMBv1 devre dışı".into()
        } else {
            "Güvensiz SMBv1 protokolü etkin!".into()
        },
        requires_admin: true,
        fixable: smbv1_enabled,
    });

    checks
}

pub fn run_full_security_scan() -> SecurityScanReport {
    let mut candidates = collect_registry_run_candidates();
    candidates.extend(collect_startup_folder_candidates());
    candidates.extend(collect_scheduled_task_candidates());
    candidates.extend(collect_running_process_candidates());

    let paths: Vec<String> = candidates.iter().map(|c| c.target_path.clone()).collect();
    let sig_map = batch_check_signatures(&paths);

    let mut threats = Vec::new();
    for (idx, cand) in candidates.into_iter().enumerate() {
        let lower_path = cand.target_path.to_lowercase();
        let (sig_status, publisher) = sig_map
            .get(&lower_path)
            .cloned()
            .unwrap_or_else(|| ("unknown".to_string(), String::new()));

        let Some((risk, reason_en, reason_tr)) =
            classify_risk(&cand.target_path, &cand.command_line, &sig_status, &cand.source_type)
        else {
            continue;
        };

        let exe_name = Path::new(&cand.target_path)
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| cand.name.clone());

        let can_block_exe = exe_name.to_lowercase().ends_with(".exe")
            && !is_unblockable_system_exe(&exe_name);
        let can_quarantine_file = !cand.target_path.is_empty()
            && Path::new(&cand.target_path).is_file()
            && !is_unblockable_system_exe(&exe_name);
        let can_delete_entry = cand.source_type != "running_process";

        threats.push(SecurityThreatItem {
            id: format!("thr-{}-{idx}", cand.source_type),
            name: cand.name,
            source_type: cand.source_type,
            location: cand.location,
            target_path: cand.target_path,
            command_line: cand.command_line,
            pid: cand.pid,
            signature_status: sig_status,
            publisher: if publisher.is_empty() {
                "Unknown / Unverified".to_string()
            } else {
                publisher
            },
            risk_level: risk.to_string(),
            reason_en: reason_en.to_string(),
            reason_tr: reason_tr.to_string(),
            can_delete_entry,
            can_quarantine_file,
            can_block_exe,
        });
    }

    // Sort critical -> high -> medium -> low
    threats.sort_by_key(|t| match t.risk_level.as_str() {
        "critical" => 0,
        "high" => 1,
        "medium" => 2,
        _ => 3,
    });

    let posture = audit_security_posture();
    let blocked_apps = load_blocked_apps();
    let quarantined_items = load_quarantine();

    // Compute Security Score (0..100)
    let mut score: i32 = 100;
    for t in &threats {
        match t.risk_level.as_str() {
            "critical" => score -= 18,
            "high" => score -= 10,
            "medium" => score -= 4,
            _ => {}
        }
    }
    for p in &posture {
        match p.status.as_str() {
            "vulnerable" => score -= 14,
            "warning" => score -= 6,
            _ => {}
        }
    }
    let security_score = score.clamp(10, 100) as u8;

    append_audit_log(
        "manual",
        "security",
        format!("Security Scan Completed (Score: {security_score}/100)"),
        format!(
            "{} suspicious item(s) found across startup, tasks & background processes",
            threats.len()
        ),
        true,
    );

    SecurityScanReport {
        scanned_at: Utc::now().to_rfc3339(),
        security_score,
        threats,
        posture,
        blocked_apps,
        quarantined_items,
    }
}

/// Force-kills a stubborn process AND its entire child process tree
pub fn force_kill_process_tree(pid: u32) -> SecurityActionResult {
    if pid <= 4 || pid == std::process::id() {
        return SecurityActionResult {
            success: false,
            message: "Cannot force-kill protected system process.".into(),
        };
    }

    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);
    if let Some(proc_info) = sys.process(sysinfo::Pid::from_u32(pid)) {
        let name = proc_info.name().to_string_lossy().to_string();
        if is_protected_name(&name) {
            return SecurityActionResult {
                success: false,
                message: format!("{name} is a core Windows system process and cannot be killed."),
            };
        }
    }

    let mut cmd = Command::new("taskkill");
    cmd.args(["/F", "/T", "/PID", &pid.to_string()]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    match cmd.output() {
        Ok(out) if out.status.success() => {
            append_audit_log(
                "manual",
                "security",
                format!("Force-Killed Process Tree (PID {pid})"),
                "Terminated process and all watchdog child processes",
                true,
            );
            SecurityActionResult {
                success: true,
                message: format!("Force-killed PID {pid} and its process tree."),
            }
        }
        Ok(out) => {
            let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
            SecurityActionResult {
                success: false,
                message: if err.is_empty() {
                    format!("Could not terminate PID {pid}. Try running AetherWin as Administrator.")
                } else {
                    err
                },
            }
        }
        Err(e) => SecurityActionResult {
            success: false,
            message: format!("taskkill failed: {e}"),
        },
    }
}

/// Permanently deletes a Registry Run/RunOnce entry, Startup Folder item, or Scheduled Task
pub fn delete_persistence_entry(source_type: &str, location: &str) -> SecurityActionResult {
    match source_type {
        "registry_run" => {
            let Some((key_path, value_name)) = location.split_once("::") else {
                return SecurityActionResult {
                    success: false,
                    message: "Invalid registry persistence location.".into(),
                };
            };
            let (hive_str, subkey) = if let Some(rest) = key_path.strip_prefix("HKLM\\") {
                ("HKLM", rest)
            } else if let Some(rest) = key_path.strip_prefix("HKCU\\") {
                ("HKCU", rest)
            } else {
                return SecurityActionResult {
                    success: false,
                    message: "Unsupported registry hive.".into(),
                };
            };

            if hive_str == "HKLM" && !is_elevated() {
                return SecurityActionResult {
                    success: false,
                    message: "Administrator privileges required to delete HKLM startup entries.".into(),
                };
            }

            let root = if hive_str == "HKLM" {
                RegKey::predef(HKEY_LOCAL_MACHINE)
            } else {
                RegKey::predef(HKEY_CURRENT_USER)
            };

            match root.open_subkey_with_flags(subkey, KEY_WRITE) {
                Ok(key) => match key.delete_value(value_name) {
                    Ok(()) => {
                        append_audit_log(
                            "manual",
                            "security",
                            format!("Deleted Startup Entry: {value_name}"),
                            format!("Removed permanently from {key_path}"),
                            true,
                        );
                        SecurityActionResult {
                            success: true,
                            message: format!("Permanently deleted startup command '{value_name}'."),
                        }
                    }
                    Err(e) => SecurityActionResult {
                        success: false,
                        message: format!("Failed deleting registry value: {e}"),
                    },
                },
                Err(e) => SecurityActionResult {
                    success: false,
                    message: format!("Cannot open registry key: {e}"),
                },
            }
        }
        "startup_folder" => {
            let p = Path::new(location);
            if !p.exists() {
                return SecurityActionResult {
                    success: true,
                    message: "Startup folder entry was already removed.".into(),
                };
            }
            match fs::remove_file(p) {
                Ok(()) => {
                    append_audit_log(
                        "manual",
                        "security",
                        "Deleted Startup Folder File",
                        location,
                        true,
                    );
                    SecurityActionResult {
                        success: true,
                        message: "Removed file from Windows Startup folder.".into(),
                    }
                }
                Err(e) => SecurityActionResult {
                    success: false,
                    message: format!("Failed removing startup file (Admin may be needed): {e}"),
                },
            }
        }
        "scheduled_task" => {
            let mut cmd = Command::new("schtasks");
            cmd.args(["/Delete", "/TN", location, "/F"]);
            #[cfg(windows)]
            cmd.creation_flags(CREATE_NO_WINDOW);
            match cmd.output() {
                Ok(out) if out.status.success() => {
                    append_audit_log(
                        "manual",
                        "security",
                        format!("Deleted Scheduled Task: {location}"),
                        "Removed persistent Windows scheduled task",
                        true,
                    );
                    SecurityActionResult {
                        success: true,
                        message: format!("Deleted scheduled task '{location}'."),
                    }
                }
                Ok(out) => SecurityActionResult {
                    success: false,
                    message: format!(
                        "Failed deleting task (Admin required): {}",
                        String::from_utf8_lossy(&out.stderr).trim()
                    ),
                },
                Err(e) => SecurityActionResult {
                    success: false,
                    message: format!("schtasks error: {e}"),
                },
            }
        }
        _ => SecurityActionResult {
            success: false,
            message: "Unsupported persistence source type.".into(),
        },
    }
}

/// Force-kills any running instances of the file, then moves it safely into AetherWin Quarantine
pub fn quarantine_file(file_path: &str, reason: &str) -> SecurityActionResult {
    let path = Path::new(file_path);
    if !path.is_file() {
        return SecurityActionResult {
            success: false,
            message: "Target file not found on disk.".into(),
        };
    }

    let file_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "unknown.bin".into());

    if is_unblockable_system_exe(&file_name)
        || file_path.to_lowercase().starts_with(r"c:\windows\system32\")
    {
        return SecurityActionResult {
            success: false,
            message: format!("Refused to quarantine protected Windows file '{file_name}'."),
        };
    }

    // Force-kill any running process holding this executable first
    if file_name.to_lowercase().ends_with(".exe") {
        let mut tk = Command::new("taskkill");
        tk.args(["/F", "/T", "/IM", &file_name]);
        #[cfg(windows)]
        tk.creation_flags(CREATE_NO_WINDOW);
        let _ = tk.output();
        std::thread::sleep(std::time::Duration::from_millis(250));
    }

    let id = format!("q-{}", Utc::now().timestamp_millis());
    let dest = quarantine_dir().join(format!("{id}_{file_name}.quarantined"));

    let move_res = fs::rename(path, &dest).or_else(|_| {
        fs::copy(path, &dest)?;
        fs::remove_file(path)
    });

    match move_res {
        Ok(()) => {
            let mut list = load_quarantine();
            list.insert(
                0,
                QuarantineEntry {
                    id,
                    file_name: file_name.clone(),
                    original_path: file_path.to_string(),
                    quarantined_path: dest.to_string_lossy().to_string(),
                    quarantined_at: Utc::now().to_rfc3339(),
                    reason: reason.to_string(),
                },
            );
            save_quarantine(&list);
            append_audit_log(
                "manual",
                "security",
                format!("Quarantined: {file_name}"),
                format!("Neutralized from {file_path}"),
                true,
            );
            SecurityActionResult {
                success: true,
                message: format!("'{file_name}' stopped and isolated safely in Quarantine."),
            }
        }
        Err(e) => SecurityActionResult {
            success: false,
            message: format!("Could not move file to Quarantine (run as Administrator): {e}"),
        },
    }
}

pub fn restore_quarantined_file(id: &str) -> SecurityActionResult {
    let mut list = load_quarantine();
    let Some(pos) = list.iter().position(|q| q.id == id) else {
        return SecurityActionResult {
            success: false,
            message: "Quarantine item not found.".into(),
        };
    };
    let entry = list[pos].clone();
    let src = Path::new(&entry.quarantined_path);
    let dst = Path::new(&entry.original_path);
    if let Some(parent) = dst.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let res = fs::rename(src, dst).or_else(|_| {
        fs::copy(src, dst)?;
        fs::remove_file(src)
    });
    match res {
        Ok(()) => {
            list.remove(pos);
            save_quarantine(&list);
            append_audit_log(
                "manual",
                "security",
                format!("Restored from Quarantine: {}", entry.file_name),
                entry.original_path,
                true,
            );
            SecurityActionResult {
                success: true,
                message: format!("Restored '{}' to its original location.", entry.file_name),
            }
        }
        Err(e) => SecurityActionResult {
            success: false,
            message: format!("Failed restoring file: {e}"),
        },
    }
}

pub fn delete_quarantined_permanently(id: &str) -> SecurityActionResult {
    let mut list = load_quarantine();
    let Some(pos) = list.iter().position(|q| q.id == id) else {
        return SecurityActionResult {
            success: false,
            message: "Quarantine item not found.".into(),
        };
    };
    let entry = list.remove(pos);
    let _ = fs::remove_file(&entry.quarantined_path);
    save_quarantine(&list);
    append_audit_log(
        "manual",
        "security",
        format!("Permanently Deleted: {}", entry.file_name),
        "Removed from AetherWin Quarantine",
        true,
    );
    SecurityActionResult {
        success: true,
        message: format!("Permanently deleted '{}'.", entry.file_name),
    }
}

/// Permanently blocks an executable from ever running again using Windows IFEO
pub fn block_executable_ifeo(exe_name: &str, reason: &str) -> SecurityActionResult {
    let clean_name = Path::new(exe_name)
        .file_name()
        .map(|n| n.to_string_lossy().trim().to_string())
        .unwrap_or_default();

    if clean_name.is_empty() || !clean_name.to_lowercase().ends_with(".exe") {
        return SecurityActionResult {
            success: false,
            message: "Please provide a valid .exe filename (e.g. suspicious.exe).".into(),
        };
    }

    if is_unblockable_system_exe(&clean_name) {
        return SecurityActionResult {
            success: false,
            message: format!("'{clean_name}' is a protected Windows binary and cannot be blocked."),
        };
    }

    if !is_elevated() {
        return SecurityActionResult {
            success: false,
            message: "Administrator privileges are required to permanently block executables (IFEO).".into(),
        };
    }

    // Force-kill currently running instances first
    let mut tk = Command::new("taskkill");
    tk.args(["/F", "/T", "/IM", &clean_name]);
    #[cfg(windows)]
    tk.creation_flags(CREATE_NO_WINDOW);
    let _ = tk.output();

    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let subkey = format!(r"{IFEO_BASE}\{clean_name}");
    match hklm.create_subkey(&subkey) {
        Ok((key, _)) => match key.set_value("Debugger", &IFEO_BLOCK_DEBUGGER) {
            Ok(()) => {
                let mut list = load_blocked_apps();
                if !list.iter().any(|b| b.exe_name.eq_ignore_ascii_case(&clean_name)) {
                    list.insert(
                        0,
                        BlockedAppEntry {
                            exe_name: clean_name.clone(),
                            blocked_at: Utc::now().to_rfc3339(),
                            reason: reason.to_string(),
                        },
                    );
                    save_blocked_apps(&list);
                }
                append_audit_log(
                    "manual",
                    "security",
                    format!("Permanently Blocked: {clean_name}"),
                    "Applied Windows IFEO execution block + killed active instances",
                    true,
                );
                SecurityActionResult {
                    success: true,
                    message: format!("'{clean_name}' is now permanently blocked by Windows IFEO."),
                }
            }
            Err(e) => SecurityActionResult {
                success: false,
                message: format!("Failed writing IFEO block: {e}"),
            },
        },
        Err(e) => SecurityActionResult {
            success: false,
            message: format!("Failed creating IFEO registry key: {e}"),
        },
    }
}

pub fn unblock_executable_ifeo(exe_name: &str) -> SecurityActionResult {
    if !is_elevated() {
        return SecurityActionResult {
            success: false,
            message: "Administrator privileges are required to remove an IFEO block.".into(),
        };
    }
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let subkey = format!(r"{IFEO_BASE}\{exe_name}");
    if let Ok(key) = hklm.open_subkey_with_flags(&subkey, KEY_WRITE) {
        let _ = key.delete_value("Debugger");
    }
    let _ = hklm.delete_subkey(&subkey);

    let mut list = load_blocked_apps();
    list.retain(|b| !b.exe_name.eq_ignore_ascii_case(exe_name));
    save_blocked_apps(&list);

    append_audit_log(
        "manual",
        "security",
        format!("Unblocked: {exe_name}"),
        "Removed Windows IFEO execution block",
        true,
    );
    SecurityActionResult {
        success: true,
        message: format!("Execution block removed for '{exe_name}'."),
    }
}

pub fn fix_security_posture_issue(check_id: &str) -> SecurityActionResult {
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);

    match check_id {
        "wsh_block" => {
            match hkcu.create_subkey(r"Software\Microsoft\Windows Script Host\Settings") {
                Ok((key, _)) => match key.set_value("Enabled", &0u32) {
                    Ok(()) => {
                        append_audit_log(
                            "manual",
                            "security",
                            "Hardened Windows Script Host",
                            "Disabled .vbs/.js direct execution via WSH",
                            true,
                        );
                        SecurityActionResult {
                            success: true,
                            message: "Windows Script Host (.vbs/.js) execution disabled.".into(),
                        }
                    }
                    Err(e) => SecurityActionResult {
                        success: false,
                        message: format!("Registry write failed: {e}"),
                    },
                },
                Err(e) => SecurityActionResult {
                    success: false,
                    message: format!("Registry key open failed: {e}"),
                },
            }
        }
        "defender_rtp" => {
            if !is_elevated() {
                return SecurityActionResult {
                    success: false,
                    message: "Administrator privileges required to enable Defender Real-Time Protection.".into(),
                };
            }
            match run_ps("Set-MpPreference -DisableRealtimeMonitoring $false") {
                Ok(_) => {
                    append_audit_log("manual", "security", "Enabled Defender Real-Time Protection", "Active AV protection restored", true);
                    SecurityActionResult {
                        success: true,
                        message: "Windows Defender Real-Time Protection enabled.".into(),
                    }
                }
                Err(e) => SecurityActionResult {
                    success: false,
                    message: format!("Could not enable Defender (Tamper Protection may require Windows Security app): {e}"),
                },
            }
        }
        "firewall" => {
            if !is_elevated() {
                return SecurityActionResult {
                    success: false,
                    message: "Administrator privileges required to enable Windows Firewall.".into(),
                };
            }
            match run_ps("Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled True") {
                Ok(_) => {
                    append_audit_log("manual", "security", "Enabled Windows Firewall", "All 3 profiles hardened", true);
                    SecurityActionResult {
                        success: true,
                        message: "Windows Defender Firewall enabled on all profiles.".into(),
                    }
                }
                Err(e) => SecurityActionResult {
                    success: false,
                    message: format!("Failed enabling Firewall: {e}"),
                },
            }
        }
        "uac" => {
            if !is_elevated() {
                return SecurityActionResult {
                    success: false,
                    message: "Administrator privileges required to enable UAC.".into(),
                };
            }
            match hklm.create_subkey(r"SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System") {
                Ok((key, _)) => {
                    let _ = key.set_value("EnableLUA", &1u32);
                    let _ = key.set_value("ConsentPromptBehaviorAdmin", &5u32);
                    append_audit_log("manual", "security", "Hardened UAC Policy", "Enabled UAC elevation protection", true);
                    SecurityActionResult {
                        success: true,
                        message: "UAC enabled (reboot recommended to apply fully).".into(),
                    }
                }
                Err(e) => SecurityActionResult {
                    success: false,
                    message: format!("Failed updating UAC: {e}"),
                },
            }
        }
        "smartscreen" => {
            if !is_elevated() {
                return SecurityActionResult {
                    success: false,
                    message: "Administrator privileges required to enable SmartScreen.".into(),
                };
            }
            match hklm.create_subkey(r"SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer") {
                Ok((key, _)) => {
                    let _ = key.set_value("SmartScreenEnabled", &"Warn");
                    append_audit_log("manual", "security", "Enabled SmartScreen", "Set SmartScreen filter to Warn", true);
                    SecurityActionResult {
                        success: true,
                        message: "SmartScreen app filter enabled.".into(),
                    }
                }
                Err(e) => SecurityActionResult {
                    success: false,
                    message: format!("Failed enabling SmartScreen: {e}"),
                },
            }
        }
        "rdp_closed" => {
            if !is_elevated() {
                return SecurityActionResult {
                    success: false,
                    message: "Administrator privileges required to close RDP.".into(),
                };
            }
            match hklm.create_subkey(r"SYSTEM\CurrentControlSet\Control\Terminal Server") {
                Ok((key, _)) => {
                    let _ = key.set_value("fDenyTSConnections", &1u32);
                    append_audit_log("manual", "security", "Closed Remote Desktop (RDP)", "Disabled inbound RDP exposure", true);
                    SecurityActionResult {
                        success: true,
                        message: "Remote Desktop (RDP) disabled securely.".into(),
                    }
                }
                Err(e) => SecurityActionResult {
                    success: false,
                    message: format!("Failed disabling RDP: {e}"),
                },
            }
        }
        "smbv1_off" => {
            if !is_elevated() {
                return SecurityActionResult {
                    success: false,
                    message: "Administrator privileges required to disable SMBv1.".into(),
                };
            }
            match hklm.create_subkey(r"SYSTEM\CurrentControlSet\Services\LanmanServer\Parameters") {
                Ok((key, _)) => {
                    let _ = key.set_value("SMB1", &0u32);
                    append_audit_log("manual", "security", "Disabled Legacy SMBv1", "Closed SMBv1 attack vector", true);
                    SecurityActionResult {
                        success: true,
                        message: "SMBv1 protocol disabled securely.".into(),
                    }
                }
                Err(e) => SecurityActionResult {
                    success: false,
                    message: format!("Failed disabling SMBv1: {e}"),
                },
            }
        }
        _ => SecurityActionResult {
            success: false,
            message: "Unknown security posture check.".into(),
        },
    }
}

pub fn run_defender_quick_scan() -> SecurityActionResult {
    match run_ps("Start-MpScan -ScanType QuickScan") {
        Ok(_) => {
            append_audit_log(
                "manual",
                "security",
                "Windows Defender Quick Scan Complete",
                "Completed native Microsoft Defender malware scan",
                true,
            );
            SecurityActionResult {
                success: true,
                message: "Windows Defender Quick Scan completed cleanly.".into(),
            }
        }
        Err(e) => SecurityActionResult {
            success: false,
            message: format!("Defender Quick Scan note: {e}"),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn suspicious_command_heuristics_catch_encoded_powershell_and_temp() {
        assert!(has_suspicious_command_pattern("powershell.exe -nop -w hidden -enc AAAA").is_some());
        assert!(has_suspicious_command_pattern(r"C:\Users\Test\AppData\Local\Temp\dropper.exe").is_some());
        assert!(has_suspicious_command_pattern(r"C:\Program Files\Discord\Discord.exe").is_none());
    }

    #[test]
    fn critical_windows_binaries_are_never_blockable() {
        assert!(is_unblockable_system_exe("explorer.exe"));
        assert!(is_unblockable_system_exe("LSASS.EXE"));
        assert!(is_unblockable_system_exe("powershell.exe"));
        assert!(!is_unblockable_system_exe("unknown_miner.exe"));
    }

    #[test]
    fn quoted_and_unquoted_run_paths_extract_cleanly() {
        assert_eq!(
            extract_executable_path(r#""C:\Program Files\App\helper.exe" --minimized"#),
            r"C:\Program Files\App\helper.exe"
        );
        assert_eq!(
            extract_executable_path(r"C:\Tools\My App\runner.exe /bg"),
            r"C:\Tools\My App\runner.exe"
        );
    }
}
