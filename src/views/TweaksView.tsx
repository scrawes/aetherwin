import { useMemo, useState } from "react";
import {
  ShieldPlus,
  RotateCcw,
  Sparkles,
  Lock,
  CheckCircle2,
  DatabaseBackup,
} from "lucide-react";
import { dict, type Lang } from "@/lib/i18n";
import type { TweakItem } from "@/types";

interface TweaksViewProps {
  lang: Lang;
  tweaks: TweakItem[];
  isAdmin: boolean;
  busy: boolean;
  creatingRestore: boolean;
  onApply: (id: string) => void;
  onRevert: (id: string) => void;
  onApplySafeAll: () => void;
  onRevertAll: () => void;
  onCreateRestorePoint: () => void;
}

type TweakFilter = "all" | "gaming" | "performance" | "ui" | "privacy" | "network";

export function TweaksView({
  lang,
  tweaks,
  isAdmin,
  busy,
  creatingRestore,
  onApply,
  onRevert,
  onApplySafeAll,
  onRevertAll,
  onCreateRestorePoint,
}: TweaksViewProps) {
  const t = dict[lang].tweaks;
  const [cat, setCat] = useState<TweakFilter>("all");

  const filtered = useMemo(
    () => (cat === "all" ? tweaks : tweaks.filter((tw) => tw.category === cat)),
    [tweaks, cat]
  );

  const backupCount = tweaks.filter((tw) => tw.hasBackup).length;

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

      {/* Safety & Bulk Bar */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            disabled={busy || creatingRestore}
            onClick={onCreateRestorePoint}
            className="btn-primary flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <ShieldPlus className="w-3.5 h-3.5" />
            <span>{creatingRestore ? t.creatingRestore : t.createRestore}</span>
          </button>

          <button
            disabled={busy}
            onClick={onApplySafeAll}
            className="btn-secondary flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.applySafe}</span>
          </button>
        </div>

        <button
          disabled={busy || backupCount === 0}
          onClick={onRevertAll}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer disabled:opacity-35"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>
            {t.revertAll} ({backupCount})
          </span>
        </button>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            ["all", t.catAll],
            ["gaming", t.catGaming],
            ["performance", t.catPerformance],
            ["ui", t.catUi],
            ["privacy", t.catPrivacy],
            ["network", t.catNetwork],
          ] as [TweakFilter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setCat(id)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer"
            style={
              cat === id
                ? {
                    backgroundColor: "var(--btn-primary-bg)",
                    color: "var(--btn-primary-fg)",
                    borderColor: "transparent",
                  }
                : {
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-secondary)",
                    borderColor: "var(--border-hairline)",
                  }
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tweaks Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {filtered.map((tw) => {
          const lockedByAdmin = tw.requiresAdmin && !isAdmin;
          const riskStyle =
            tw.risk === "safe"
              ? { label: t.riskSafe, bg: "var(--ok-soft)", fg: "var(--ok)" }
              : tw.risk === "moderate"
                ? { label: t.riskModerate, bg: "var(--warn-soft)", fg: "var(--warn)" }
                : { label: t.riskAdvanced, bg: "var(--danger-soft)", fg: "var(--danger)" };

          return (
            <div
              key={tw.id}
              className="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3 transition"
              style={tw.isApplied ? { borderColor: "var(--accent-border)" } : undefined}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3
                    className="text-[13.5px] font-semibold leading-snug"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {lang === "tr" ? tw.titleTr : tw.titleEn}
                  </h3>
                  <span
                    className="shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: riskStyle.bg, color: riskStyle.fg }}
                  >
                    {riskStyle.label}
                  </span>
                </div>

                <p
                  className="text-xs mt-1.5 leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {lang === "tr" ? tw.descriptionTr : tw.descriptionEn}
                </p>

                <div className="flex flex-wrap items-center gap-1.5 mt-3">
                  <span
                    className="text-[10.5px] px-2 py-0.5 rounded-md border"
                    style={{
                      backgroundColor: "var(--bg-subtle)",
                      borderColor: "var(--border-hairline)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {lang === "tr" ? tw.impactTr : tw.impactEn}
                  </span>
                  {tw.hasBackup && (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-md"
                      style={{ backgroundColor: "var(--ok-soft)", color: "var(--ok)" }}
                    >
                      <DatabaseBackup className="w-3 h-3" />
                      {t.backupSaved}
                    </span>
                  )}
                  {tw.requiresAdmin && (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-md"
                      style={{
                        backgroundColor: "var(--bg-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      <Lock className="w-2.5 h-2.5" />
                      HKLM
                    </span>
                  )}
                </div>
              </div>

              <div
                className="pt-3 border-t flex items-center justify-between gap-2"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <span
                  className="text-[10px] font-mono truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {tw.registryPath}
                </span>

                {lockedByAdmin ? (
                  <span
                    className="shrink-0 inline-flex items-center gap-1 text-[11px]"
                    style={{ color: "var(--warn)" }}
                  >
                    <Lock className="w-3 h-3" />
                    {t.adminNeeded}
                  </span>
                ) : tw.isApplied ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-medium"
                      style={{ color: "var(--accent)" }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.applied}
                    </span>
                    <button
                      disabled={busy}
                      onClick={() => onRevert(tw.id)}
                      className="btn-secondary px-3 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer"
                    >
                      {t.revert}
                    </button>
                  </div>
                ) : (
                  <button
                    disabled={busy}
                    onClick={() => onApply(tw.id)}
                    className="btn-primary shrink-0 px-3.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer"
                  >
                    {t.apply}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
