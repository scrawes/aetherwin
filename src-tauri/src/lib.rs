mod cleaner;
mod coordinator;
mod maintenance;
mod models;
mod overlay;
mod performance;
mod processes;
mod security;
mod startup;
mod storage;
mod telemetry;
mod tweaks;

use coordinator::{spawn_background_coordinator, CoordinatorState};
use models::{
    AuditLogEntry, BluetoothBatteryDevice, CleanResult, CleanerCategory, CoordinatorSettings,
    CoordinatorStatus, LatencyResult, MaintenanceResult, NowPlayingInfo, OverlayConfig,
    OverlaySnapshot, PerformanceMode, PerformanceState, PowerPlanInfo, ProcessActionResult,
    ProcessEntry, RestorePointResult, SecurityActionResult, SecurityAlertEvent,
    SecurityScanReport, StartupEntry, SystemTelemetry, TweakActionResult, TweakItem,
};
use std::sync::Arc;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, State, WindowEvent};

// --- Telemetry & System Commands ---

#[tauri::command]
fn get_system_telemetry() -> SystemTelemetry {
    telemetry::collect_telemetry()
}

#[tauri::command]
fn relaunch_as_admin(app: AppHandle) -> Result<(), String> {
    tweaks::relaunch_as_admin()?;
    app.exit(0);
    Ok(())
}

// --- Cleaner Commands ---

#[tauri::command]
async fn scan_junk_files() -> Result<Vec<CleanerCategory>, String> {
    tauri::async_runtime::spawn_blocking(cleaner::scan_junk)
        .await
        .map_err(|e| format!("Scan task failed: {e}"))
}

#[tauri::command]
async fn clean_junk_files(category_ids: Vec<String>) -> Result<CleanResult, String> {
    tauri::async_runtime::spawn_blocking(move || cleaner::clean_categories(&category_ids))
        .await
        .map_err(|e| format!("Clean task failed: {e}"))
}

// --- Process & Background App Guardian Commands ---

#[tauri::command]
fn list_running_processes(state: State<'_, Arc<CoordinatorState>>) -> Vec<ProcessEntry> {
    let settings = state.get_settings();
    processes::list_processes(&settings)
}

#[tauri::command]
fn terminate_process(pid: u32, state: State<'_, Arc<CoordinatorState>>) -> ProcessActionResult {
    let settings = state.get_settings();
    processes::terminate_process(pid, &settings)
}

#[tauri::command]
fn toggle_process_eco_mode(pid: u32, enable: bool) -> ProcessActionResult {
    processes::set_process_eco_mode(pid, enable)
}

#[tauri::command]
async fn trim_ram(state: State<'_, Arc<CoordinatorState>>) -> Result<ProcessActionResult, String> {
    let settings = state.get_settings();
    tauri::async_runtime::spawn_blocking(move || {
        processes::trim_ram_working_sets(&settings, "manual")
    })
    .await
    .map_err(|e| format!("RAM trim failed: {e}"))
}

#[tauri::command]
async fn sweep_background_bloat(
    state: State<'_, Arc<CoordinatorState>>,
) -> Result<ProcessActionResult, String> {
    let settings = state.get_settings();
    tauri::async_runtime::spawn_blocking(move || {
        processes::close_unnecessary_background_apps(&settings, "manual")
    })
    .await
    .map_err(|e| format!("Background sweep failed: {e}"))
}

// --- Performance & Power Plan Commands ---

#[tauri::command]
fn get_performance_state() -> PerformanceState {
    performance::get_performance_state()
}

#[tauri::command]
async fn set_performance_mode(
    mode: PerformanceMode,
    state: State<'_, Arc<CoordinatorState>>,
) -> Result<PerformanceState, String> {
    let settings = state.get_settings();
    tauri::async_runtime::spawn_blocking(move || {
        performance::set_performance_mode(mode, &settings, "manual", None)
    })
    .await
    .map_err(|e| format!("Performance mode switch failed: {e}"))
}

#[tauri::command]
fn set_active_power_plan(guid: String) -> Result<PerformanceState, String> {
    performance::set_power_plan(&guid)?;
    Ok(performance::get_performance_state())
}

#[tauri::command]
fn unlock_ultimate_plan() -> Result<Vec<PowerPlanInfo>, String> {
    performance::unlock_ultimate_performance_plan()
}

// --- Windows 11 Tweaks & Restore Point Commands ---

#[tauri::command]
fn list_windows_tweaks() -> Vec<TweakItem> {
    tweaks::list_tweaks()
}

#[tauri::command]
fn apply_windows_tweak(tweak_id: String) -> TweakActionResult {
    tweaks::apply_tweak(&tweak_id)
}

