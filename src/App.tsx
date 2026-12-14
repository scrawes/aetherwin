import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { listen } from "@tauri-apps/api/event";
import { Titlebar } from "@/components/Titlebar";
import { Sidebar } from "@/components/Sidebar";
import { ToastBar, type ToastMessage } from "@/components/ToastBar";
import { CommandPalette, type PaletteCommand } from "@/components/CommandPalette";
import { OverviewView } from "@/views/OverviewView";
import { SecurityView } from "@/views/SecurityView";
import { PerformanceView } from "@/views/PerformanceView";
import { CleanerView } from "@/views/CleanerView";
import { ProcessesView } from "@/views/ProcessesView";
import { TweaksView } from "@/views/TweaksView";
import { MaintenanceView } from "@/views/MaintenanceView";
import { OverlayView } from "@/views/OverlayView";
import { StartupView } from "@/views/StartupView";
import { CoordinatorView } from "@/views/CoordinatorView";
import { api, isTauriRuntime } from "@/lib/tauri";
import { dict, type Lang } from "@/lib/i18n";
import type {
  AuditLogEntry,
  CleanResult,
  CleanerCategory,
  CoordinatorSettings,
  CoordinatorStatus,
  LatencyResult,
  NavSection,
  OverlayConfig,
  OverlaySnapshot,
  PerformanceMode,
  PerformanceState,
  ProcessEntry,
  SecurityAlertEvent,
  SecurityScanReport,
  SecurityThreatItem,
  StartupEntry,
  SystemTelemetry,
  TweakItem,
} from "@/types";

const DEFAULT_OVERLAY: OverlayConfig = {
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
};

const DEFAULT_SETTINGS: CoordinatorSettings = {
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
  overlay: DEFAULT_OVERLAY,
  minimizeToTrayOnClose: true,
  startWithWindows: false,
  pollIntervalSeconds: 5,
  watchedHeavyApps: [],
  userWhitelist: [],
};

