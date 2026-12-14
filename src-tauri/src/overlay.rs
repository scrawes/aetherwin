use crate::models::{
    BluetoothBatteryDevice, CoordinatorSettings, NowPlayingInfo, OverlayConfig, OverlaySnapshot,
};
use crate::performance::current_mode;
use crate::security::get_live_alerts;
use crate::telemetry::collect_telemetry;
use parking_lot::Mutex;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, Instant};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindowBuilder,
};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

struct OverlayCache {
    devices: Vec<BluetoothBatteryDevice>,
    devices_fetched_at: Instant,
    media: NowPlayingInfo,
    media_fetched_at: Instant,
}

static OVERLAY_CACHE: OnceLock<Mutex<OverlayCache>> = OnceLock::new();
static BT_IN_FLIGHT: AtomicBool = AtomicBool::new(false);
static MEDIA_IN_FLIGHT: AtomicBool = AtomicBool::new(false);

fn cache() -> &'static Mutex<OverlayCache> {
    OVERLAY_CACHE.get_or_init(|| {
        Mutex::new(OverlayCache {
            devices: Vec::new(),
            devices_fetched_at: Instant::now() - Duration::from_secs(120),
            media: NowPlayingInfo {
                active: false,
                title: String::new(),
                artist: String::new(),
                app_name: String::new(),
                is_playing: false,
            },
            media_fetched_at: Instant::now() - Duration::from_secs(60),
        })
    })
}

fn run_ps(script: &str) -> Result<String, String> {
    let mut cmd = Command::new("powershell");
    cmd.args(["-NoProfile", "-NonInteractive", "-Command", script]);
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let out = cmd.output().map_err(|e| format!("PS error: {e}"))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

fn classify_device_category(name: &str) -> &'static str {
    let l = name.to_lowercase();
    if l.contains("mouse")
        || l.contains("mx master")
        || l.contains("superlight")
        || l.contains("deathadder")
        || l.contains("viper")
        || l.contains("g pro")
        || l.contains("basilisk")
        || l.contains("aerox")
    {
        "mouse"
    } else if l.contains("head")
        || l.contains("airpod")
        || l.contains("buds")
        || l.contains("ear")
        || l.contains("wh-1000")
        || l.contains("wf-1000")
        || l.contains("arctis")
        || l.contains("audio")
        || l.contains("sony")
        || l.contains("jbl")
        || l.contains("bose")
        || l.contains("beats")
        || l.contains("kulak")
    {
        "audio"
    } else if l.contains("key") || l.contains("klavye") || l.contains("kbd") {
        "keyboard"
    } else if l.contains("xbox")
        || l.contains("dualsense")
        || l.contains("dualshock")
        || l.contains("controller")
        || l.contains("gamepad")
    {
        "gamepad"
    } else {
        "other"
    }
}

/// Reads real Bluetooth peripheral battery levels via Windows PnP DEVPKEY_Bluetooth_Battery
/// plus system laptop battery if present.
pub fn fetch_bluetooth_and_batteries(force: bool) -> Vec<BluetoothBatteryDevice> {
    {
        let c = cache().lock();
        if !force && c.devices_fetched_at.elapsed() < Duration::from_secs(30) {
            return c.devices.clone();
        }
    }

    if BT_IN_FLIGHT.swap(true, Ordering::AcqRel) {
        return cache().lock().devices.clone();
    }

    let script = r#"
$items = @()
try {
  $bt = Get-PnpDevice -Class Bluetooth -Status OK -ErrorAction SilentlyContinue
  foreach ($d in $bt) {
    $prop = Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName '{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2' -ErrorAction SilentlyContinue
    if ($prop -and $null -ne $prop.Data) {
      $pct = [int]$prop.Data
      if ($pct -ge 0 -and $pct -le 100) {
        $items += [PSCustomObject]@{
          Id = $d.InstanceId
          Name = $d.FriendlyName
          Battery = $pct
          Charging = $false
          IsSystem = $false
        }
      }
    }
  }
} catch {}
try {
  $sysBat = Get-CimInstance -ClassName Win32_Battery -ErrorAction SilentlyContinue
  foreach ($b in $sysBat) {
    if ($null -ne $b.EstimatedChargeRemaining) {
      $items += [PSCustomObject]@{
        Id = 'system-battery'
        Name = 'System Battery'
        Battery = [int]$b.EstimatedChargeRemaining
        Charging = ($b.BatteryStatus -eq 2)
        IsSystem = $true
      }
    }
  }
} catch {}
$items | ConvertTo-Json -Compress
"#;

    let mut devices = Vec::new();
    if let Ok(json_out) = run_ps(script) {
        if !json_out.is_empty() && json_out != "null" {
            let parsed: Vec<serde_json::Value> = if json_out.starts_with('[') {
                serde_json::from_str(&json_out).unwrap_or_default()
            } else {
                serde_json::from_str::<serde_json::Value>(&json_out)
                    .map(|v| vec![v])
                    .unwrap_or_default()
            };
            let mut seen_names = std::collections::HashSet::new();
            for item in parsed {
                let name = item["Name"]
                    .as_str()
                    .unwrap_or("Bluetooth Device")
                    .trim()
                    .to_string();
                if name.is_empty() || !seen_names.insert(name.to_lowercase()) {
                    continue;
                }
                let is_sys = item["IsSystem"].as_bool().unwrap_or(false);
                let pct = item["Battery"].as_u64().unwrap_or(0).min(100) as u8;
                devices.push(BluetoothBatteryDevice {
                    id: item["Id"].as_str().unwrap_or(&name).to_string(),
                    category: if is_sys {
                        "system".to_string()
                    } else {
                        classify_device_category(&name).to_string()
                    },
                    name,
                    battery_percent: pct,
                    is_charging: item["Charging"].as_bool().unwrap_or(false),
                });
            }
        }
    }

    {
        let mut c = cache().lock();
        c.devices = devices.clone();
        c.devices_fetched_at = Instant::now();
    }
    BT_IN_FLIGHT.store(false, Ordering::Release);
    devices
}

