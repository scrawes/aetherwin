import { Rocket, RefreshCw, Lock, Trash2 } from "lucide-react";
import { dict, type Lang } from "@/lib/i18n";
import type { StartupEntry } from "@/types";

interface StartupViewProps {
  lang: Lang;
  entries: StartupEntry[];
  isAdmin: boolean;
  busy: boolean;
  onRefresh: () => void;
  onToggle: (entry: StartupEntry, enabled: boolean) => void;
  onDelete: (entry: StartupEntry) => void;
}

export function StartupView({
  lang,
  entries,
  isAdmin,
  busy,
  onRefresh,
  onToggle,
  onDelete,
}: StartupViewProps) {
  const t = dict[lang].startup;
  const enabledCount = entries.filter((e) => e.enabled).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs tabular-nums" style={{ color: "var(--text-secondary)" }}>
            <strong style={{ color: "var(--text-primary)" }}>{enabledCount}</strong> /{" "}
            {entries.length} {t.enabledCount}
          </span>
          <button
            disabled={busy}
            onClick={onRefresh}
            className="btn-secondary flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} />
            <span>{t.refresh}</span>
          </button>
        </div>
      </div>

      {entries.length === 0 ? (
        <div
          className="surface-card rounded-2xl p-10 text-center text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          {t.empty}
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => {
            const locked = entry.scope === "HKLM" && !isAdmin;
            const impactMeta =
              entry.impact === "high"
                ? { label: t.impactHigh, bg: "var(--danger-soft)", fg: "var(--danger)" }
                : entry.impact === "medium"
                  ? { label: t.impactMedium, bg: "var(--warn-soft)", fg: "var(--warn)" }
                  : { label: t.impactLow, bg: "var(--ok-soft)", fg: "var(--ok)" };

            return (
              <div
                key={entry.id}
                className="surface-card rounded-2xl p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                    style={{
                      backgroundColor: entry.enabled ? "var(--accent-soft)" : "var(--bg-subtle)",
                      borderColor: "var(--border-hairline)",
                      color: entry.enabled ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    <Rocket className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="text-sm font-semibold truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {entry.name}
                      </span>
                      <span
                        className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: impactMeta.bg, color: impactMeta.fg }}
                      >
                        {impactMeta.label}
                      </span>
                      <span
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                        style={{
                          backgroundColor: "var(--bg-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        {entry.scope}
                      </span>
                    </div>
                    <p
                      className="text-[11px] font-mono truncate mt-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {entry.command}
                    </p>
                  </div>
                </div>

                {locked ? (
                  <span
                    className="shrink-0 inline-flex items-center gap-1 text-[11px]"
                    style={{ color: "var(--warn)" }}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Admin
                  </span>
                ) : (
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      disabled={busy}
                      onClick={() => onDelete(entry)}
                      title={t.deletePermanently}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer disabled:opacity-40"
                      style={{
                        backgroundColor: "var(--danger-soft)",
                        color: "var(--danger)",
                      }}
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{t.deletePermanently}</span>
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => onToggle(entry, !entry.enabled)}
                      role="switch"
                      aria-checked={entry.enabled}
                      className="relative w-10 h-5.5 rounded-full transition-colors shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: entry.enabled ? "var(--accent)" : "var(--border-strong)",
                      }}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${
                          entry.enabled ? "translate-x-5" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
