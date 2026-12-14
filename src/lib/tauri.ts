import { invoke } from "@tauri-apps/api/core";
import type {
  AuditLogEntry,
  BluetoothBatteryDevice,
  CleanResult,
  CleanerCategory,
  CoordinatorSettings,
  CoordinatorStatus,
  LatencyResult,
  MaintenanceResult,
  NowPlayingInfo,
  OverlayConfig,
  OverlaySnapshot,
  PerformanceMode,
  PerformanceState,
  PowerPlanInfo,
  ProcessActionResult,
  ProcessEntry,
  RestorePointResult,
  SecurityActionResult,
  SecurityAlertEvent,
  SecurityScanReport,
  StartupEntry,
  SystemTelemetry,
  TweakActionResult,
  TweakItem,
} from "@/types";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

const mockSettings: CoordinatorSettings = {
  language: "tr",
  theme: "light",
  autoPilotEnabled: true,
  autoGameBoost: true,
  autoRamTrimEnabled: true,
  ramTrimThresholdPercent: 82,
  autoEcoQosBloat: true,
  closeBloatOnPerformanceMode: false,
  activeShieldEnabled: true,
  autoTerminateCriticalThreats: false,
  overlay: {
    enabled: false,
    style: "dynamic_island",
    position: "top-right",
    edgeSide: "right",
    hoverExpand: true,
    layout: "compact",
    clickThrough: false,
    opacity: 94,
    showSystem: true,
    showNetwork: false,
    showBluetooth: true,
    showMedia: true,
    showShield: false,
  },
  minimizeToTrayOnClose: true,
  startWithWindows: false,
  pollIntervalSeconds: 5,
  watchedHeavyApps: ["cs2.exe", "valorant-win64-shipping.exe", "blender.exe", "obs64.exe"],
  userWhitelist: ["discord.exe", "spotify.exe", "code.exe"],
};

let mockMode: PerformanceMode = "balanced";

async function call<T>(
  cmd: string,
  args?: Record<string, unknown>,
  fallback?: () => T | Promise<T>
): Promise<T> {
  if (isTauriRuntime()) {
    return invoke<T>(cmd, args);
  }
  if (fallback) {
    return fallback();
  }
  throw new Error(`Tauri runtime unavailable for command: ${cmd}`);
}