/// Reads current playing media from Windows 11 Global System Media Transport Controls (GSMTC)
pub fn fetch_now_playing(force: bool) -> NowPlayingInfo {
    {
        let c = cache().lock();
        if !force && c.media_fetched_at.elapsed() < Duration::from_secs(6) {
            return c.media.clone();
        }
    }

    if MEDIA_IN_FLIGHT.swap(true, Ordering::AcqRel) {
        return cache().lock().media.clone();
    }

    let script = r#"
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime | Out-Null
  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
  function Await($WinRtTask, $ResultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    $netTask.Wait(900) | Out-Null
    $netTask.Result
  }
  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime] | Out-Null
  $mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
  $session = $mgr.GetCurrentSession()
  if ($session) {
    $props = Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $pb = $session.GetPlaybackInfo()
    $playing = ($pb.PlaybackStatus.ToString() -eq 'Playing')
    $app = $session.SourceAppUserModelId
    [PSCustomObject]@{
      Active = $true
      Title = [string]$props.Title
      Artist = [string]$props.Artist
      App = [string]$app
      Playing = $playing
    } | ConvertTo-Json -Compress
  }
} catch {}
"#;

    let mut info = NowPlayingInfo {
        active: false,
        title: String::new(),
        artist: String::new(),
        app_name: String::new(),
        is_playing: false,
    };

    if let Ok(json_out) = run_ps(script) {
        if !json_out.is_empty() && json_out.starts_with('{') {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&json_out) {
                let title = val["Title"].as_str().unwrap_or("").trim().to_string();
                let artist = val["Artist"].as_str().unwrap_or("").trim().to_string();
                let raw_app = val["App"].as_str().unwrap_or("").trim().to_string();
                let clean_app = raw_app
                    .split('!')
                    .next()
                    .unwrap_or(&raw_app)
                    .split('.')
                    .next()
                    .unwrap_or(&raw_app)
                    .to_string();
                if !title.is_empty() {
                    info = NowPlayingInfo {
                        active: true,
                        title,
                        artist,
                        app_name: clean_app,
                        is_playing: val["Playing"].as_bool().unwrap_or(false),
                    };
                }
            }
        }
    }

    {
        let mut c = cache().lock();
        c.media = info.clone();
        c.media_fetched_at = Instant::now();
    }
    MEDIA_IN_FLIGHT.store(false, Ordering::Release);
    info
}