#[tauri::command]
fn revert_windows_tweak(tweak_id: String) -> TweakActionResult {
    tweaks::revert_tweak(&tweak_id)
}

#[tauri::command]
fn apply_recommended_tweaks() -> Vec<TweakActionResult> {
    tweaks::apply_recommended_tweaks()
}

#[tauri::command]
fn revert_all_tweaks() -> Vec<TweakActionResult> {
    tweaks::revert_all_tweaks()
}

#[tauri::command]
async fn create_system_restore_point(label: Option<String>) -> Result<RestorePointResult, String> {
    tauri::async_runtime::spawn_blocking(move || tweaks::create_restore_point(label))
        .await
        .map_err(|e| format!("Restore point failed: {e}"))
}

// --- Startup Apps Commands ---

#[tauri::command]
fn list_startup_apps() -> Vec<StartupEntry> {
    startup::list_startup_entries()
}

#[tauri::command]
fn toggle_startup_app(scope: String, name: String, enabled: bool) -> Result<StartupEntry, String> {
    startup::set_startup_enabled(&scope, &name, enabled)
}

#[tauri::command]
fn delete_startup_app(scope: String, name: String) -> Result<(), String> {
    startup::delete_startup_entry(&scope, &name)
}

// --- Security Shield & Hard Blocker Commands ---

#[tauri::command]
async fn run_security_scan() -> Result<SecurityScanReport, String> {
    tauri::async_runtime::spawn_blocking(security::run_full_security_scan)
        .await
        .map_err(|e| format!("Security scan failed: {e}"))
}

#[tauri::command]
async fn force_kill_tree(pid: u32) -> Result<SecurityActionResult, String> {
    tauri::async_runtime::spawn_blocking(move || security::force_kill_process_tree(pid))
        .await
        .map_err(|e| format!("Force kill failed: {e}"))
}

#[tauri::command]
async fn delete_persistence_threat(
    source_type: String,
    location: String,
) -> Result<SecurityActionResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        security::delete_persistence_entry(&source_type, &location)
    })
    .await
    .map_err(|e| format!("Delete persistence failed: {e}"))
}

#[tauri::command]
async fn quarantine_threat_file(
    file_path: String,
    reason: String,
) -> Result<SecurityActionResult, String> {
    tauri::async_runtime::spawn_blocking(move || security::quarantine_file(&file_path, &reason))
        .await
        .map_err(|e| format!("Quarantine failed: {e}"))
}

#[tauri::command]
fn restore_quarantine_item(id: String) -> SecurityActionResult {
    security::restore_quarantined_file(&id)
}

#[tauri::command]
fn delete_quarantine_item(id: String) -> SecurityActionResult {
    security::delete_quarantined_permanently(&id)
}

#[tauri::command]
async fn block_executable(exe_name: String, reason: String) -> Result<SecurityActionResult, String> {
    tauri::async_runtime::spawn_blocking(move || security::block_executable_ifeo(&exe_name, &reason))
        .await
        .map_err(|e| format!("IFEO block failed: {e}"))
}

#[tauri::command]
fn unblock_executable(exe_name: String) -> SecurityActionResult {
    security::unblock_executable_ifeo(&exe_name)
}

#[tauri::command]
async fn fix_security_issue(check_id: String) -> Result<SecurityActionResult, String> {
    tauri::async_runtime::spawn_blocking(move || security::fix_security_posture_issue(&check_id))
        .await
        .map_err(|e| format!("Security fix failed: {e}"))
}

#[tauri::command]
async fn run_defender_quick_scan() -> Result<SecurityActionResult, String> {
    tauri::async_runtime::spawn_blocking(security::run_defender_quick_scan)
        .await
        .map_err(|e| format!("Defender scan failed: {e}"))
}

#[tauri::command]
fn get_security_alerts() -> Vec<SecurityAlertEvent> {
    security::get_live_alerts()
}

#[tauri::command]
fn clear_security_alerts() {
    security::clear_live_alerts();
}

// --- Desktop Overlay, Bluetooth Battery & Now Playing Commands ---

#[tauri::command]
async fn get_overlay_snapshot(
    state: State<'_, Arc<CoordinatorState>>,
) -> Result<OverlaySnapshot, String> {
    let settings = state.get_settings();
    tauri::async_runtime::spawn_blocking(move || overlay::collect_overlay_snapshot(&settings))
        .await
        .map_err(|e| format!("Overlay snapshot failed: {e}"))
}

#[tauri::command]
async fn refresh_bluetooth_devices() -> Result<Vec<BluetoothBatteryDevice>, String> {
    tauri::async_runtime::spawn_blocking(|| overlay::fetch_bluetooth_and_batteries(true))
        .await
        .map_err(|e| format!("Bluetooth refresh failed: {e}"))
}

