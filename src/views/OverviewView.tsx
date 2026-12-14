import {
  Zap,
  Sparkles,
  MemoryStick,
  Cpu,
  HardDrive,
  Bot,
  Clock,
  Layers,
  Trash2,
  CheckCircle2,
  XCircle,
  Wifi,
  ArrowDown,
  ArrowUp,
  Monitor,
} from "lucide-react";
import { HealthGauge, Sparkline } from "@/components/Sparkline";
import { formatBytes, formatTimeShort, formatUptime } from "@/lib/format";
import { dict, type Lang } from "@/lib/i18n";
import type {
  AuditLogEntry,
  CoordinatorStatus,
  NavSection,
  PerformanceMode,
  SystemTelemetry,
} from "@/types";

interface OverviewViewProps {
  lang: Lang;
  telemetry: SystemTelemetry | null;
  cpuHistory: number[];
  ramHistory: number[];
  coordinatorStatus: CoordinatorStatus | null;
  mode: PerformanceMode;
  auditLogs: AuditLogEntry[];
  busyAction: string | null;
  onSmartBoost: () => void;
  onTrimRam: () => void;
  onSweepBloat: () => void;
  onFlushDns: () => void;
  onNavigate: (sec: NavSection) => void;
}

export function OverviewView({
  lang,
  telemetry,
  cpuHistory,
  ramHistory,
  coordinatorStatus,
  mode,
  auditLogs,
  busyAction,
  onSmartBoost,
  onTrimRam,
  onSweepBloat,
  onFlushDns,
  onNavigate,
}: OverviewViewProps) {
  const t = dict[lang].overview;
  const score = telemetry?.healthScore ?? 96;
  const healthStatus = score >= 85 ? t.optimal : score >= 65 ? t.good : t.attention;

  return (
    <div className="space-y-5">
      {/* Hero Summary Card — Calm Architectural Design */}
      <div className="surface-card rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-6">
            <HealthGauge score={score} label="SCORE" />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1
                  className="text-xl font-semibold tracking-tight"
                  style={{ color: "var(--text-primary)" }}
                >
                  {telemetry?.hostName || "Windows 11"}
                </h1>
                <span
                  className="text-[11px] font-medium px-2.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: "var(--ok-soft)",
                    color: "var(--ok)",
                  }}
                >
                  {healthStatus}
                </span>
              </div>

              <div
                className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mt-1.5"
                style={{ color: "var(--text-secondary)" }}
              >
                <span>
                  {telemetry?.cpuBrand || "Detecting CPU..."} · {telemetry?.cpuCores ?? 0}{" "}
                  {t.cores}
                </span>
                {telemetry?.gpuName && (
                  <>
                    <span style={{ color: "var(--border-strong)" }}>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Monitor className="w-3 h-3" style={{ color: "var(--text-muted)" }} />
                      {telemetry.gpuName}
                    </span>
                  </>
                )}
              </div>

              <div
                className="flex flex-wrap items-center gap-5 mt-3.5 text-xs tabular-nums"
                style={{ color: "var(--text-secondary)" }}
              >
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" style={{ color: "var(--text-muted)" }} />
                  <span>{t.uptime}:</span>
                  <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                    {formatUptime(telemetry?.uptimeSeconds ?? 0)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" style={{ color: "var(--text-muted)" }} />
                  <span>{t.processes}:</span>
                  <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                    {telemetry?.processCount ?? 0}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Wifi className="w-3.5 h-3.5" style={{ color: "var(--text-muted)" }} />
                  <span className="inline-flex items-center gap-0.5 font-mono text-[11px]">
                    <ArrowDown className="w-3 h-3" style={{ color: "var(--accent)" }} />
                    {formatBytes(telemetry?.netRxBytesSec ?? 0)}/s
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-mono text-[11px]">
                    <ArrowUp className="w-3 h-3" style={{ color: "var(--text-muted)" }} />
                    {formatBytes(telemetry?.netTxBytesSec ?? 0)}/s
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* High-Contrast Monochrome Primary CTA */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0">
            <button
              disabled={busyAction !== null}
              onClick={onSmartBoost}
              className="btn-primary flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-medium text-xs disabled:opacity-50 cursor-pointer"
            >
              <Zap className={`w-3.5 h-3.5 ${busyAction === "boost" ? "animate-spin" : ""}`} />
              <span>
                {mode === "performance"
                  ? lang === "tr"
                    ? "Performans Modu Aktif"
                    : "Performance Mode Active"
                  : t.quickBoost}
              </span>
            </button>
            <p
              className="text-[11px] max-w-[240px] lg:text-right leading-relaxed"
              style={{ color: "var(--text-muted)" }}
            >
              {t.quickBoostDesc}
            </p>
          </div>
        </div>

        {/* Clean 4-Column Quick Action Bar */}
        <div
          className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-5 pt-5 border-t"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          {[
            {
              icon: MemoryStick,
              title: t.trimRam,
              sub: "EmptyWorkingSet",
              onClick: onTrimRam,
            },
            {
              icon: Trash2,
              title: t.sweepBloat,
              sub: "EcoQoS · Bloat",
              onClick: onSweepBloat,
            },
            {
              icon: Sparkles,
              title: t.scanJunk,
              sub: "Temp · Shader",
              onClick: () => onNavigate("cleaner"),
            },
            {
              icon: Wifi,
              title: t.flushDns,
              sub: "ipconfig /flushdns",
              onClick: onFlushDns,
            },
          ].map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.title}
                disabled={busyAction !== null}
                onClick={act.onClick}
                className="btn-secondary flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left cursor-pointer disabled:opacity-50"
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div
                    className="text-xs font-semibold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {act.title}
                  </div>
                  <div
                    className="text-[10.5px] font-mono truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {act.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Telemetry Sparkline Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="surface-card-interactive rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-hairline)",
                  color: "var(--accent)",
                }}
              >
                <Cpu className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  {t.cpuLoad}
                </div>
                <div
                  className="text-2xl font-semibold tracking-tight tabular-nums"
                  style={{ color: "var(--text-primary)" }}
                >
                  {(telemetry?.cpuUsage ?? 0).toFixed(1)}%
                </div>
              </div>
            </div>
            <span
              className="text-[11px] font-mono px-2 py-1 rounded-md border tabular-nums"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-secondary)",
              }}
            >
              {telemetry?.cpuFrequencyMhz ?? 0} MHz
            </span>
          </div>
          <Sparkline data={cpuHistory} color="var(--accent)" id="cpu" height={54} />
        </div>

        <div className="surface-card-interactive rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-hairline)",
                  color: "var(--text-primary)",
                }}
              >
                <MemoryStick className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                  {t.ramUsage}
                </div>
                <div
                  className="text-2xl font-semibold tracking-tight tabular-nums"
                  style={{ color: "var(--text-primary)" }}
                >
                  {(telemetry?.ramUsagePercent ?? 0).toFixed(1)}%
                </div>
              </div>
            </div>
            <span
              className="text-[11px] font-mono px-2 py-1 rounded-md border tabular-nums"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-secondary)",
              }}
            >
              {formatBytes(telemetry?.ramUsedBytes ?? 0)} /{" "}
              {formatBytes(telemetry?.ramTotalBytes ?? 0)}
            </span>
          </div>
          <Sparkline data={ramHistory} color="var(--text-primary)" id="ram" height={54} />
        </div>
      </div>

      {/* Bottom Three-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Storage */}
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div
            className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>{t.storageHealth}</span>
          </div>
          <div className="space-y-3.5">
            {(telemetry?.disks ?? []).slice(0, 4).map((d) => (
              <div key={d.mountPoint} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                    {d.mountPoint}{" "}
                    <span style={{ color: "var(--text-muted)" }}>{d.name ? `(${d.name})` : ""}</span>
                  </span>
                  <span
                    className="font-mono text-[11px] tabular-nums"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {formatBytes(d.availableBytes)} {t.free}
                  </span>
                </div>
                <div
                  className="h-1.5 rounded-full overflow-hidden"
                  style={{ backgroundColor: "var(--bg-subtle)" }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(100, d.usagePercent)}%`,
                      backgroundColor:
                        d.usagePercent > 88
                          ? "var(--danger)"
                          : d.usagePercent > 75
                            ? "var(--warn)"
                            : "var(--accent)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Auto-Pilot Summary */}
        <div className="surface-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <div
              className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{t.coordinatorPulse}</span>
            </div>
            <button
              onClick={() => onNavigate("coordinator")}
              className="text-[11px] font-medium hover:underline cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              {lang === "tr" ? "Ayarlar →" : "Configure →"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div
              className="p-3 rounded-xl border"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
              }}
            >
              <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {t.autoActions}
              </div>
              <div
                className="text-xl font-semibold mt-0.5 tabular-nums"
                style={{ color: "var(--text-primary)" }}
              >
                {coordinatorStatus?.totalAutoOptimizations ?? 0}
              </div>
            </div>
            <div
              className="p-3 rounded-xl border"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
              }}
            >
              <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {t.ramReclaimed}
              </div>
              <div
                className="text-xl font-semibold mt-0.5 tabular-nums"
                style={{ color: "var(--ok)" }}
              >
                {formatBytes(coordinatorStatus?.totalRamReclaimedBytes ?? 0)}
              </div>
            </div>
          </div>

          <div
            className="text-xs rounded-xl p-3 border leading-relaxed"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-hairline)",
              color: "var(--text-secondary)",
            }}
          >
            {coordinatorStatus?.lastActionSummary ||
              (lang === "tr"
                ? "Yerel Rust koordinatörü sistemi sessizce izliyor."
                : "Native Rust coordinator is quietly monitoring your system.")}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {t.recentActivity}
            </span>
            <span className="text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
              {auditLogs.length}
            </span>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs py-6 text-center" style={{ color: "var(--text-muted)" }}>
              {t.noActivity}
            </p>
          ) : (
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {auditLogs.slice(0, 4).map((log) => (
                <div
                  key={log.id}
                  className="flex items-start gap-2.5 p-2 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-hairline)",
                  }}
                >
                  {log.success ? (
                    <CheckCircle2
                      className="w-3.5 h-3.5 shrink-0 mt-0.5"
                      style={{ color: "var(--ok)" }}
                    />
                  ) : (
                    <XCircle
                      className="w-3.5 h-3.5 shrink-0 mt-0.5"
                      style={{ color: "var(--danger)" }}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-xs font-medium truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {log.title}
                      </span>
                      <span
                        className="text-[10px] shrink-0 font-mono tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {formatTimeShort(log.timestamp)}
                      </span>
                    </div>
                    <p
                      className="text-[11px] truncate"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {log.details}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
