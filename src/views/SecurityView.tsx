import { useState } from "react";
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  ScanSearch,
  Ban,
  Trash2,
  Skull,
  Archive,
  RotateCcw,
  Wrench,
  Lock,
  Plus,
  Bell,
} from "lucide-react";
import { HealthGauge } from "@/components/Sparkline";
import { dict, type Lang } from "@/lib/i18n";
import { formatTimeShort } from "@/lib/format";
import type {
  CoordinatorSettings,
  SecurityAlertEvent,
  SecurityScanReport,
  SecurityThreatItem,
} from "@/types";

interface SecurityViewProps {
  lang: Lang;
  report: SecurityScanReport | null;
  alerts: SecurityAlertEvent[];
  settings: CoordinatorSettings;
  isAdmin: boolean;
  scanning: boolean;
  scanningDefender: boolean;
  busy: boolean;
  onRunScan: () => void;
  onRunDefenderScan: () => void;
  onUpdateSettings: (next: CoordinatorSettings) => void;
  onForceKill: (pid: number) => void;
  onDeletePersistence: (item: SecurityThreatItem) => void;
  onQuarantine: (item: SecurityThreatItem) => void;
  onBlockExe: (exeName: string, reason: string) => void;
  onUnblockExe: (exeName: string) => void;
  onRestoreQuarantine: (id: string) => void;
  onShredQuarantine: (id: string) => void;
  onFixPosture: (checkId: string) => void;
  onClearAlerts: () => void;
}

type SecurityTab = "threats" | "posture" | "blocker" | "quarantine";