pub fn send_media_control(action: &str) -> Result<(), String> {
    #[cfg(windows)]
    unsafe {
        use std::mem::size_of;
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP,
            VK_MEDIA_NEXT_TRACK, VK_MEDIA_PLAY_PAUSE, VK_MEDIA_PREV_TRACK,
        };

        let vk = match action {
            "play_pause" => VK_MEDIA_PLAY_PAUSE,
            "next" => VK_MEDIA_NEXT_TRACK,
            "prev" => VK_MEDIA_PREV_TRACK,
            _ => return Err("Unknown media action.".into()),
        };

        let inputs = [
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        wScan: 0,
                        dwFlags: Default::default(),
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        wScan: 0,
                        dwFlags: KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
        ];

        SendInput(&inputs, size_of::<INPUT>() as i32);
        cache().lock().media_fetched_at = Instant::now() - Duration::from_secs(30);
        // Refresh media asynchronously in background without blocking caller
        std::thread::spawn(|| {
            std::thread::sleep(Duration::from_millis(250));
            let _ = fetch_now_playing(true);
        });
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = action;
        Ok(())
    }
}

/// Non-blocking snapshot: ALWAYS returns instantaneously (<1ms) using cached BT/Media
/// while kicking off stale background refreshes asynchronously with in-flight guards.
pub fn collect_overlay_snapshot(settings: &CoordinatorSettings) -> OverlaySnapshot {
    let tel = collect_telemetry();

    let (devices, bt_stale, now_playing, media_stale) = {
        let c = cache().lock();
        (
            if settings.overlay.show_bluetooth {
                c.devices.clone()
            } else {
                Vec::new()
            },
            settings.overlay.show_bluetooth
                && c.devices_fetched_at.elapsed() >= Duration::from_secs(30),
            if settings.overlay.show_media {
                c.media.clone()
            } else {
                NowPlayingInfo {
                    active: false,
                    title: String::new(),
                    artist: String::new(),
                    app_name: String::new(),
                    is_playing: false,
                }
            },
            settings.overlay.show_media && c.media_fetched_at.elapsed() >= Duration::from_secs(6),
        )
    };

    if bt_stale && !BT_IN_FLIGHT.load(Ordering::Acquire) {
        std::thread::spawn(|| {
            let _ = fetch_bluetooth_and_batteries(false);
        });
    }
    if media_stale && !MEDIA_IN_FLIGHT.load(Ordering::Acquire) {
        std::thread::spawn(|| {
            let _ = fetch_now_playing(false);
        });
    }

    OverlaySnapshot {
        cpu_usage: tel.cpu_usage,
        ram_usage_percent: tel.ram_usage_percent,
        net_rx_bytes_sec: tel.net_rx_bytes_sec,
        net_tx_bytes_sec: tel.net_tx_bytes_sec,
        mode: current_mode(),
        shield_active: settings.active_shield_enabled,
        recent_alert_count: get_live_alerts().len(),
        devices,
        now_playing,
    }
}

/// Pure geometry calculation (unit-tested) so the overlay window NEVER covers unused screen space.
pub fn compute_overlay_rect(
    mon_w: f64,
    mon_h: f64,
    cfg: &OverlayConfig,
    expanded: bool,
) -> (f64, f64, f64, f64) {
    let is_expanded = expanded && !cfg.click_through && cfg.hover_expand;

    match cfg.style.as_str() {
        "edge_dock" => {
            if is_expanded {
                let w: f64 = 276.0;
                let h: f64 = 176.0;
                let y = ((mon_h - h) * 0.42).max(24.0);
                let x = if cfg.edge_side == "left" {
                    6.0
                } else {
                    (mon_w - w - 6.0).max(6.0)
                };
                (x, y, w, h)
            } else {
                let w: f64 = 16.0;
                let h: f64 = 78.0;
                let y = ((mon_h - h) * 0.42).max(24.0);
                let x = if cfg.edge_side == "left" {
                    0.0
                } else {
                    (mon_w - w).max(0.0)
                };
                (x, y, w, h)
            }
        }
        "mini_pill" => {
            let w: f64 = if is_expanded { 298.0 } else { 256.0 };
            let h: f64 = if is_expanded { 156.0 } else { 36.0 };
            let margin = 14.0;
            let (x, y) = match cfg.position.as_str() {
                "top-left" => (margin, margin),
                "bottom-left" => (margin, (mon_h - h - 56.0).max(margin)),
                "bottom-right" => ((mon_w - w - margin).max(margin), (mon_h - h - 56.0).max(margin)),
                _ => ((mon_w - w - margin).max(margin), margin),
            };
            (x, y, w, h)
        }
        _ => {
            // "dynamic_island" — Top-center razor-slim capsule
            let w: f64 = if is_expanded { 312.0 } else { 228.0 };
            let h: f64 = if is_expanded { 160.0 } else { 34.0 };
            let x = ((mon_w - w) * 0.5).max(8.0);
            let y: f64 = 6.0;
            (x, y, w, h)
        }
    }
}

