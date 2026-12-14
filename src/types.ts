export interface DiskInfo {
  name: string;
  mountPoint: string;
  fileSystem: string;
  totalBytes: number;
  availableBytes: number;
  usedBytes: number;
  usagePercent: number;
}

export interface SystemTelemetry {
  cpuUsage: number;
  cpuBrand: string;
  cpuCores: number;
  cpuFrequencyMhz: number;
  gpuName: string;
  ramTotalBytes: number;
  ramUsedBytes: number;
  ramAvailableBytes: number;
  ramUsagePercent: number;
  swapTotalBytes: number;
  swapUsedBytes: number;
  netRxBytesSec: number;
  netTxBytesSec: number;
  uptimeSeconds: number;
  osName: string;
  osVersion: string;
  hostName: string;
  processCount: number;
  disks: DiskInfo[];
  healthScore: number;
  isAdmin: boolean;
  timestamp: number;
}

export interface ProcessEntry {
  pid: number;
  name: string;
  memoryBytes: number;
  cpuUsage: number;
  category: "protected" | "background_bloat" | "heavy_app" | "user_app";
  isProtected: boolean;
  isWhitelisted: boolean;
  ecoModeApplied: boolean;
  exePath: string;
}

export interface ProcessActionResult {
  success: boolean;
  affectedCount: number;
  reclaimedBytes: number;
  message: string;
}

export interface CleanerCategory {
  id: string;
  nameEn: string;
  nameTr: string;
  descriptionEn: string;
  descriptionTr: string;
  risk: "safe" | "moderate";
  requiresAdmin: boolean;
  paths: string[];
  sizeBytes: number;
  fileCount: number;
  recommended: boolean;
}

export interface CleanResult {
  freedBytes: number;
  deletedFiles: number;
  skippedFiles: number;
  categoriesCleaned: string[];
  errors: string[];
}

export interface PowerPlanInfo {
  guid: string;
  name: string;
  isActive: boolean;
}

export type PerformanceMode = "balanced" | "performance" | "eco";

export interface PerformanceState {
  mode: PerformanceMode;
  activePowerPlan: PowerPlanInfo | null;
  availablePlans: PowerPlanInfo[];
  previousPlanGuid: string | null;
  autoActivatedBy: string | null;
  lastRamReclaimedBytes: number;
}

export interface TweakItem {
  id: string;
  category: "performance" | "gaming" | "privacy" | "ui" | "network";
  titleEn: string;
  titleTr: string;
  descriptionEn: string;
  descriptionTr: string;
  impactEn: string;
  impactTr: string;
  risk: "safe" | "moderate" | "advanced";
  requiresAdmin: boolean;
  registryPath: string;
  isApplied: boolean;
  hasBackup: boolean;
}

export interface TweakActionResult {
  tweakId: string;
  applied: boolean;
  success: boolean;
  message: string;
}

export interface RestorePointResult {
  success: boolean;
  message: string;
  createdAt: string;
}

export interface MaintenanceResult {
  success: boolean;
  action: string;
  message: string;
  detail: string | null;
}

export interface LatencyResult {
  target: string;
  avgMs: number | null;
  reachable: boolean;
}

export interface SecurityThreatItem {
  id: string;
  name: string;
  sourceType: "registry_run" | "startup_folder" | "scheduled_task" | "running_process";
  location: string;
  targetPath: string;
  commandLine: string;
  pid: number | null;
  signatureStatus: "valid" | "unsigned" | "invalid" | "unknown";
  publisher: string;
  riskLevel: "critical" | "high" | "medium" | "low";
  reasonEn: string;
  reasonTr: string;
  canDeleteEntry: boolean;
  canQuarantineFile: boolean;
  canBlockExe: boolean;
}

export interface SecurityPostureCheck {
  id: string;
  titleEn: string;
  titleTr: string;
  descriptionEn: string;
  descriptionTr: string;
  status: "secure" | "warning" | "vulnerable";
  detailEn: string;
  detailTr: string;
  requiresAdmin: boolean;
  fixable: boolean;
}