export function SecurityView({
  lang,
  report,
  alerts,
  settings,
  isAdmin,
  scanning,
  scanningDefender,
  busy,
  onRunScan,
  onRunDefenderScan,
  onUpdateSettings,
  onForceKill,
  onDeletePersistence,
  onQuarantine,
  onBlockExe,
  onUnblockExe,
  onRestoreQuarantine,
  onShredQuarantine,
  onFixPosture,
  onClearAlerts,
}: SecurityViewProps) {
  const t = dict[lang].security;
  const [tab, setTab] = useState<SecurityTab>("threats");
  const [blockInput, setBlockInput] = useState("");

  const threats = report?.threats ?? [];
  const posture = report?.posture ?? [];
  const blockedApps = report?.blockedApps ?? [];
  const quarantined = report?.quarantinedItems ?? [];
  const vulnCount = posture.filter((p) => p.status !== "secure").length;

  const handleManualBlock = () => {
    const clean = blockInput.trim();
    if (!clean) return;
    onBlockExe(clean, "Manual IFEO Permanent Block");
    setBlockInput("");
  };

  const riskBadge = (risk: string) => {
    if (risk === "critical") return { bg: "var(--danger-soft)", fg: "var(--danger)", label: lang === "tr" ? "Kritik" : "Critical" };
    if (risk === "high") return { bg: "var(--warn-soft)", fg: "var(--warn)", label: lang === "tr" ? "Yüksek" : "High" };
    return { bg: "var(--bg-subtle)", fg: "var(--text-secondary)", label: lang === "tr" ? "Orta" : "Medium" };
  };

  const sourceLabel = (src: string) => {
    const map: Record<string, [string, string]> = {
      registry_run: ["Kayıt Defteri (Run)", "Registry Run"],
      startup_folder: ["Başlangıç Klasörü", "Startup Folder"],
      scheduled_task: ["Zamanlanmış Görev", "Scheduled Task"],
      running_process: ["Arka Plan Süreci", "Running Process"],
    };
    const pair = map[src] ?? [src, src];
    return lang === "tr" ? pair[0] : pair[1];
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2
            className="text-xl font-semibold tracking-tight"
            style={{ color: "var(--text-primary)" }}
          >
            {t.title}
          </h2>
          <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
            {t.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            disabled={scanningDefender || busy}
            onClick={onRunDefenderScan}
            className="btn-secondary flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck className={`w-3.5 h-3.5 ${scanningDefender ? "animate-pulse" : ""}`} />
            <span>{scanningDefender ? t.scanningDefender : t.defenderScan}</span>
          </button>
          <button
            disabled={scanning || busy}
            onClick={onRunScan}
            className="btn-primary flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <ScanSearch className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`} />
            <span>{scanning ? t.scanning : t.scanNow}</span>
          </button>
        </div>
      </div>

      {/* Hero Security Score + Active Background Shield Controls */}
      <div className="surface-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <HealthGauge score={report?.securityScore ?? 90} label={t.scoreLabel} />
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="text-sm font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {threats.length === 0 && vulnCount === 0
                  ? lang === "tr"
                    ? "Sistem Korunuyor"
                    : "System Protected"
                  : lang === "tr"
                    ? `${threats.length} Şüpheli Öğe · ${vulnCount} Güvenlik Uyarısı`
                    : `${threats.length} Suspicious Item(s) · ${vulnCount} Security Gap(s)`}
              </span>
            </div>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              {lang === "tr"
                ? `${blockedApps.length} kalıcı engelli .exe · ${quarantined.length} karantina dosyası`
                : `${blockedApps.length} permanently blocked .exe · ${quarantined.length} quarantined file(s)`}
            </p>
            {report?.scannedAt && (
              <p className="text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
                {lang === "tr" ? "Son tarama:" : "Last scan:"} {formatTimeShort(report.scannedAt)}
              </p>
            )}
          </div>
        </div>

        {/* Active Shield Toggles */}
        <div
          className="flex-1 max-w-md space-y-2.5 lg:pl-6 lg:border-l"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                {t.activeShieldTitle}
              </div>
              <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {t.activeShieldDesc}
              </div>
            </div>
            <button
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  activeShieldEnabled: !settings.activeShieldEnabled,
                })
              }
              role="switch"
              aria-checked={settings.activeShieldEnabled}
              className="relative w-10 h-5.5 rounded-full transition-colors shrink-0 cursor-pointer"
              style={{
                backgroundColor: settings.activeShieldEnabled
                  ? "var(--ok)"
                  : "var(--border-strong)",
              }}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${
                  settings.activeShieldEnabled ? "translate-x-5" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: "var(--border-hairline)" }}>
            <div>
              <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                {t.autoKillCritical}
              </div>
              <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                {t.autoKillCriticalDesc}
              </div>
            </div>
            <button
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  autoTerminateCriticalThreats: !settings.autoTerminateCriticalThreats,
                })
              }
              role="switch"
              aria-checked={settings.autoTerminateCriticalThreats}
              className="relative w-10 h-5.5 rounded-full transition-colors shrink-0 cursor-pointer"
              style={{
                backgroundColor: settings.autoTerminateCriticalThreats
                  ? "var(--danger)"
                  : "var(--border-strong)",
              }}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${
                  settings.autoTerminateCriticalThreats ? "translate-x-5" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Live Background Shield Alerts */}
      {alerts.length > 0 && (
        <div
          className="surface-card rounded-2xl p-4 space-y-2"
          style={{ borderColor: "var(--danger)" }}
        >
          <div className="flex items-center justify-between">
            <div
              className="flex items-center gap-2 text-xs font-semibold"
              style={{ color: "var(--danger)" }}
            >
              <Bell className="w-4 h-4" />
              <span>
                {t.liveAlerts} ({alerts.length})
              </span>
            </div>
            <button
              onClick={onClearAlerts}
              className="text-[11px] hover:underline cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              {t.clearAlerts}
            </button>
          </div>
          {alerts.slice(0, 4).map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-xs"
              style={{ backgroundColor: "var(--danger-soft)" }}
            >
              <div className="min-w-0">
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  {a.title}
                </span>
                <span className="ml-2" style={{ color: "var(--text-secondary)" }}>
                  — {a.details}
                </span>
              </div>
              <span className="text-[10.5px] font-mono shrink-0" style={{ color: "var(--text-muted)" }}>
                {formatTimeShort(a.timestamp)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Sub-Tabs */}
      <div
        className="flex flex-wrap items-center gap-1 p-1 rounded-xl border w-fit"
        style={{
          backgroundColor: "var(--bg-subtle)",
          borderColor: "var(--border-hairline)",
        }}
      >
        {(
          [
            ["threats", `${t.tabThreats} (${threats.length})`],
            ["posture", `${t.tabPosture} (${vulnCount})`],
            ["blocker", `${t.tabBlocker} (${blockedApps.length})`],
            ["quarantine", `${t.tabQuarantine} (${quarantined.length})`],
          ] as [SecurityTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
            style={
              tab === id
                ? {
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                    boxShadow: "var(--card-shadow)",
                  }
                : { color: "var(--text-secondary)" }
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: THREATS & PERSISTENCE HUNTER */}
      {tab === "threats" && (
        <div className="space-y-3">
          {threats.length === 0 ? (
            <div className="surface-card rounded-2xl p-10 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 mx-auto" style={{ color: "var(--ok)" }} />
              <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                {t.noThreats}
              </p>
            </div>
          ) : (
            threats.map((item) => {
              const rb = riskBadge(item.riskLevel);
              const exeFile =
                item.targetPath.split("\\").pop() || item.name;
              return (
                <div key={item.id} className="surface-card rounded-2xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: rb.fg }} />
                        <span
                          className="text-sm font-semibold"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {item.name}
                        </span>
                        <span
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: rb.bg, color: rb.fg }}
                        >
                          {rb.label}
                        </span>
                        <span
                          className="text-[10px] font-medium px-2 py-0.5 rounded-md border"
                          style={{
                            backgroundColor: "var(--bg-subtle)",
                            borderColor: "var(--border-hairline)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {sourceLabel(item.sourceType)}
                        </span>
                        <span
                          className="text-[10px] font-mono px-2 py-0.5 rounded-md"
                          style={{
                            backgroundColor:
                              item.signatureStatus === "valid"
                                ? "var(--ok-soft)"
                                : "var(--danger-soft)",
                            color:
                              item.signatureStatus === "valid"
                                ? "var(--ok)"
                                : "var(--danger)",
                          }}
                        >
                          {item.signatureStatus === "unsigned"
                            ? lang === "tr"
                              ? "İmzasız / Kaynağı Belirsiz"
                              : "Unsigned / Unknown"
                            : item.signatureStatus === "invalid"
                              ? lang === "tr"
                                ? "Geçersiz İmza"
                                : "Invalid Signature"
                              : item.publisher}
                        </span>
                      </div>

                      <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                        {lang === "tr" ? item.reasonTr : item.reasonEn}
                      </p>

                      <div
                        className="text-[11px] font-mono p-2 rounded-lg border break-all"
                        style={{
                          backgroundColor: "var(--bg-subtle)",
                          borderColor: "var(--border-hairline)",
                          color: "var(--text-muted)",
                        }}
                      >
                        <div>{item.location}</div>
                        {item.commandLine && item.commandLine !== item.location && (
                          <div className="mt-0.5" style={{ color: "var(--text-secondary)" }}>
                            {item.commandLine}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Direct Remediation Actions */}
                  <div
                    className="flex flex-wrap items-center gap-2 pt-2.5 border-t"
                    style={{ borderColor: "var(--border-hairline)" }}
                  >
                    {item.pid !== null && (
                      <button
                        disabled={busy}
                        onClick={() => onForceKill(item.pid!)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40"
                        style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
                      >
                        <Skull className="w-3.5 h-3.5" />
                        <span>{t.forceKill}</span>
                      </button>
                    )}

                    {item.canDeleteEntry && (
                      <button
                        disabled={busy}
                        onClick={() => onDeletePersistence(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40"
                        style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t.deleteEntry}</span>
                      </button>
                    )}

                    {item.canQuarantineFile && (
                      <button
                        disabled={busy}
                        onClick={() => onQuarantine(item)}
                        className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>{t.quarantine}</span>
                      </button>
                    )}

                    {item.canBlockExe && (
                      <button
                        disabled={busy}
                        onClick={() => onBlockExe(exeFile, item.reasonEn)}
                        className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>{t.blockForever}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: WINDOWS 11 SECURITY POSTURE & 1-CLICK HARDENING */}
      {tab === "posture" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {posture.map((chk) => {
            const locked = chk.requiresAdmin && !isAdmin;
            const st =
              chk.status === "secure"
                ? { bg: "var(--ok-soft)", fg: "var(--ok)", label: t.secure }
                : chk.status === "warning"
                  ? { bg: "var(--warn-soft)", fg: "var(--warn)", label: t.warning }
                  : { bg: "var(--danger-soft)", fg: "var(--danger)", label: t.vulnerable };
            return (
              <div
                key={chk.id}
                className="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      className="text-[13.5px] font-semibold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {lang === "tr" ? chk.titleTr : chk.titleEn}
                    </h3>
                    <span
                      className="shrink-0 text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: st.bg, color: st.fg }}
                    >
                      {st.label}
                    </span>
                  </div>
                  <p className="text-xs mt-1.5" style={{ color: "var(--text-secondary)" }}>
                    {lang === "tr" ? chk.descriptionTr : chk.descriptionEn}
                  </p>
                </div>

                <div
                  className="pt-3 border-t flex items-center justify-between gap-2"
                  style={{ borderColor: "var(--border-hairline)" }}
                >
                  <span className="text-[11px] font-medium" style={{ color: st.fg }}>
                    {lang === "tr" ? chk.detailTr : chk.detailEn}
                  </span>

                  {chk.fixable &&
                    (locked ? (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] shrink-0"
                        style={{ color: "var(--warn)" }}
                      >
                        <Lock className="w-3 h-3" />
                        Admin
                      </span>
                    ) : (
                      <button
                        disabled={busy}
                        onClick={() => onFixPosture(chk.id)}
                        className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium shrink-0 cursor-pointer"
                      >
                        <Wrench className="w-3 h-3" />
                        <span>{t.fixNow}</span>
                      </button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: PERMANENT IFEO EXECUTION BLOCKER */}
      {tab === "blocker" && (
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={blockInput}
              onChange={(e) => setBlockInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleManualBlock()}
              placeholder={t.blockInputPlaceholder}
              className="flex-1 px-3.5 py-2 rounded-xl text-xs border focus:outline-none"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-primary)",
              }}
            />
            <button
              disabled={busy || !blockInput.trim()}
              onClick={handleManualBlock}
              className="btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.blockBtn}</span>
            </button>
          </div>

          {blockedApps.length === 0 ? (
            <p className="text-xs py-6 text-center" style={{ color: "var(--text-muted)" }}>
              {t.noBlocked}
            </p>
          ) : (
            <div className="space-y-2">
              {blockedApps.map((b) => (
                <div
                  key={b.exeName}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-hairline)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Ban className="w-3.5 h-3.5" style={{ color: "var(--danger)" }} />
                      <span
                        className="text-xs font-mono font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {b.exeName}
                      </span>
                    </div>
                    <p className="text-[11px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                      {b.reason}
                    </p>
                  </div>
                  <button
                    disabled={busy}
                    onClick={() => onUnblockExe(b.exeName)}
                    className="btn-secondary px-3 py-1.5 rounded-lg text-[11px] font-medium shrink-0 cursor-pointer"
                  >
                    {t.unblockBtn}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: QUARANTINE VAULT */}
      {tab === "quarantine" && (
        <div className="surface-card rounded-2xl p-5 space-y-3">
          {quarantined.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <Shield className="w-7 h-7 mx-auto" style={{ color: "var(--text-muted)" }} />
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {t.noQuarantine}
              </p>
            </div>
          ) : (
            quarantined.map((q) => (
              <div
                key={q.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-hairline)",
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                    {q.fileName}
                  </div>
                  <div
                    className="text-[10.5px] font-mono truncate mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {q.originalPath}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    disabled={busy}
                    onClick={() => onRestoreQuarantine(q.id)}
                    className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{t.restoreBtn}</span>
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => onShredQuarantine(q.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer"
                    style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{t.shredBtn}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
