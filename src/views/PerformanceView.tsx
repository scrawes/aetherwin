import { Flame, Leaf, Scale, Zap, Check, Unlock, Cpu } from "lucide-react";
import { dict, type Lang } from "@/lib/i18n";
import { formatBytes } from "@/lib/format";
import type { PerformanceMode, PerformanceState } from "@/types";

interface PerformanceViewProps {
  lang: Lang;
  perfState: PerformanceState | null;
  busy: boolean;
  onSelectMode: (mode: PerformanceMode) => void;
  onSelectPlan: (guid: string) => void;
  onUnlockUltimate: () => void;
}

export function PerformanceView({
  lang,
  perfState,
  busy,
  onSelectMode,
  onSelectPlan,
  onUnlockUltimate,
}: PerformanceViewProps) {
  const t = dict[lang].performance;
  const activeMode = perfState?.mode ?? "balanced";

  const modes: {
    id: PerformanceMode;
    icon: typeof Flame;
    title: string;
    desc: string;
    iconColor: string;
  }[] = [
    {
      id: "balanced",
      icon: Scale,
      title: t.balancedTitle,
      desc: t.balancedDesc,
      iconColor: "var(--accent)",
    },
    {
      id: "performance",
      icon: Flame,
      title: t.perfTitle,
      desc: t.perfDesc,
      iconColor: "var(--warn)",
    },
    {
      id: "eco",
      icon: Leaf,
      title: t.ecoTitle,
      desc: t.ecoDesc,
      iconColor: "var(--ok)",
    },
  ];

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

      {perfState?.autoActivatedBy && (
        <div
          className="flex items-center gap-2.5 px-4 py-3 rounded-xl border text-xs"
          style={{
            backgroundColor: "var(--warn-soft)",
            borderColor: "transparent",
            color: "var(--warn)",
          }}
        >
          <Zap className="w-4 h-4 shrink-0" />
          <span>
            {t.autoActivated}{" "}
            <strong className="font-semibold">{perfState.autoActivatedBy}</strong>
          </span>
        </div>
      )}

      {/* Mode Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {modes.map((m) => {
          const Icon = m.icon;
          const isActive = activeMode === m.id;
          return (
            <div
              key={m.id}
              className="surface-card rounded-2xl p-5 flex flex-col justify-between transition"
              style={isActive ? { borderColor: "var(--accent)" } : undefined}
            >
              <div>
                <div className="flex items-center justify-between">
                  <div
                    className="w-10 h-10 rounded-xl border flex items-center justify-center"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-hairline)",
                      color: m.iconColor,
                    }}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  {isActive && (
                    <span
                      className="flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      <Check className="w-3 h-3" />
                      {t.active}
                    </span>
                  )}
                </div>
                <h3
                  className="text-[15px] font-semibold mt-4"
                  style={{ color: "var(--text-primary)" }}
                >
                  {m.title}
                </h3>
                <p
                  className="text-xs mt-1.5 leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {m.desc}
                </p>
              </div>

              <button
                disabled={busy || isActive}
                onClick={() => onSelectMode(m.id)}
                className={`mt-5 w-full py-2.5 rounded-xl text-xs font-medium cursor-pointer disabled:cursor-default ${
                  isActive ? "btn-secondary opacity-70" : "btn-primary"
                }`}
              >
                {isActive ? t.active : t.activate}
              </button>
            </div>
          );
        })}
      </div>

      {/* Windows 11 Power Schemes */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4" style={{ color: "var(--text-muted)" }} />
            <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              {t.powerPlansTitle}
            </h3>
          </div>
          <button
            disabled={busy}
            onClick={onUnlockUltimate}
            className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>{t.unlockUltimate}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(perfState?.availablePlans ?? []).map((plan) => (
            <button
              key={plan.guid}
              disabled={busy || plan.isActive}
              onClick={() => onSelectPlan(plan.guid)}
              className="flex items-center justify-between p-3.5 rounded-xl border text-left transition cursor-pointer disabled:cursor-default"
              style={{
                backgroundColor: plan.isActive ? "var(--accent-soft)" : "var(--bg-subtle)",
                borderColor: plan.isActive ? "var(--accent-border)" : "var(--border-hairline)",
              }}
            >
              <div className="min-w-0">
                <div
                  className="text-xs font-semibold truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {plan.name}
                </div>
                <div
                  className="text-[10.5px] font-mono mt-0.5 truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {plan.guid}
                </div>
              </div>
              {plan.isActive && (
                <span
                  className="shrink-0 ml-3 text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--accent)",
                  }}
                >
                  {t.active}
                </span>
              )}
            </button>
          ))}
        </div>

        {perfState && perfState.lastRamReclaimedBytes > 0 && (
          <div
            className="text-xs pt-3 border-t tabular-nums"
            style={{
              borderColor: "var(--border-hairline)",
              color: "var(--text-secondary)",
            }}
          >
            {lang === "tr"
              ? "Son Performans Modu RAM kazanımı:"
              : "Last Performance Mode RAM reclaimed:"}{" "}
            <span className="font-semibold" style={{ color: "var(--ok)" }}>
              {formatBytes(perfState.lastRamReclaimedBytes)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