#[tauri::command]
async fn get_now_playing_media() -> Result<NowPlayingInfo, String> {
    tauri::async_runtime::spawn_blocking(|| overlay::fetch_now_playing(true))
        .await
        .map_err(|e| format!("Media poll failed: {e}"))
}

#[tauri::command]
fn media_control(action: String) -> Result<(), String> {
    overlay::send_media_control(&action)
}

#[tauri::command]
async fn update_overlay_config(
    config: OverlayConfig,
    app: AppHandle,
    state: State<'_, Arc<CoordinatorState>>,
) -> Result<CoordinatorSettings, String> {
    let mut settings = state.get_settings();
    settings.overlay = config.clone();
    let saved = state.update_settings(settings)?;
    overlay::sync_overlay_window(&app, &config)?;
    Ok(saved)
}

#[tauri::command]
async fn set_overlay_expanded(
    expanded: bool,
    app: AppHandle,
    state: State<'_, Arc<CoordinatorState>>,
) -> Result<(), String> {
    let settings = state.get_settings();
    overlay::set_overlay_expanded(&app, &settings.overlay, expanded)
}

#[tauri::command]
async fn hide_overlay(
    app: AppHandle,
    state: State<'_, Arc<CoordinatorState>>,
) -> Result<CoordinatorSettings, String> {
    let mut settings = state.get_settings();
    settings.overlay.enabled = false;
    let cfg = settings.overlay.clone();
    let saved = state.update_settings(settings)?;
    overlay::sync_overlay_window(&app, &cfg)?;
    Ok(saved)
}

// --- Background Coordinator & Audit Log Commands ---

#[tauri::command]
fn get_coordinator_settings(state: State<'_, Arc<CoordinatorState>>) -> CoordinatorSettings {
    state.get_settings()
}

#[tauri::command]
async fn save_coordinator_settings(
    settings: CoordinatorSettings,
    app: AppHandle,
    state: State<'_, Arc<CoordinatorState>>,
) -> Result<CoordinatorSettings, String> {
    let _ = startup::set_aetherwin_autostart(settings.start_with_windows);
    let _ = overlay::sync_overlay_window(&app, &settings.overlay);
    state.update_settings(settings)
}

#[tauri::command]
fn get_coordinator_status(state: State<'_, Arc<CoordinatorState>>) -> CoordinatorStatus {
    state.get_status()
}

#[tauri::command]
fn get_audit_logs() -> Vec<AuditLogEntry> {
    storage::load_audit_logs()
}

#[tauri::command]
fn clear_audit_logs() -> Result<(), String> {
    storage::clear_audit_logs()
}

// --- Network & System Maintenance Commands ---

#[tauri::command]
async fn flush_dns_cache() -> Result<MaintenanceResult, String> {
    tauri::async_runtime::spawn_blocking(maintenance::flush_dns_cache)
        .await
        .map_err(|e| format!("DNS flush task failed: {e}"))
}

#[tauri::command]
async fn restart_windows_explorer() -> Result<MaintenanceResult, String> {
    tauri::async_runtime::spawn_blocking(maintenance::restart_windows_explorer)
        .await
        .map_err(|e| format!("Explorer restart failed: {e}"))
}

#[tauri::command]
async fn apply_dns_preset(preset: String) -> Result<MaintenanceResult, String> {
    tauri::async_runtime::spawn_blocking(move || maintenance::apply_dns_preset(&preset))
        .await
        .map_err(|e| format!("DNS preset task failed: {e}"))
}

#[tauri::command]
async fn check_windows_health() -> Result<MaintenanceResult, String> {
    tauri::async_runtime::spawn_blocking(maintenance::check_windows_component_health)
        .await
        .map_err(|e| format!("DISM health check failed: {e}"))
}

