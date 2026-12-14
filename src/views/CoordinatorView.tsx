import { useState } from "react";
import {
  Bot,
  Plus,
  X,
  Trash2,
  CheckCircle2,
  XCircle,
  Shield,
  Gamepad2,
} from "lucide-react";
import { dict, type Lang } from "@/lib/i18n";
import { formatTimeShort } from "@/lib/format";
import type { AuditLogEntry, CoordinatorSettings } from "@/types";

interface CoordinatorViewProps {
  lang: Lang;
  settings: CoordinatorSettings;
  auditLogs: AuditLogEntry[];
  onUpdateSettings: (next: CoordinatorSettings) => void;
  onClearLogs: () => void;
}

function ToggleRow({
  title,
  desc,
  checked,
  onChange,
}: {
  title: string;
  desc: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-4 py-3 border-b last:border-0"
      style={{ borderColor: "var(--border-hairline)" }}
    >
      <div>
        <div className="text-[13.5px] font-medium" style={{ color: "var(--text-primary)" }}>
          {title}
        </div>
        <div
          className="text-xs mt-0.5 leading-relaxed"
          style={{ color: "var(--text-secondary)" }}
        >
          {desc}
        </div>
      </div>
      <button
        onClick={() => onChange(!checked)}
        role="switch"
        aria-checked={checked}
        className="relative w-10 h-5.5 rounded-full transition-colors shrink-0 cursor-pointer"
        style={{
          backgroundColor: checked ? "var(--accent)" : "var(--border-strong)",
        }}
      >
        <span
          className={`block w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-5" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export function CoordinatorView({
  lang,
  settings,
  auditLogs,
  onUpdateSettings,
  onClearLogs,
}: CoordinatorViewProps) {
  const t = dict[lang].coordinator;
  const [newHeavy, setNewHeavy] = useState("");
  const [newWhitelist, setNewWhitelist] = useState("");

  const addHeavyApp = () => {
    const clean = newHeavy.trim().toLowerCase();
    if (!clean || settings.watchedHeavyApps.includes(clean)) return;
    onUpdateSettings({
      ...settings,
      watchedHeavyApps: [...settings.watchedHeavyApps, clean],
    });
    setNewHeavy("");
  };

  const removeHeavyApp = (app: string) => {
    onUpdateSettings({
      ...settings,
      watchedHeavyApps: settings.watchedHeavyApps.filter((a) => a !== app),
    });
  };

  const addWhitelistApp = () => {
    const clean = newWhitelist.trim().toLowerCase();
    if (!clean || settings.userWhitelist.includes(clean)) return;
    onUpdateSettings({
      ...settings,
      userWhitelist: [...settings.userWhitelist, clean],
    });
    setNewWhitelist("");
  };

  const removeWhitelistApp = (app: string) => {
    onUpdateSettings({
      ...settings,
      userWhitelist: settings.userWhitelist.filter((a) => a !== app),
    });
  };

  return (
    <div className="space-y-5">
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

      {/* Core Switches */}
      <div className="surface-card rounded-2xl p-5">
        <div
          className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider mb-2"
          style={{ color: "var(--accent)" }}
        >
          <Bot className="w-4 h-4" />
          <span>Auto-Pilot Engine</span>
        </div>

        <ToggleRow
          title={t.masterSwitch}
          desc={t.masterDesc}
          checked={settings.autoPilotEnabled}
          onChange={(v) => onUpdateSettings({ ...settings, autoPilotEnabled: v })}
        />
        <ToggleRow
          title={t.autoGameBoost}
          desc={t.autoGameBoostDesc}
          checked={settings.autoGameBoost}
          onChange={(v) => onUpdateSettings({ ...settings, autoGameBoost: v })}
        />
        <ToggleRow
          title={t.autoRamTrim}
          desc={t.autoRamTrimDesc}
          checked={settings.autoRamTrimEnabled}
          onChange={(v) => onUpdateSettings({ ...settings, autoRamTrimEnabled: v })}
        />

        <div
          className="py-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <div>
            <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              {t.ramThreshold}
            </div>
            <div
              className="text-[11px] font-mono tabular-nums"
              style={{ color: "var(--text-secondary)" }}
            >
              {settings.ramTrimThresholdPercent}% RAM
            </div>
          </div>
          <input
            type="range"
            min={65}
            max={95}
            value={settings.ramTrimThresholdPercent}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                ramTrimThresholdPercent: Number(e.target.value),
              })
            }
            className="w-full sm:w-56 accent-blue-600 cursor-pointer"
          />
        </div>

        <ToggleRow
          title={t.autoEcoQos}
          desc={t.autoEcoQosDesc}
          checked={settings.autoEcoQosBloat}
          onChange={(v) => onUpdateSettings({ ...settings, autoEcoQosBloat: v })}
        />
        <ToggleRow
          title={t.closeBloatOnPerf}
          desc={t.closeBloatOnPerfDesc}
          checked={settings.closeBloatOnPerformanceMode}
          onChange={(v) =>
            onUpdateSettings({ ...settings, closeBloatOnPerformanceMode: v })
          }
        />
        <ToggleRow
          title={t.minimizeToTray}
          desc={t.minimizeToTrayDesc}
          checked={settings.minimizeToTrayOnClose}
          onChange={(v) => onUpdateSettings({ ...settings, minimizeToTrayOnClose: v })}
        />
        <ToggleRow
          title={t.startWithWindows}
          desc={t.startWithWindowsDesc}
          checked={settings.startWithWindows}
          onChange={(v) => onUpdateSettings({ ...settings, startWithWindows: v })}
        />
      </div>

      {/* Watched Heavy Apps & Whitelist */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <div
            className="flex items-center gap-2 text-xs font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            <Gamepad2 className="w-4 h-4" style={{ color: "var(--accent)" }} />
            <span>{t.watchedApps}</span>
          </div>
          <div className="flex gap-2">
            <input
              value={newHeavy}
              onChange={(e) => setNewHeavy(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addHeavyApp()}
              placeholder={t.addPlaceholder}
              className="flex-1 px-3 py-1.5 rounded-lg text-xs border focus:outline-none"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-primary)",
              }}
            />
            <button
              onClick={addHeavyApp}
              className="btn-primary px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.add}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
            {settings.watchedHeavyApps.map((app) => (
              <span
                key={app}
                className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-hairline)",
                  color: "var(--text-primary)",
                }}
              >
                {app}
                <button
                  onClick={() => removeHeavyApp(app)}
                  className="opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3">
          <div
            className="flex items-center gap-2 text-xs font-semibold"
            style={{ color: "var(--text-primary)" }}
          >
            <Shield className="w-4 h-4" style={{ color: "var(--ok)" }} />
            <span>{t.whitelistApps}</span>
          </div>
          <div className="flex gap-2">
            <input
              value={newWhitelist}
              onChange={(e) => setNewWhitelist(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addWhitelistApp()}
              placeholder={t.addPlaceholder}
              className="flex-1 px-3 py-1.5 rounded-lg text-xs border focus:outline-none"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-primary)",
              }}
            />
            <button
              onClick={addWhitelistApp}
              className="btn-primary px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.add}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
            {settings.userWhitelist.map((app) => (
              <span
                key={app}
                className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-hairline)",
                  color: "var(--text-primary)",
                }}
              >
                {app}
                <button
                  onClick={() => removeWhitelistApp(app)}
                  className="opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Audit Log */}
      <div className="surface-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            {t.auditTitle}
          </h3>
          <button
            onClick={onClearLogs}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs transition cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.clearLogs}</span>
          </button>
        </div>

        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border text-xs"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {log.success ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--ok)" }} />
                ) : (
                  <XCircle className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--danger)" }} />
                )}
                <span
                  className="text-[10px] uppercase font-mono font-semibold px-1.5 py-0.5 rounded shrink-0"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {log.source}
                </span>
                <span className="font-medium truncate" style={{ color: "var(--text-primary)" }}>
                  {log.title}
                </span>
                <span
                  className="truncate hidden sm:inline"
                  style={{ color: "var(--text-secondary)" }}
                >
                  — {log.details}
                </span>
              </div>
              <span
                className="text-[10px] font-mono shrink-0 tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {formatTimeShort(log.timestamp)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