export const api = {
  getTelemetry: () =>
    call<SystemTelemetry>("get_system_telemetry", undefined, () => ({
      cpuUsage: 19.6 + Math.random() * 8.4,
      cpuBrand: "AMD Ryzen 7 7800X3D",
      cpuCores: 16,
      cpuFrequencyMhz: 4850,
      gpuName: "NVIDIA GeForce RTX 4070 Super",
      ramTotalBytes: 32 * 1024 ** 3,
      ramUsedBytes: (13.4 + Math.random() * 0.7) * 1024 ** 3,
      ramAvailableBytes: 18.6 * 1024 ** 3,
      ramUsagePercent: 41.8 + Math.random() * 2.1,
      swapTotalBytes: 8 * 1024 ** 3,
      swapUsedBytes: 0.5 * 1024 ** 3,
      netRxBytesSec: Math.round((420 + Math.random() * 380) * 1024),
      netTxBytesSec: Math.round((85 + Math.random() * 90) * 1024),
      uptimeSeconds: 31800,
      osName: "Windows 11 Pro",
      osVersion: "Windows 11 24H2 (26300)",
      hostName: "AETHER-STUDIO",
      processCount: 162,
      disks: [
        {
          name: "System NVMe",
          mountPoint: "C:\\",
          fileSystem: "NTFS",
          totalBytes: 1000 * 1024 ** 3,
          usedBytes: 412 * 1024 ** 3,
          availableBytes: 588 * 1024 ** 3,
          usagePercent: 41.2,
        },
        {
          name: "Workspace",
          mountPoint: "D:\\",
          fileSystem: "NTFS",
          totalBytes: 2000 * 1024 ** 3,
          usedBytes: 1180 * 1024 ** 3,
          availableBytes: 820 * 1024 ** 3,
          usagePercent: 59.0,
        },
      ],
      healthScore: 96,
      isAdmin: true,
      timestamp: Date.now(),
    })),

  relaunchAsAdmin: () => call<void>("relaunch_as_admin", undefined, () => undefined),

  scanJunkFiles: () =>
    call<CleanerCategory[]>("scan_junk_files", undefined, () => [
      {
        id: "user_temp",
        nameEn: "User Temporary Files",
        nameTr: "Kullanıcı Geçici Dosyaları",
        descriptionEn: "App installers, extraction leftovers, and temp caches in %TEMP%.",
        descriptionTr: "%TEMP% klasöründeki kurulum artıkları ve geçici uygulama dosyaları.",
        risk: "safe",
        requiresAdmin: false,
        paths: ["C:\\Users\\Bora\\AppData\\Local\\Temp"],
        sizeBytes: 684 * 1024 ** 2,
        fileCount: 492,
        recommended: true,
      },
      {
        id: "windows_temp",
        nameEn: "Windows System Temp",
        nameTr: "Windows Sistem Geçici Dosyaları",
        descriptionEn: "System-wide temporary logs and files stored in C:\\Windows\\Temp.",
        descriptionTr: "C:\\Windows\\Temp içindeki sistem geneli geçici dosya ve günlükler.",
        risk: "safe",
        requiresAdmin: true,
        paths: ["C:\\Windows\\Temp"],
        sizeBytes: 218 * 1024 ** 2,
        fileCount: 136,
        recommended: true,
      },
      {
        id: "browser_caches",
        nameEn: "Browser Media & Code Caches",
        nameTr: "Tarayıcı Önbellekleri",
        descriptionEn: "Cache files only for Chrome, Edge, Brave & Firefox. Passwords & cookies untouched.",
        descriptionTr: "Chrome, Edge, Brave ve Firefox önbellekleri. Şifreler, çerezler ve geçmiş asla silinmez.",
        risk: "safe",
        requiresAdmin: false,
        paths: ["Chrome\\Default\\Cache_Data", "Edge\\Default\\Cache_Data"],
        sizeBytes: 1420 * 1024 ** 2,
        fileCount: 3412,
        recommended: true,
      },
      {
        id: "gpu_shader_cache",
        nameEn: "DirectX & GPU Shader Cache",
        nameTr: "DirectX & GPU Shader Önbelleği",
        descriptionEn: "Stale DirectX, NVIDIA, and AMD compiled shader caches.",
        descriptionTr: "Eski DirectX, NVIDIA ve AMD shader önbellekleri (gerektiğinde otomatik yenilenir).",
        risk: "safe",
        requiresAdmin: false,
        paths: ["%LOCALAPPDATA%\\D3DSCache", "%LOCALAPPDATA%\\NVIDIA\\DXCache"],
        sizeBytes: 512 * 1024 ** 2,
        fileCount: 214,
        recommended: true,
      },
      {
        id: "crash_dumps",
        nameEn: "Crash Dumps & Error Reports",
        nameTr: "Çökme Dökümleri & Hata Raporları",
        descriptionEn: "Windows Error Reporting archives and local application crash dumps.",
        descriptionTr: "Windows Hata Raporlama arşivleri ve uygulama çökme dökümleri.",
        risk: "safe",
        requiresAdmin: false,
        paths: ["%LOCALAPPDATA%\\CrashDumps", "C:\\ProgramData\\Microsoft\\Windows\\WER"],
        sizeBytes: 345 * 1024 ** 2,
        fileCount: 48,
        recommended: true,
      },
      {
        id: "windows_update_cache",
        nameEn: "Windows Update Download Cache",
        nameTr: "Windows Update İndirme Önbelleği",
        descriptionEn: "Old downloaded update installers in SoftwareDistribution\\Download.",
        descriptionTr: "SoftwareDistribution\\Download içindeki eski güncelleme paketleri.",
        risk: "moderate",
        requiresAdmin: true,
        paths: ["C:\\Windows\\SoftwareDistribution\\Download"],
        sizeBytes: 1180 * 1024 ** 2,
        fileCount: 89,
        recommended: false,
      },
    ]),

  cleanJunkFiles: (categoryIds: string[]) =>
    call<CleanResult>("clean_junk_files", { categoryIds }, () => ({
      freedBytes: 2850 * 1024 ** 2,
      deletedFiles: 4302,
      skippedFiles: 11,
      categoriesCleaned: categoryIds,
      errors: [],
    })),

  listProcesses: () =>
    call<ProcessEntry[]>("list_running_processes", undefined, () => [
      {
        pid: 12480,
        name: "chrome.exe",
        memoryBytes: 842 * 1024 ** 2,
        cpuUsage: 4.2,
        category: "user_app",
        isProtected: false,
        isWhitelisted: false,
        ecoModeApplied: false,
        exePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      },
      {
        pid: 8820,
        name: "Code.exe",
        memoryBytes: 618 * 1024 ** 2,
        cpuUsage: 2.1,
        category: "user_app",
        isProtected: false,
        isWhitelisted: true,
        ecoModeApplied: false,
        exePath: "C:\\Users\\Bora\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe",
      },
      {
        pid: 4120,
        name: "OneDrive.exe",
        memoryBytes: 274 * 1024 ** 2,
        cpuUsage: 1.8,
        category: "background_bloat",
        isProtected: false,
        isWhitelisted: false,
        ecoModeApplied: true,
        exePath: "C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe",
      },
      {
        pid: 7812,
        name: "Widgets.exe",
        memoryBytes: 226 * 1024 ** 2,
        cpuUsage: 1.1,
        category: "background_bloat",
        isProtected: false,
        isWhitelisted: false,
        ecoModeApplied: true,
        exePath: "C:\\Program Files\\WindowsApps\\Widgets.exe",
      },
      {
        pid: 9304,
        name: "ms-teams.exe",
        memoryBytes: 312 * 1024 ** 2,
        cpuUsage: 1.4,
        category: "background_bloat",
        isProtected: false,
        isWhitelisted: false,
        ecoModeApplied: false,
        exePath: "C:\\Program Files\\WindowsApps\\MSTeams\\ms-teams.exe",
      },
      {
        pid: 5512,
        name: "obs64.exe",
        memoryBytes: 388 * 1024 ** 2,
        cpuUsage: 5.6,
        category: "heavy_app",
        isProtected: false,
        isWhitelisted: false,
        ecoModeApplied: false,
        exePath: "C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe",
      },
      {
        pid: 1024,
        name: "explorer.exe",
        memoryBytes: 162 * 1024 ** 2,
        cpuUsage: 0.5,
        category: "protected",
        isProtected: true,
        isWhitelisted: false,
        ecoModeApplied: false,
        exePath: "C:\\Windows\\explorer.exe",
      },
      {
        pid: 1488,
        name: "MsMpEng.exe",
        memoryBytes: 198 * 1024 ** 2,
        cpuUsage: 0.3,
        category: "protected",
        isProtected: true,
        isWhitelisted: false,
        ecoModeApplied: false,
        exePath: "C:\\ProgramData\\Microsoft\\Windows Defender\\MsMpEng.exe",
      },
    ]),

  terminateProcess: (pid: number) =>
    call<ProcessActionResult>("terminate_process", { pid }, () => ({
      success: true,
      affectedCount: 1,
      reclaimedBytes: 194 * 1024 ** 2,
      message: `Terminated PID ${pid}.`,
    })),

  toggleProcessEcoMode: (pid: number, enable: boolean) =>
    call<ProcessActionResult>("toggle_process_eco_mode", { pid, enable }, () => ({
      success: true,
      affectedCount: 1,
      reclaimedBytes: 0,
      message: `EcoQoS ${enable ? "enabled" : "disabled"} for PID ${pid}.`,
    })),

  trimRam: () =>
    call<ProcessActionResult>("trim_ram", undefined, () => ({
      success: true,
      affectedCount: 34,
      reclaimedBytes: 840 * 1024 ** 2,
      message: "Optimized 34 processes and reclaimed 840.0 MB RAM.",
    })),

  sweepBackgroundBloat: () =>
    call<ProcessActionResult>("sweep_background_bloat", undefined, () => ({
      success: true,
      affectedCount: 4,
      reclaimedBytes: 512 * 1024 ** 2,
      message: "Closed 4 unnecessary background processes (~512.0 MB).",
    })),

  getPerformanceState: () =>
    call<PerformanceState>("get_performance_state", undefined, () => ({
      mode: mockMode,
      activePowerPlan: {
        guid: "381b4222-f694-41f0-9685-ff5bb260df2e",
        name: mockMode === "performance" ? "Ultimate Performance" : "Balanced",
        isActive: true,
      },
      availablePlans: [
        { guid: "381b4222-f694-41f0-9685-ff5bb260df2e", name: "Balanced", isActive: mockMode === "balanced" },
        { guid: "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c", name: "High Performance", isActive: false },
        { guid: "e9a42b02-d5df-448d-aa00-03f14749eb61", name: "Ultimate Performance", isActive: mockMode === "performance" },
      ],
      previousPlanGuid: null,
      autoActivatedBy: null,
      lastRamReclaimedBytes: 620 * 1024 ** 2,
    })),

  setPerformanceMode: (mode: PerformanceMode) =>
    call<PerformanceState>("set_performance_mode", { mode }, () => {
      mockMode = mode;
      return {
        mode,
        activePowerPlan: {
          guid: "e9a42b02-d5df-448d-aa00-03f14749eb61",
          name: mode === "performance" ? "Ultimate Performance" : mode === "eco" ? "Power Saver" : "Balanced",
          isActive: true,
        },
        availablePlans: [
          { guid: "381b4222-f694-41f0-9685-ff5bb260df2e", name: "Balanced", isActive: mode === "balanced" },
          { guid: "e9a42b02-d5df-448d-aa00-03f14749eb61", name: "Ultimate Performance", isActive: mode === "performance" },
        ],
        previousPlanGuid: null,
        autoActivatedBy: null,
        lastRamReclaimedBytes: 720 * 1024 ** 2,
      };
    }),

  setActivePowerPlan: (guid: string) =>
    call<PerformanceState>("set_active_power_plan", { guid }, () => api.getPerformanceState()),

  unlockUltimatePlan: () =>
    call<PowerPlanInfo[]>("unlock_ultimate_plan", undefined, () => [
      { guid: "381b4222-f694-41f0-9685-ff5bb260df2e", name: "Balanced", isActive: true },
      { guid: "e9a42b02-d5df-448d-aa00-03f14749eb61", name: "Ultimate Performance", isActive: false },
    ]),

  listTweaks: () =>
    call<TweakItem[]>("list_windows_tweaks", undefined, () => [
      {
        id: "game_mode_on",
        category: "gaming",
        titleEn: "Enable Windows 11 Game Mode",
        titleTr: "Windows 11 Oyun Modunu Etkinleştir",
        descriptionEn: "Prioritizes foreground games and suppresses background update overhead.",
        descriptionTr: "Ön plandaki oyunlara öncelik verir ve arka plan güncelleme yükünü baskılar.",
        impactEn: "Steadier frame times",
        impactTr: "Daha stabil kare süreleri",
        risk: "safe",
        requiresAdmin: false,
        registryPath: "HKCU\\Software\\Microsoft\\GameBar",
        isApplied: true,
        hasBackup: true,
      },
      {
        id: "disable_game_dvr",
        category: "gaming",
        titleEn: "Disable Xbox Game DVR Background Capture",
        titleTr: "Xbox Game DVR Arka Plan Kaydını Kapat",
        descriptionEn: "Stops continuous background video buffering by Game DVR to free GPU encoder and VRAM.",
        descriptionTr: "Game DVR'ın sürekli arka plan video kaydını durdurarak GPU ve VRAM yükünü azaltır.",
        impactEn: "+3–8% FPS & lower lag",
        impactTr: "+%3–8 FPS & düşük gecikme",
        risk: "safe",
        requiresAdmin: false,
        registryPath: "HKCU\\System\\GameConfigStore",
        isApplied: true,
        hasBackup: true,
      },
      {
        id: "hw_gpu_scheduling",
        category: "gaming",
        titleEn: "Hardware-Accelerated GPU Scheduling (HAGS)",
        titleTr: "Donanım Hızlandırmalı GPU Zamanlama (HAGS)",
        descriptionEn: "Offloads GPU frame scheduling from CPU to GPU hardware scheduler.",
        descriptionTr: "GPU kare zamanlamasını CPU'dan GPU donanımına aktarır.",
        impactEn: "Lower CPU overhead",
        impactTr: "Daha düşük CPU yükü",
        risk: "moderate",
        requiresAdmin: true,
        registryPath: "HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers",
        isApplied: true,
        hasBackup: true,
      },
      {
        id: "menu_show_delay",
        category: "ui",
        titleEn: "Snappy UI Menu Response (20ms)",
        titleTr: "Hızlı Menü Tepki Süresi (20ms)",
        descriptionEn: "Reduces Windows menu hover animation delay from 400ms to 20ms.",
        descriptionTr: "Windows menü açılma gecikmesini 400ms yerine 20ms seviyesine indirir.",
        impactEn: "Snappier desktop feel",
        impactTr: "Daha akıcı masaüstü hissi",
        risk: "safe",
        requiresAdmin: false,
        registryPath: "HKCU\\Control Panel\\Desktop",
        isApplied: false,
        hasBackup: false,
      },
      {
        id: "disable_bing_search",
        category: "privacy",
        titleEn: "Disable Bing Web Results in Start Menu",
        titleTr: "Başlat Menüsünde Bing Web Aramalarını Kapat",
        descriptionEn: "Keeps Start Menu search strictly local and instant.",
        descriptionTr: "Başlat Menüsü aramasını yerel tutar ve hızlandırır.",
        impactEn: "Instant Start search",
        impactTr: "Anında Başlat araması",
        risk: "safe",
        requiresAdmin: false,
        registryPath: "HKCU\\Software\\Policies\\Microsoft\\Windows\\Explorer",
        isApplied: true,
        hasBackup: true,
      },
      {
        id: "network_throttling_off",
        category: "network",
        titleEn: "Disable Multimedia Network Throttling",
        titleTr: "Multimedya Ağ Kısıtlamasını Kapat",
        descriptionEn: "Removes Windows 11 packet throttling for lower online latency jitter.",
        descriptionTr: "Ağ paket kısıtlamasını kaldırarak çevrimiçi oyunlarda daha stabil ping sağlar.",
        impactEn: "Lower ping jitter",
        impactTr: "Daha düşük ping dalgalanması",
        risk: "advanced",
        requiresAdmin: true,
        registryPath: "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile",
        isApplied: false,
        hasBackup: false,
      },
    ]),

  applyTweak: (tweakId: string) =>
    call<TweakActionResult>("apply_windows_tweak", { tweakId }, () => ({
      tweakId,
      applied: true,
      success: true,
      message: "Applied with backup saved.",
    })),

  revertTweak: (tweakId: string) =>
    call<TweakActionResult>("revert_windows_tweak", { tweakId }, () => ({
      tweakId,
      applied: false,
      success: true,
      message: "Reverted to original state.",
    })),

  applyRecommendedTweaks: () => call<TweakActionResult[]>("apply_recommended_tweaks", undefined, () => []),

  revertAllTweaks: () => call<TweakActionResult[]>("revert_all_tweaks", undefined, () => []),

  createRestorePoint: (label?: string) =>
    call<RestorePointResult>("create_system_restore_point", { label: label ?? null }, () => ({
      success: true,
      message: "System Restore Point created.",
      createdAt: new Date().toISOString(),
    })),

  flushDnsCache: () =>
    call<MaintenanceResult>("flush_dns_cache", undefined, () => ({
      success: true,
      action: "flush_dns",
      message: "Windows DNS resolver cache flushed successfully.",
      detail: null,
    })),

  restartWindowsExplorer: () =>
    call<MaintenanceResult>("restart_windows_explorer", undefined, () => ({
      success: true,
      action: "restart_explorer",
      message: "Windows Explorer restarted cleanly.",
      detail: null,
    })),

  applyDnsPreset: (preset: string) =>
    call<MaintenanceResult>("apply_dns_preset", { preset }, () => ({
      success: true,
      action: "dns_preset",
      message: `DNS switched to ${preset}.`,
      detail: null,
    })),

  checkWindowsHealth: () =>
    call<MaintenanceResult>("check_windows_health", undefined, () => ({
      success: true,
      action: "dism_check",
      message: "Windows 11 Component Store is healthy (no corruption detected).",
      detail: null,
    })),

  measureDnsLatency: () =>
    call<LatencyResult[]>("measure_dns_latency", undefined, () => [
      { target: "Cloudflare 1.1.1.1", avgMs: 11.4, reachable: true },
      { target: "Google 8.8.8.8", avgMs: 16.8, reachable: true },
      { target: "Quad9 9.9.9.9", avgMs: 21.2, reachable: true },
    ]),

  listStartupApps: () =>
    call<StartupEntry[]>("list_startup_apps", undefined, () => [
      {
        id: "HKCU::OneDrive",
        name: "OneDrive",
        command: "\"C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe\" /background",
        scope: "HKCU",
        enabled: true,
        impact: "high",
      },
      {
        id: "HKCU::Discord",
        name: "Discord",
        command: "\"C:\\Users\\Bora\\AppData\\Local\\Discord\\Update.exe\" --processStart Discord.exe",
        scope: "HKCU",
        enabled: true,
        impact: "high",
      },
    ]),

  toggleStartupApp: (scope: string, name: string, enabled: boolean) =>
    call<StartupEntry>("toggle_startup_app", { scope, name, enabled }, () => ({
      id: `${scope}::${name}`,
      name,
      command: "",
      scope: scope as "HKCU" | "HKLM",
      enabled,
      impact: "medium",
    })),

  deleteStartupApp: (scope: string, name: string) =>
    call<void>("delete_startup_app", { scope, name }, () => undefined),

  // --- Security Shield & Hard Blocker ---
  runSecurityScan: () =>
    call<SecurityScanReport>("run_security_scan", undefined, () => ({
      scannedAt: new Date().toISOString(),
      securityScore: 76,
      threats: [
        {
          id: "thr-reg-0",
          name: "UnknownUpdaterHelper",
          sourceType: "registry_run",
          location: "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run::UnknownUpdaterHelper",
          targetPath: "C:\\Users\\Bora\\AppData\\Local\\Temp\\upd_helper.exe",
          commandLine: "\"C:\\Users\\Bora\\AppData\\Local\\Temp\\upd_helper.exe\" --silent",
          pid: null,
          signatureStatus: "unsigned",
          publisher: "Unknown / Unverified",
          riskLevel: "critical",
          reasonEn: "Unsigned binary executing from Temp/Downloads/Public directory",
          reasonTr: "Temp, İndirilenler veya Public klasöründen çalışan imzasız dosya",
          canDeleteEntry: true,
          canQuarantineFile: true,
          canBlockExe: true,
        },
        {
          id: "thr-task-1",
          name: "TelemetrySyncTask",
          sourceType: "scheduled_task",
          location: "\\TelemetrySyncTask",
          targetPath: "C:\\Users\\Bora\\AppData\\Roaming\\SyncNode\\bgagent.exe",
          commandLine: "C:\\Users\\Bora\\AppData\\Roaming\\SyncNode\\bgagent.exe /daemon",
          pid: null,
          signatureStatus: "unsigned",
          publisher: "Unknown / Unverified",
          riskLevel: "high",
          reasonEn: "Unsigned unknown-source binary running from AppData/ProgramData",
          reasonTr: "AppData/ProgramData içinde kaynağı belirsiz (imzasız) uygulama",
          canDeleteEntry: true,
          canQuarantineFile: true,
          canBlockExe: true,
        },
        {
          id: "thr-proc-2",
          name: "orphaned_daemon.exe",
          sourceType: "running_process",
          location: "PID 9412",
          targetPath: "C:\\ProgramData\\HelperKit\\orphaned_daemon.exe",
          commandLine: "C:\\ProgramData\\HelperKit\\orphaned_daemon.exe",
          pid: 9412,
          signatureStatus: "unsigned",
          publisher: "Unknown / Unverified",
          riskLevel: "high",
          reasonEn: "Unsigned unknown-source binary running from AppData/ProgramData",
          reasonTr: "AppData/ProgramData içinde kaynağı belirsiz (imzasız) uygulama",
          canDeleteEntry: false,
          canQuarantineFile: true,
          canBlockExe: true,
        },
      ],
      posture: [
        {
          id: "defender_rtp",
          titleEn: "Windows Defender Real-Time Protection",
          titleTr: "Windows Defender Gerçek Zamanlı Koruma",
          descriptionEn: "Blocks malware, trojans, and unknown scripts at execution time.",
          descriptionTr: "Zararlı yazılımları, truva atlarını ve şüpheli betikleri anında engeller.",
          status: "secure",
          detailEn: "Active and protecting",
          detailTr: "Aktif ve koruma sağlıyor",
          requiresAdmin: true,
          fixable: false,
        },
        {
          id: "firewall",
          titleEn: "Windows Defender Firewall",
          titleTr: "Windows Güvenlik Duvarı",
          descriptionEn: "Filters unauthorized inbound and outbound network connections across all profiles.",
          descriptionTr: "Tüm ağ profillerinde yetkisiz gelen ve giden bağlantıları filtreler.",
          status: "secure",
          detailEn: "All 3 firewall profiles enabled",
          detailTr: "3 güvenlik duvarı profili de aktif",
          requiresAdmin: true,
          fixable: false,
        },
        {
          id: "wsh_block",
          titleEn: "Block Windows Script Host (.vbs / .js)",
          titleTr: "Windows Script Host (.vbs / .js) Koruması",
          descriptionEn: "Stops accidental execution of malicious .vbs/.js dropper scripts.",
          descriptionTr: "Zararlı .vbs ve .js betik dosyalarının doğrudan çalıştırılmasını engeller.",
          status: "warning",
          detailEn: "WSH enabled by default (recommended to disable for safety)",
          detailTr: "WSH açık (zararlı .vbs/.js betiklerine karşı kapatılması önerilir)",
          requiresAdmin: false,
          fixable: true,
        },
        {
          id: "rdp_closed",
          titleEn: "Remote Desktop (RDP) Hardening",
          titleTr: "Uzak Masaüstü (RDP) Kapatma",
          descriptionEn: "Keeps port 3389 closed unless you actively need remote desktop access.",
          descriptionTr: "Uzak masaüstü kullanmıyorsanız 3389 portunu kapalı tutarak sızma riskini önler.",
          status: "secure",
          detailEn: "Remote Desktop connections disabled",
          detailTr: "Uzak Masaüstü bağlantıları kapalı",
          requiresAdmin: true,
          fixable: false,
        },
      ],
      blockedApps: [
        {
          exeName: "adware_notifier.exe",
          blockedAt: new Date(Date.now() - 3600_000).toISOString(),
          reason: "IFEO Permanent Block",
        },
      ],
      quarantinedItems: [],
    })),

  forceKillTree: (pid: number) =>
    call<SecurityActionResult>("force_kill_tree", { pid }, () => ({
      success: true,
      message: `Force-killed PID ${pid} and its process tree.`,
    })),

  deletePersistenceThreat: (sourceType: string, location: string) =>
    call<SecurityActionResult>("delete_persistence_threat", { sourceType, location }, () => ({
      success: true,
      message: "Persistence entry permanently deleted.",
    })),

  quarantineThreatFile: (filePath: string, reason: string) =>
    call<SecurityActionResult>("quarantine_threat_file", { filePath, reason }, () => ({
      success: true,
      message: "File stopped and isolated safely in Quarantine.",
    })),

  restoreQuarantineItem: (id: string) =>
    call<SecurityActionResult>("restore_quarantine_item", { id }, () => ({
      success: true,
      message: "Restored from Quarantine.",
    })),

  deleteQuarantineItem: (id: string) =>
    call<SecurityActionResult>("delete_quarantine_item", { id }, () => ({
      success: true,
      message: "Permanently deleted from Quarantine.",
    })),

  blockExecutable: (exeName: string, reason: string) =>
    call<SecurityActionResult>("block_executable", { exeName, reason }, () => ({
      success: true,
      message: `${exeName} permanently blocked via Windows IFEO.`,
    })),

  unblockExecutable: (exeName: string) =>
    call<SecurityActionResult>("unblock_executable", { exeName }, () => ({
      success: true,
      message: `Block removed for ${exeName}.`,
    })),

  fixSecurityIssue: (checkId: string) =>
    call<SecurityActionResult>("fix_security_issue", { checkId }, () => ({
      success: true,
      message: "Security hardening applied cleanly.",
    })),

  runDefenderQuickScan: () =>
    call<SecurityActionResult>("run_defender_quick_scan", undefined, () => ({
      success: true,
      message: "Windows Defender Quick Scan completed cleanly.",
    })),

  getSecurityAlerts: () =>
    call<SecurityAlertEvent[]>("get_security_alerts", undefined, () => []),

  clearSecurityAlerts: () => call<void>("clear_security_alerts", undefined, () => undefined),

  // --- Desktop Overlay, Bluetooth Battery & Now Playing ---
  getOverlaySnapshot: () =>
    call<OverlaySnapshot>("get_overlay_snapshot", undefined, () => ({
      cpuUsage: 22.4,
      ramUsagePercent: 43.1,
      netRxBytesSec: 540 * 1024,
      netTxBytesSec: 92 * 1024,
      mode: mockMode,
      shieldActive: mockSettings.activeShieldEnabled,
      recentAlertCount: 0,
      devices: [
        {
          id: "bt-1",
          name: "G Pro X Superlight",
          category: "mouse",
          batteryPercent: 78,
          isCharging: false,
        },
        {
          id: "bt-2",
          name: "Sony WH-1000XM5",
          category: "audio",
          batteryPercent: 64,
          isCharging: false,
        },
        {
          id: "bt-3",
          name: "Keychron K2 Pro",
          category: "keyboard",
          batteryPercent: 91,
          isCharging: false,
        },
      ],
      nowPlaying: {
        active: true,
        title: "Midnight City",
        artist: "M83",
        appName: "Spotify",
        isPlaying: true,
      },
    })),

  refreshBluetoothDevices: () =>
    call<BluetoothBatteryDevice[]>("refresh_bluetooth_devices", undefined, () => [
      {
        id: "bt-1",
        name: "G Pro X Superlight",
        category: "mouse",
        batteryPercent: 78,
        isCharging: false,
      },
      {
        id: "bt-2",
        name: "Sony WH-1000XM5",
        category: "audio",
        batteryPercent: 64,
        isCharging: false,
      },
    ]),

  getNowPlayingMedia: () =>
    call<NowPlayingInfo>("get_now_playing_media", undefined, () => ({
      active: true,
      title: "Midnight City",
      artist: "M83",
      appName: "Spotify",
      isPlaying: true,
    })),

  mediaControl: (action: "play_pause" | "next" | "prev") =>
    call<void>("media_control", { action }, () => undefined),

  updateOverlayConfig: (config: OverlayConfig) =>
    call<CoordinatorSettings>("update_overlay_config", { config }, () => {
      mockSettings.overlay = { ...config };
      return { ...mockSettings };
    }),

  setOverlayExpanded: (expanded: boolean) =>
    call<void>("set_overlay_expanded", { expanded }, () => undefined),

  hideOverlay: () =>
    call<CoordinatorSettings>("hide_overlay", undefined, () => {
      mockSettings.overlay.enabled = false;
      return { ...mockSettings };
    }),

  getSettings: () => call<CoordinatorSettings>("get_coordinator_settings", undefined, () => mockSettings),

  saveSettings: (settings: CoordinatorSettings) =>
    call<CoordinatorSettings>("save_coordinator_settings", { settings }, () => {
      Object.assign(mockSettings, settings);
      return { ...mockSettings };
    }),

  getCoordinatorStatus: () =>
    call<CoordinatorStatus>("get_coordinator_status", undefined, () => ({
      running: true,
      autoPilotEnabled: mockSettings.autoPilotEnabled,
      currentMode: mockMode,
      detectedHeavyApp: null,
      totalAutoOptimizations: 7,
      totalRamReclaimedBytes: 1.42 * 1024 ** 3,
      lastActionSummary: "EcoQoS Efficiency Mode applied to 3 background apps",
      lastTickAt: new Date().toISOString(),
    })),

  getAuditLogs: () =>
    call<AuditLogEntry[]>("get_audit_logs", undefined, () => [
      {
        id: "1",
        timestamp: new Date(Date.now() - 45_000).toISOString(),
        source: "autopilot",
        category: "process",
        title: "EcoQoS applied to 3 background apps",
        details: "OneDrive, Widgets, PhoneExperienceHost throttled cleanly",
        success: true,
      },
      {
        id: "2",
        timestamp: new Date(Date.now() - 240_000).toISOString(),
        source: "manual",
        category: "cleaner",
        title: "Cleaned 5 cache categories",
        details: "Reclaimed 2.8 GB (4,302 files removed)",
        success: true,
      },
      {
        id: "3",
        timestamp: new Date(Date.now() - 520_000).toISOString(),
        source: "autopilot",
        category: "performance",
        title: "RAM Working Set Optimization",
        details: "Trimmed 34 background processes, reclaimed 842.0 MB",
        success: true,
      },
      {
        id: "4",
        timestamp: new Date(Date.now() - 900_000).toISOString(),
        source: "manual",
        category: "maintenance",
        title: "Flushed DNS Resolver Cache",
        details: "Windows DNS cache cleared cleanly",
        success: true,
      },
    ]),

  clearAuditLogs: () => call<void>("clear_audit_logs", undefined, () => undefined),
};