#[tauri::command]
async fn measure_dns_latency() -> Result<Vec<LatencyResult>, String> {
    tauri::async_runtime::spawn_blocking(maintenance::measure_dns_latency)
        .await
        .map_err(|e| format!("Latency probe failed: {e}"))
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn setup_tray(app: &AppHandle, state: Arc<CoordinatorState>) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "open", "Open AetherWin Hub", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let perf_item = MenuItem::with_id(
        app,
        "perf_mode",
        "Activate Performance Mode",
        true,
        None::<&str>,
    )?;
    let bal_item = MenuItem::with_id(
        app,
        "bal_mode",
        "Restore Balanced Mode",
        true,
        None::<&str>,
    )?;
    let trim_item = MenuItem::with_id(app, "trim_ram", "Optimize RAM Now", true, None::<&str>)?;
    let overlay_item = MenuItem::with_id(
        app,
        "toggle_overlay",
        "Toggle Desktop Overlay",
        true,
        None::<&str>,
    )?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit AetherWin", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &open_item,
            &sep1,
            &perf_item,
            &bal_item,
            &trim_item,
            &overlay_item,
            &sep2,
            &quit_item,
        ],
    )?;

    let icon = app.default_window_icon().cloned();
    let mut builder = TrayIconBuilder::with_id("aetherwin-tray")
        .menu(&menu)
        .tooltip("AetherWin — Windows 11 Security & Optimization Hub")
        .show_menu_on_left_click(false);
    if let Some(ic) = icon {
        builder = builder.icon(ic);
    }

    let state_for_menu = state.clone();
    builder
        .on_menu_event(move |app, event| match event.id.as_ref() {
            "open" => show_main_window(app),
            "perf_mode" => {
                let settings = state_for_menu.get_settings();
                std::thread::spawn(move || {
                    performance::set_performance_mode(
                        PerformanceMode::Performance,
                        &settings,
                        "manual",
                        None,
                    );
                });
            }
            "bal_mode" => {
                let settings = state_for_menu.get_settings();
                std::thread::spawn(move || {
                    performance::set_performance_mode(
                        PerformanceMode::Balanced,
                        &settings,
                        "manual",
                        None,
                    );
                });
            }
            "trim_ram" => {
                let settings = state_for_menu.get_settings();
                std::thread::spawn(move || {
                    processes::trim_ram_working_sets(&settings, "manual");
                });
            }
            "toggle_overlay" => {
                let mut settings = state_for_menu.get_settings();
                settings.overlay.enabled = !settings.overlay.enabled;
                let cfg = settings.overlay.clone();
                let _ = state_for_menu.update_settings(settings);
                let app_clone = app.clone();
                std::thread::spawn(move || {
                    let _ = overlay::sync_overlay_window(&app_clone, &cfg);
                });
            }
            "quit" => {
                overlay::destroy_overlay_window(app);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let coordinator_state = Arc::new(CoordinatorState::new());
    let state_for_setup = coordinator_state.clone();
    let state_for_close = coordinator_state.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .manage(coordinator_state)
        .setup(move |app| {
            let handle = app.handle().clone();
            setup_tray(&handle, state_for_setup.clone())?;
            spawn_background_coordinator(handle.clone(), state_for_setup.clone());

            let settings = state_for_setup.get_settings();
            if settings.overlay.enabled {
                let h_ov = handle.clone();
                let cfg_ov = settings.overlay.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(600));
                    let _ = overlay::sync_overlay_window(&h_ov, &cfg_ov);
                });
            }

            let args: Vec<String> = std::env::args().collect();
            if args.iter().any(|a| a == "--minimized") {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.hide();
                }
            }
            Ok(())
        })
        .on_window_event(move |window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let settings = state_for_close.get_settings();
                    if settings.minimize_to_tray_on_close {
                        api.prevent_close();
                        let _ = window.hide();
                    } else {
                        overlay::destroy_overlay_window(window.app_handle());
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_system_telemetry,
            relaunch_as_admin,
            scan_junk_files,
            clean_junk_files,
            list_running_processes,
            terminate_process,
            toggle_process_eco_mode,
            trim_ram,
            sweep_background_bloat,
            get_performance_state,
            set_performance_mode,
            set_active_power_plan,
            unlock_ultimate_plan,
            list_windows_tweaks,
            apply_windows_tweak,
            revert_windows_tweak,
            apply_recommended_tweaks,
            revert_all_tweaks,
            create_system_restore_point,
            list_startup_apps,
            toggle_startup_app,
            delete_startup_app,
            run_security_scan,
            force_kill_tree,
            delete_persistence_threat,
            quarantine_threat_file,
            restore_quarantine_item,
            delete_quarantine_item,
            block_executable,
            unblock_executable,
            fix_security_issue,
            run_defender_quick_scan,
            get_security_alerts,
            clear_security_alerts,
            get_overlay_snapshot,
            refresh_bluetooth_devices,
            get_now_playing_media,
            media_control,
            update_overlay_config,
            set_overlay_expanded,
            hide_overlay,
            get_coordinator_settings,
            save_coordinator_settings,
            get_coordinator_status,
            get_audit_logs,
            clear_audit_logs,
            flush_dns_cache,
            restart_windows_explorer,
            apply_dns_preset,
            check_windows_health,
            measure_dns_latency,
        ])
        .run(tauri::generate_context!())
        .expect("error while running AetherWin");
}