fn monitor_logical_size(app: &AppHandle) -> (f64, f64) {
    app.primary_monitor()
        .ok()
        .flatten()
        .map(|m| {
            let scale = m.scale_factor().max(1.0);
            let sz = m.size();
            (sz.width as f64 / scale, sz.height as f64 / scale)
        })
        .unwrap_or((1920.0, 1080.0))
}

/// MUST only be called from an async command or background thread (NEVER a sync Tauri command)
/// to avoid Windows WebView2 main-thread COM deadlock.
pub fn sync_overlay_window(app: &AppHandle, cfg: &OverlayConfig) -> Result<(), String> {
    if !cfg.enabled {
        if let Some(win) = app.get_webview_window("overlay") {
            let _ = win.set_ignore_cursor_events(false);
            let _ = win.hide();
        }
        let _ = app.emit("overlay-config-changed", cfg.clone());
        return Ok(());
    }

    let (mon_w, mon_h) = monitor_logical_size(app);
    let (x, y, w, h) = compute_overlay_rect(mon_w, mon_h, cfg, false);

    let win = if let Some(existing) = app.get_webview_window("overlay") {
        existing
    } else {
        WebviewWindowBuilder::new(
            app,
            "overlay",
            WebviewUrl::App("index.html?window=overlay".into()),
        )
        .title("AetherWin HUD")
        .inner_size(w, h)
        .position(x, y)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .focused(false)
        .visible(false)
        .build()
        .map_err(|e| format!("Failed creating overlay window: {e}"))?
    };

    let _ = win.set_size(LogicalSize::new(w, h));
    let _ = win.set_position(LogicalPosition::new(x, y));
    let _ = win.set_ignore_cursor_events(cfg.click_through);
    let _ = win.show();
    let _ = app.emit("overlay-config-changed", cfg.clone());
    Ok(())
}

pub fn set_overlay_expanded(
    app: &AppHandle,
    cfg: &OverlayConfig,
    expanded: bool,
) -> Result<(), String> {
    if !cfg.enabled {
        return Ok(());
    }
    if let Some(win) = app.get_webview_window("overlay") {
        let (mon_w, mon_h) = monitor_logical_size(app);
        let (x, y, w, h) = compute_overlay_rect(mon_w, mon_h, cfg, expanded);
        let _ = win.set_size(LogicalSize::new(w, h));
        let _ = win.set_position(LogicalPosition::new(x, y));
    }
    Ok(())
}

pub fn destroy_overlay_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("overlay") {
        let _ = win.destroy();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn peripheral_categories_classify_accurately() {
        assert_eq!(
            classify_device_category("Logitech G Pro X Superlight Mouse"),
            "mouse"
        );
        assert_eq!(classify_device_category("Sony WH-1000XM5 Headphones"), "audio");
        assert_eq!(classify_device_category("AirPods Pro"), "audio");
        assert_eq!(classify_device_category("Keychron K2 Keyboard"), "keyboard");
        assert_eq!(classify_device_category("Xbox Wireless Controller"), "gamepad");
    }

    #[test]
    fn overlay_geometry_is_minimal_when_collapsed_and_expands_cleanly() {
        let mut cfg = OverlayConfig::default();
        // Dynamic Island
        let (x, y, w, h) = compute_overlay_rect(1920.0, 1080.0, &cfg, false);
        assert_eq!(y, 6.0);
        assert!(h <= 36.0 && w <= 240.0);
        assert!((x - (1920.0 - w) / 2.0).abs() < 0.1);

        let (_, _, ew, eh) = compute_overlay_rect(1920.0, 1080.0, &cfg, true);
        assert!(ew > w && eh > h);

        // Edge dock right collapsed is ultra-slim 16px
        cfg.style = "edge_dock".into();
        cfg.edge_side = "right".into();
        let (ex, _, dw, dh) = compute_overlay_rect(1920.0, 1080.0, &cfg, false);
        assert_eq!(dw, 16.0);
        assert_eq!(ex, 1920.0 - 16.0);
        assert!(dh < 90.0);

        // Click-through never expands
        cfg.click_through = true;
        let (_, _, cw, ch) = compute_overlay_rect(1920.0, 1080.0, &cfg, true);
        assert_eq!(cw, 16.0);
        assert_eq!(ch, dh);
    }
}