export interface BlockedAppEntry {
  exeName: string;
  blockedAt: string;
  reason: string;
}

export interface QuarantineEntry {
  id: string;
  fileName: string;
  originalPath: string;
  quarantinedPath: string;
  quarantinedAt: string;
  reason: string;
}

export interface SecurityScanReport {
  scannedAt: string;
  securityScore: number;
  threats: SecurityThreatItem[];
  posture: SecurityPostureCheck[];
  blockedApps: BlockedAppEntry[];
  quarantinedItems: QuarantineEntry[];
}

export interface SecurityActionResult {
  success: boolean;
  message: string;
}

export interface SecurityAlertEvent {
  id: string;
  timestamp: string;
  title: string;
  details: string;
  riskLevel: string;
  exeName: string;
  autoBlocked: boolean;
}

export interface BluetoothBatteryDevice {
  id: string;
  name: string;
  category: "mouse" | "audio" | "keyboard" | "gamepad" | "system" | "other";
  batteryPercent: number;
  isCharging: boolean;
}

export interface NowPlayingInfo {
  active: boolean;
  title: string;
  artist: string;
  appName: string;
  isPlaying: boolean;
}

export type OverlayStyle = "dynamic_island" | "edge_dock" | "mini_pill";

export interface OverlayConfig {
  enabled: boolean;
  style: OverlayStyle;
  position: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  edgeSide: "left" | "right";
  hoverExpand: boolean;
  layout: "compact" | "expanded";
  clickThrough: boolean;
  opacity: number;
  showSystem: boolean;
  showNetwork: boolean;
  showBluetooth: boolean;
  showMedia: boolean;
  showShield: boolean;
}

export interface OverlaySnapshot {
  cpuUsage: number;
  ramUsagePercent: number;
  netRxBytesSec: number;
  netTxBytesSec: number;
  mode: PerformanceMode;
  shieldActive: boolean;
  recentAlertCount: number;
  devices: BluetoothBatteryDevice[];
  nowPlaying: NowPlayingInfo;
}

export interface StartupEntry {
  id: string;
  name: string;
  command: string;
  scope: "HKCU" | "HKLM";
  enabled: boolean;
  impact: "high" | "medium" | "low";
}

export type ThemeMode = "light" | "dark";

export interface CoordinatorSettings {
  language: "en" | "tr";
  theme: ThemeMode;
  autoPilotEnabled: boolean;
  autoGameBoost: boolean;
  autoRamTrimEnabled: boolean;
  ramTrimThresholdPercent: number;
  autoEcoQosBloat: boolean;
  closeBloatOnPerformanceMode: boolean;
  activeShieldEnabled: boolean;
  autoTerminateCriticalThreats: boolean;
  overlay: OverlayConfig;
  minimizeToTrayOnClose: boolean;
  startWithWindows: boolean;
  pollIntervalSeconds: number;
  watchedHeavyApps: string[];
  userWhitelist: string[];
}

export interface CoordinatorStatus {
  running: boolean;
  autoPilotEnabled: boolean;
  currentMode: PerformanceMode;
  detectedHeavyApp: string | null;
  totalAutoOptimizations: number;
  totalRamReclaimedBytes: number;
  lastActionSummary: string | null;
  lastTickAt: string | null;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  source: "manual" | "autopilot" | "system";
  category:
    | "cleaner"
    | "performance"
    | "process"
    | "tweak"
    | "startup"
    | "restore"
    | "maintenance"
    | "security";
  title: string;
  details: string;
  success: boolean;
}

export type NavSection =
  | "overview"
  | "security"
  | "performance"
  | "cleaner"
  | "processes"
  | "tweaks"
  | "maintenance"
  | "overlay"
  | "startup"
  | "coordinator";