export function App() {
  const [section, setSection] = useState<NavSection>("overview");
  const [settings, setSettings] = useState<CoordinatorSettings>(DEFAULT_SETTINGS);
  const [telemetry, setTelemetry] = useState<SystemTelemetry | null>(null);
  const [cpuHistory, setCpuHistory] = useState<number[]>(Array(24).fill(0));
  const [ramHistory, setRamHistory] = useState<number[]>(Array(24).fill(0));
  const [perfState, setPerfState] = useState<PerformanceState | null>(null);
  const [coordinatorStatus, setCoordinatorStatus] = useState<CoordinatorStatus | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [cleanerCats, setCleanerCats] = useState<CleanerCategory[]>([]);
  const [selectedCleanIds, setSelectedCleanIds] = useState<string[]>([]);
  const [scanningJunk, setScanningJunk] = useState(false);
  const [cleaningJunk, setCleaningJunk] = useState(false);
  const [lastCleanResult, setLastCleanResult] = useState<CleanResult | null>(null);

  const [processes, setProcesses] = useState<ProcessEntry[]>([]);
  const [tweaks, setTweaks] = useState<TweakItem[]>([]);
  const [startupApps, setStartupApps] = useState<StartupEntry[]>([]);
  const [latencies, setLatencies] = useState<LatencyResult[]>([]);
  const [probingLatency, setProbingLatency] = useState(false);

  // Security Shield state
  const [securityReport, setSecurityReport] = useState<SecurityScanReport | null>(null);
  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlertEvent[]>([]);
  const [scanningSecurity, setScanningSecurity] = useState(false);
  const [scanningDefender, setScanningDefender] = useState(false);

  // Desktop Overlay preview state
  const [overlaySnapshot, setOverlaySnapshot] = useState<OverlaySnapshot | null>(null);
  const [refreshingBt, setRefreshingBt] = useState(false);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [creatingRestore, setCreatingRestore] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const lang: Lang = settings.language;
  const theme = settings.theme ?? "light";

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const notify = useCallback((text: string, tone: ToastMessage["tone"] = "success") => {
    const id = Date.now();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4500);
  }, []);

  const refreshLogsAndStatus = useCallback(async () => {
    const [logs, st, perf, alerts] = await Promise.all([
      api.getAuditLogs(),
      api.getCoordinatorStatus(),
      api.getPerformanceState(),
      api.getSecurityAlerts(),
    ]);
    setAuditLogs(logs);
    setCoordinatorStatus(st);
    setPerfState(perf);
    setSecurityAlerts(alerts);
  }, []);

  // Subscribe to real-time Rust Coordinator & Active Security Shield events
  useEffect(() => {
    if (!isTauriRuntime()) return;
    const unlisteners: (() => void)[] = [];

    listen<CoordinatorStatus>("coordinator-update", (event) => {
      setCoordinatorStatus(event.payload);
      refreshLogsAndStatus();
    }).then((fn) => unlisteners.push(fn));

    listen<SecurityAlertEvent>("security-alert", (event) => {
      setSecurityAlerts((prev) => [event.payload, ...prev].slice(0, 40));
      notify(event.payload.title, "warning");
      refreshLogsAndStatus();
    }).then((fn) => unlisteners.push(fn));

    listen<OverlayConfig>("overlay-config-changed", (event) => {
      setSettings((prev) => ({
        ...prev,
        overlay: { ...DEFAULT_OVERLAY, ...event.payload },
      }));
    }).then((fn) => unlisteners.push(fn));

    return () => {
      unlisteners.forEach((fn) => fn());
    };
  }, [notify, refreshLogsAndStatus]);

  // Initial hydration
  useEffect(() => {
    (async () => {
      try {
        const [s, tel] = await Promise.all([api.getSettings(), api.getTelemetry()]);
        setSettings({
          ...DEFAULT_SETTINGS,
          ...s,
          overlay: { ...DEFAULT_OVERLAY, ...(s.overlay ?? {}) },
        });
        setTelemetry(tel);
        setCpuHistory(
          Array.from({ length: 24 }, (_, i) =>
            Math.max(
              4,
              Math.min(98, tel.cpuUsage + Math.sin(i * 0.6) * 4.0 + Math.cos(i * 0.3) * 2.0)
            )
          )
        );
        setRamHistory(
          Array.from({ length: 24 }, (_, i) =>
            Math.max(10, Math.min(98, tel.ramUsagePercent + Math.sin(i * 0.35) * 1.4))
          )
        );
        await refreshLogsAndStatus();
      } catch (err) {
        console.error("Init error:", err);
      }
    })();
  }, [refreshLogsAndStatus]);

  // Live telemetry polling (2s)
  useEffect(() => {
    const timer = window.setInterval(async () => {
      try {
        const tel = await api.getTelemetry();
        setTelemetry(tel);
        setCpuHistory((prev) => [...prev.slice(1), tel.cpuUsage]);
        setRamHistory((prev) => [...prev.slice(1), tel.ramUsagePercent]);
        if (section === "overlay") {
          setOverlaySnapshot(await api.getOverlaySnapshot());
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [section]);

  const handleMeasureLatency = useCallback(async () => {
    setProbingLatency(true);
    try {
      setLatencies(await api.measureDnsLatency());
    } finally {
      setProbingLatency(false);
    }
  }, []);

  const handleRunSecurityScan = useCallback(async () => {
    setScanningSecurity(true);
    try {
      const rep = await api.runSecurityScan();
      setSecurityReport(rep);
      await refreshLogsAndStatus();
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setScanningSecurity(false);
    }
  }, [notify, refreshLogsAndStatus]);

  const handleRefreshOverlaySnapshot = useCallback(async () => {
    try {
      setOverlaySnapshot(await api.getOverlaySnapshot());
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    if (section === "cleaner" && cleanerCats.length === 0) {
      handleScanJunk();
    } else if (section === "security" && !securityReport) {
      handleRunSecurityScan();
    } else if (section === "overlay") {
      handleRefreshOverlaySnapshot();
    } else if (section === "processes") {
      handleRefreshProcesses();
    } else if (section === "tweaks") {
      handleRefreshTweaks();
    } else if (section === "maintenance" && latencies.length === 0) {
      handleMeasureLatency();
    } else if (section === "startup") {
      handleRefreshStartup();
    } else if (section === "coordinator" || section === "overview") {
      refreshLogsAndStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  const handleUpdateSettings = async (next: CoordinatorSettings) => {
    setSettings(next);
    try {
      const saved = await api.saveSettings(next);
      setSettings({
        ...DEFAULT_SETTINGS,
        ...saved,
        overlay: { ...DEFAULT_OVERLAY, ...(saved.overlay ?? {}) },
      });
      const st = await api.getCoordinatorStatus();
      setCoordinatorStatus(st);
    } catch (e) {
      notify(String(e), "error");
    }
  };

  const handleUpdateOverlayConfig = async (nextCfg: OverlayConfig) => {
    setSettings((prev) => ({ ...prev, overlay: nextCfg }));
    try {
      const saved = await api.updateOverlayConfig(nextCfg);
      setSettings({
        ...DEFAULT_SETTINGS,
        ...saved,
        overlay: { ...DEFAULT_OVERLAY, ...(saved.overlay ?? {}) },
      });
    } catch (e) {
      notify(String(e), "error");
    }
  };

  const handleToggleLang = () => {
    handleUpdateSettings({
      ...settings,
      language: settings.language === "tr" ? "en" : "tr",
    });
  };

  const handleToggleTheme = () => {
    handleUpdateSettings({
      ...settings,
      theme: theme === "light" ? "dark" : "light",
    });
  };

  const handleElevate = async () => {
    try {
      await api.relaunchAsAdmin();
    } catch (e) {
      notify(String(e), "error");
    }
  };

  const handleSetPerformanceMode = async (mode: PerformanceMode) => {
    setBusyAction("boost");
    try {
      const next = await api.setPerformanceMode(mode);
      setPerfState(next);
      await refreshLogsAndStatus();
      notify(
        mode === "performance"
          ? lang === "tr"
            ? "Performans Modu etkinleştirildi."
            : "Performance Mode activated."
          : mode === "eco"
            ? lang === "tr"
              ? "Eco Verimlilik Modu etkinleştirildi."
              : "Eco Efficiency Mode activated."
            : lang === "tr"
              ? "Dengeli Mod geri yüklendi."
              : "Balanced Mode restored."
      );
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTrimRam = async () => {
    setBusyAction("ram");
    try {
      const res = await api.trimRam();
      await refreshLogsAndStatus();
      notify(res.message, res.success ? "success" : "warning");
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSweepBloat = async () => {
    setBusyAction("sweep");
    try {
      const res = await api.sweepBackgroundBloat();
      if (section === "processes") setProcesses(await api.listProcesses());
      await refreshLogsAndStatus();
      notify(res.message, "success");
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleFlushDns = async () => {
    setBusyAction("dns");
    try {
      const res = await api.flushDnsCache();
      await refreshLogsAndStatus();
      notify(res.message, res.success ? "success" : "warning");
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestartExplorer = async () => {
    setBusyAction("explorer");
    try {
      const res = await api.restartWindowsExplorer();
      await refreshLogsAndStatus();
      notify(res.message, res.success ? "success" : "warning");
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleApplyDns = async (preset: string) => {
    setBusyAction("dns");
    try {
      const res = await api.applyDnsPreset(preset);
      await refreshLogsAndStatus();
      notify(res.message, res.success ? "success" : "warning");
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckHealth = async () => {
    setBusyAction("dism");
    try {
      const res = await api.checkWindowsHealth();
      await refreshLogsAndStatus();
      notify(res.message, res.success ? "success" : "warning");
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleScanJunk = async () => {
    setScanningJunk(true);
    try {
      const cats = await api.scanJunkFiles();
      setCleanerCats(cats);
      setSelectedCleanIds(cats.filter((c) => c.recommended).map((c) => c.id));
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setScanningJunk(false);
    }
  };

  const handleCleanJunk = async () => {
    if (selectedCleanIds.length === 0) return;
    setCleaningJunk(true);
    try {
      const res = await api.cleanJunkFiles(selectedCleanIds);
      setLastCleanResult(res);
      await handleScanJunk();
      await refreshLogsAndStatus();
      notify(
        lang === "tr"
          ? `${res.deletedFiles} dosya temizlendi.`
          : `Cleaned ${res.deletedFiles} files.`,
        "success"
      );
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setCleaningJunk(false);
    }
  };

  const handleRefreshProcesses = async () => {
    setBusyAction("proc");
    try {
      setProcesses(await api.listProcesses());
    } finally {
      setBusyAction(null);
    }
  };

  const handleTerminateProcess = async (pid: number) => {
    const res = await api.terminateProcess(pid);
    notify(res.message, res.success ? "success" : "warning");
    setProcesses(await api.listProcesses());
    await refreshLogsAndStatus();
  };

  const handleForceKillTree = async (pid: number) => {
    setBusyAction("sec");
    try {
      const res = await api.forceKillTree(pid);
      notify(res.message, res.success ? "success" : "warning");
      if (section === "processes") setProcesses(await api.listProcesses());
      if (section === "security") await handleRunSecurityScan();
      await refreshLogsAndStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const handleBlockExe = async (exeName: string, reason: string) => {
    setBusyAction("sec");
    try {
      const res = await api.blockExecutable(exeName, reason);
      notify(res.message, res.success ? "success" : "warning");
      if (section === "processes") setProcesses(await api.listProcesses());
      if (section === "security") await handleRunSecurityScan();
      await refreshLogsAndStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleEco = async (pid: number, enable: boolean) => {
    const res = await api.toggleProcessEcoMode(pid, enable);
    notify(res.message, res.success ? "success" : "warning");
    setProcesses(await api.listProcesses());
  };

  const handleToggleWhitelist = async (name: string) => {
    const lower = name.toLowerCase();
    const exists = settings.userWhitelist.some((w) => w.toLowerCase() === lower);
    const nextList = exists
      ? settings.userWhitelist.filter((w) => w.toLowerCase() !== lower)
      : [...settings.userWhitelist, lower];
    await handleUpdateSettings({ ...settings, userWhitelist: nextList });
    setProcesses(await api.listProcesses());
  };

  const handleRefreshTweaks = async () => {
    setTweaks(await api.listTweaks());
  };

  const handleApplyTweak = async (id: string) => {
    setBusyAction("tweak");
    try {
      const res = await api.applyTweak(id);
      notify(res.message, res.success ? "success" : "warning");
      await handleRefreshTweaks();
      await refreshLogsAndStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevertTweak = async (id: string) => {
    setBusyAction("tweak");
    try {
      const res = await api.revertTweak(id);
      notify(res.message, res.success ? "success" : "warning");
      await handleRefreshTweaks();
      await refreshLogsAndStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const handleApplySafeTweaks = async () => {
    setBusyAction("tweak");
    try {
      const results = await api.applyRecommendedTweaks();
      const okCount = results.filter((r) => r.success).length;
      notify(
        lang === "tr"
          ? `${okCount} güvenli Windows 11 ayarı yedeklenerek uygulandı.`
          : `Applied ${okCount} safe Windows 11 tweaks with backups.`,
        "success"
      );
      await handleRefreshTweaks();
      await refreshLogsAndStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevertAllTweaks = async () => {
    setBusyAction("tweak");
    try {
      const results = await api.revertAllTweaks();
      const okCount = results.filter((r) => r.success).length;
      notify(
        lang === "tr"
          ? `${okCount} ayar orijinal Windows değerine geri alındı.`
          : `Reverted ${okCount} tweaks back to original values.`,
        "success"
      );
      await handleRefreshTweaks();
      await refreshLogsAndStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateRestorePoint = async () => {
    setCreatingRestore(true);
    try {
      const res = await api.createRestorePoint();
      notify(res.message, res.success ? "success" : "warning");
      await refreshLogsAndStatus();
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setCreatingRestore(false);
    }
  };

  const handleRefreshStartup = async () => {
    setBusyAction("startup");
    try {
      setStartupApps(await api.listStartupApps());
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleStartup = async (entry: StartupEntry, enabled: boolean) => {
    setBusyAction("startup");
    try {
      await api.toggleStartupApp(entry.scope, entry.name, enabled);
      setStartupApps(await api.listStartupApps());
      await refreshLogsAndStatus();
      notify(
        `${entry.name} ${
          enabled
            ? lang === "tr"
              ? "etkinleştirildi"
              : "enabled"
            : lang === "tr"
              ? "devre dışı bırakıldı"
              : "disabled"
        }`
      );
    } catch (e) {
      notify(String(e), "warning");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteStartup = async (entry: StartupEntry) => {
    setBusyAction("startup");
    try {
      await api.deleteStartupApp(entry.scope, entry.name);
      setStartupApps(await api.listStartupApps());
      await refreshLogsAndStatus();
      notify(
        lang === "tr"
          ? `${entry.name} başlangıç kaydı kalıcı olarak silindi.`
          : `Permanently deleted startup entry ${entry.name}.`
      );
    } catch (e) {
      notify(String(e), "warning");
    } finally {
      setBusyAction(null);
    }
  };

  const paletteCommands: PaletteCommand[] = useMemo(() => {
    const t = dict[lang];
    return [
      {
        id: "act-sec-scan",
        group: lang === "tr" ? "Güvenlik" : "Security",
        label: t.security.scanNow,
        run: () => {
          setSection("security");
          handleRunSecurityScan();
        },
      },
      {
        id: "act-overlay",
        group: "Overlay",
        label: t.overlay.enableOverlay,
        run: () =>
          handleUpdateOverlayConfig({
            ...settings.overlay,
            enabled: !settings.overlay.enabled,
          }),
      },
      {
        id: "act-boost",
        group: lang === "tr" ? "Aksiyon" : "Action",
        label: t.overview.quickBoost,
        run: () => handleSetPerformanceMode("performance"),
      },
      {
        id: "act-ram",
        group: lang === "tr" ? "Aksiyon" : "Action",
        label: t.overview.trimRam,
        run: handleTrimRam,
      },
      {
        id: "act-dns",
        group: lang === "tr" ? "Bakım" : "Care",
        label: t.maintenance.flushDnsTitle,
        run: handleFlushDns,
      },
      {
        id: "act-explorer",
        group: lang === "tr" ? "Bakım" : "Care",
        label: t.maintenance.explorerTitle,
        run: handleRestartExplorer,
      },
      {
        id: "act-theme",
        group: lang === "tr" ? "Görünüm" : "Appearance",
        label: theme === "light" ? t.topbar.themeDark : t.topbar.themeLight,
        run: handleToggleTheme,
      },
      {
        id: "act-lang",
        group: lang === "tr" ? "Görünüm" : "Appearance",
        label: lang === "tr" ? "Switch UI to English (EN)" : "Arayüzü Türkçe Yap (TR)",
        run: handleToggleLang,
      },
      ...(
        [
          "overview",
          "security",
          "performance",
          "cleaner",
          "processes",
          "overlay",
          "tweaks",
          "maintenance",
          "startup",
          "coordinator",
        ] as NavSection[]
      ).map((sec) => ({
        id: `nav-${sec}`,
        group: lang === "tr" ? "Gezin" : "Go to",
        label: t.nav[sec],
        run: () => setSection(sec),
      })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, theme, settings]);

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)", color: "var(--text-primary)" }}
    >
      <Titlebar
        lang={lang}
        theme={theme}
        onToggleLang={handleToggleLang}
        onToggleTheme={handleToggleTheme}
        onOpenPalette={() => setPaletteOpen(true)}
        isAdmin={telemetry?.isAdmin ?? false}
        onElevate={handleElevate}
        autoPilotEnabled={settings.autoPilotEnabled}
        minimizeToTray={settings.minimizeToTrayOnClose}
      />

      <div className="flex-1 flex min-h-0">
        <Sidebar
          active={section}
          onSelect={setSection}
          lang={lang}
          mode={perfState?.mode ?? "balanced"}
          osVersion={telemetry?.osVersion ?? "Windows 11"}
          securityAlertCount={securityAlerts.length}
        />

        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-5xl mx-auto pb-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={section}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14, ease: "easeOut" }}
              >
                {section === "overview" && (
                  <OverviewView
                    lang={lang}
                    telemetry={telemetry}
                    cpuHistory={cpuHistory}
                    ramHistory={ramHistory}
                    coordinatorStatus={coordinatorStatus}
                    mode={perfState?.mode ?? "balanced"}
                    auditLogs={auditLogs}
                    busyAction={busyAction}
                    onSmartBoost={() => handleSetPerformanceMode("performance")}
                    onTrimRam={handleTrimRam}
                    onSweepBloat={handleSweepBloat}
                    onFlushDns={handleFlushDns}
                    onNavigate={setSection}
                  />
                )}

                {section === "security" && (
                  <SecurityView
                    lang={lang}
                    report={securityReport}
                    alerts={securityAlerts}
                    settings={settings}
                    isAdmin={telemetry?.isAdmin ?? false}
                    scanning={scanningSecurity}
                    scanningDefender={scanningDefender}
                    busy={busyAction !== null}
                    onRunScan={handleRunSecurityScan}
                    onRunDefenderScan={async () => {
                      setScanningDefender(true);
                      try {
                        const res = await api.runDefenderQuickScan();
                        notify(res.message, res.success ? "success" : "warning");
                        await refreshLogsAndStatus();
                      } finally {
                        setScanningDefender(false);
                      }
                    }}
                    onUpdateSettings={handleUpdateSettings}
                    onForceKill={handleForceKillTree}
                    onDeletePersistence={async (item: SecurityThreatItem) => {
                      setBusyAction("sec");
                      try {
                        const res = await api.deletePersistenceThreat(
                          item.sourceType,
                          item.location
                        );
                        notify(res.message, res.success ? "success" : "warning");
                        await handleRunSecurityScan();
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    onQuarantine={async (item: SecurityThreatItem) => {
                      setBusyAction("sec");
                      try {
                        const res = await api.quarantineThreatFile(
                          item.targetPath,
                          item.reasonEn
                        );
                        notify(res.message, res.success ? "success" : "warning");
                        await handleRunSecurityScan();
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    onBlockExe={handleBlockExe}
                    onUnblockExe={async (exeName: string) => {
                      setBusyAction("sec");
                      try {
                        const res = await api.unblockExecutable(exeName);
                        notify(res.message, res.success ? "success" : "warning");
                        await handleRunSecurityScan();
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    onRestoreQuarantine={async (id: string) => {
                      setBusyAction("sec");
                      try {
                        const res = await api.restoreQuarantineItem(id);
                        notify(res.message, res.success ? "success" : "warning");
                        await handleRunSecurityScan();
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    onShredQuarantine={async (id: string) => {
                      setBusyAction("sec");
                      try {
                        const res = await api.deleteQuarantineItem(id);
                        notify(res.message, res.success ? "success" : "warning");
                        await handleRunSecurityScan();
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    onFixPosture={async (checkId: string) => {
                      setBusyAction("sec");
                      try {
                        const res = await api.fixSecurityIssue(checkId);
                        notify(res.message, res.success ? "success" : "warning");
                        await handleRunSecurityScan();
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    onClearAlerts={async () => {
                      await api.clearSecurityAlerts();
                      setSecurityAlerts([]);
                    }}
                  />
                )}

                {section === "overlay" && (
                  <OverlayView
                    lang={lang}
                    config={settings.overlay}
                    snapshot={overlaySnapshot}
                    refreshingBt={refreshingBt}
                    onUpdateConfig={handleUpdateOverlayConfig}
                    onRefreshBluetooth={async () => {
                      setRefreshingBt(true);
                      try {
                        await api.refreshBluetoothDevices();
                        setOverlaySnapshot(await api.getOverlaySnapshot());
                      } finally {
                        setRefreshingBt(false);
                      }
                    }}
                  />
                )}

                {section === "performance" && (
                  <PerformanceView
                    lang={lang}
                    perfState={perfState}
                    busy={busyAction !== null}
                    onSelectMode={handleSetPerformanceMode}
                    onSelectPlan={async (guid) => {
                      setBusyAction("plan");
                      try {
                        setPerfState(await api.setActivePowerPlan(guid));
                        notify(lang === "tr" ? "Güç planı değiştirildi." : "Power plan switched.");
                      } catch (e) {
                        notify(String(e), "error");
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    onUnlockUltimate={async () => {
                      setBusyAction("plan");
                      try {
                        await api.unlockUltimatePlan();
                        setPerfState(await api.getPerformanceState());
                        notify(
                          lang === "tr"
                            ? "Nihai Performans güç planı açıldı."
                            : "Ultimate Performance power plan unlocked."
                        );
                      } catch (e) {
                        notify(String(e), "warning");
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                  />
                )}

                {section === "cleaner" && (
                  <CleanerView
                    lang={lang}
                    categories={cleanerCats}
                    selectedIds={selectedCleanIds}
                    scanning={scanningJunk}
                    cleaning={cleaningJunk}
                    lastResult={lastCleanResult}
                    onToggleId={(id) =>
                      setSelectedCleanIds((prev) =>
                        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                      )
                    }
                    onSelectRecommended={() =>
                      setSelectedCleanIds(cleanerCats.filter((c) => c.recommended).map((c) => c.id))
                    }
                    onRescan={handleScanJunk}
                    onClean={handleCleanJunk}
                  />
                )}

                {section === "processes" && (
                  <ProcessesView
                    lang={lang}
                    processes={processes}
                    busy={busyAction !== null}
                    onRefresh={handleRefreshProcesses}
                    onSweepBloat={handleSweepBloat}
                    onTrimRam={handleTrimRam}
                    onTerminate={handleTerminateProcess}
                    onForceKillTree={handleForceKillTree}
                    onBlockExe={(exeName) =>
                      handleBlockExe(exeName, "Blocked from Background App Guardian")
                    }
                    onToggleEco={handleToggleEco}
                    onToggleWhitelist={handleToggleWhitelist}
                  />
                )}

                {section === "tweaks" && (
                  <TweaksView
                    lang={lang}
                    tweaks={tweaks}
                    isAdmin={telemetry?.isAdmin ?? false}
                    busy={busyAction !== null}
                    creatingRestore={creatingRestore}
                    onApply={handleApplyTweak}
                    onRevert={handleRevertTweak}
                    onApplySafeAll={handleApplySafeTweaks}
                    onRevertAll={handleRevertAllTweaks}
                    onCreateRestorePoint={handleCreateRestorePoint}
                  />
                )}

                {section === "maintenance" && (
                  <MaintenanceView
                    lang={lang}
                    telemetry={telemetry}
                    latencies={latencies}
                    probing={probingLatency}
                    busy={busyAction !== null}
                    onMeasureLatency={handleMeasureLatency}
                    onApplyDns={handleApplyDns}
                    onFlushDns={handleFlushDns}
                    onRestartExplorer={handleRestartExplorer}
                    onCheckHealth={handleCheckHealth}
                  />
                )}

                {section === "startup" && (
                  <StartupView
                    lang={lang}
                    entries={startupApps}
                    isAdmin={telemetry?.isAdmin ?? false}
                    busy={busyAction !== null}
                    onRefresh={handleRefreshStartup}
                    onToggle={handleToggleStartup}
                    onDelete={handleDeleteStartup}
                  />
                )}

                {section === "coordinator" && (
                  <CoordinatorView
                    lang={lang}
                    settings={settings}
                    auditLogs={auditLogs}
                    onUpdateSettings={handleUpdateSettings}
                    onClearLogs={async () => {
                      await api.clearAuditLogs();
                      setAuditLogs([]);
                    }}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        placeholder={dict[lang].topbar.cmdPlaceholder}
        commands={paletteCommands}
      />

      <ToastBar toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default App;
