import { useState } from "react";
import {
  Sparkles,
  RefreshCw,
  CheckSquare,
  Square,
  FolderOpen,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { dict, type Lang } from "@/lib/i18n";
import { formatBytes } from "@/lib/format";
import type { CleanResult, CleanerCategory } from "@/types";

interface CleanerViewProps {
  lang: Lang;
  categories: CleanerCategory[];
  selectedIds: string[];
  scanning: boolean;
  cleaning: boolean;
  lastResult: CleanResult | null;
  onToggleId: (id: string) => void;
  onSelectRecommended: () => void;
  onRescan: () => void;
  onClean: () => void;
}

export function CleanerView({
  lang,
  categories,
  selectedIds,
  scanning,
  cleaning,
  lastResult,
  onToggleId,
  onSelectRecommended,
  onRescan,
  onClean,
}: CleanerViewProps) {
  const t = dict[lang].cleaner;
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const totalBytes = categories.reduce((acc, c) => acc + c.sizeBytes, 0);
  const selectedBytes = categories
    .filter((c) => selectedIds.includes(c.id))
    .reduce((acc, c) => acc + c.sizeBytes, 0);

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

        <div className="flex items-center gap-2 shrink-0">
          <button
            disabled={scanning || cleaning}
            onClick={onSelectRecommended}
            className="btn-secondary px-3 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            {t.selectRecommended}
          </button>
          <button
            disabled={scanning || cleaning}
            onClick={onRescan}
            className="btn-secondary flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`} />
            <span>{scanning ? t.scanning : t.rescan}</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="surface-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-8 tabular-nums">
          <div>
            <div
              className="text-[10.5px] uppercase tracking-wider font-semibold"
              style={{ color: "var(--text-muted)" }}
            >
              {t.totalReclaimable}
            </div>
            <div
              className="text-2xl font-semibold mt-0.5"
              style={{ color: "var(--text-primary)" }}
            >
              {formatBytes(totalBytes)}
            </div>
          </div>
          <div className="h-9 w-px" style={{ backgroundColor: "var(--border-hairline)" }} />
          <div>
            <div
              className="text-[10.5px] uppercase tracking-wider font-semibold"
              style={{ color: "var(--accent)" }}
            >
              {t.selectedSize}
            </div>
            <div
              className="text-2xl font-semibold mt-0.5"
              style={{ color: "var(--accent)" }}
            >
              {formatBytes(selectedBytes)}
            </div>
          </div>
        </div>

        <button
          disabled={scanning || cleaning || selectedIds.length === 0}
          onClick={onClean}
          className="btn-primary flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-medium text-xs disabled:opacity-45 cursor-pointer"
        >
          <Sparkles className={`w-3.5 h-3.5 ${cleaning ? "animate-spin" : ""}`} />
          <span>{cleaning ? t.cleaning : t.cleanSelected}</span>
        </button>
      </div>

      {lastResult && (
        <div
          className="flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs"
          style={{
            backgroundColor: "var(--ok-soft)",
            color: "var(--ok)",
          }}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            <strong className="font-semibold">{t.cleanedSummary}:</strong>{" "}
            {formatBytes(lastResult.freedBytes)} {t.freed} · {lastResult.deletedFiles}{" "}
            {t.removedFiles} ({lastResult.skippedFiles} {t.skippedLocked})
          </span>
        </div>
      )}

      {/* Categories Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {categories.map((cat) => {
          const checked = selectedIds.includes(cat.id);
          const expanded = expandedId === cat.id;
          return (
            <div
              key={cat.id}
              className="surface-card rounded-2xl p-4 transition"
              style={checked ? { borderColor: "var(--accent-border)" } : undefined}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  onClick={() => onToggleId(cat.id)}
                  className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer"
                >
                  {checked ? (
                    <CheckSquare
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: "var(--accent)" }}
                    />
                  ) : (
                    <Square
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="text-[13.5px] font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {lang === "tr" ? cat.nameTr : cat.nameEn}
                      </span>
                      <span
                        className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                        style={
                          cat.risk === "safe"
                            ? { backgroundColor: "var(--ok-soft)", color: "var(--ok)" }
                            : { backgroundColor: "var(--warn-soft)", color: "var(--warn)" }
                        }
                      >
                        {cat.risk === "safe" ? t.safe : t.moderate}
                      </span>
                      {cat.requiresAdmin && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: "var(--bg-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <Lock className="w-2.5 h-2.5" />
                          {t.adminReq}
                        </span>
                      )}
                    </div>
                    <p
                      className="text-xs mt-1 leading-relaxed"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {lang === "tr" ? cat.descriptionTr : cat.descriptionEn}
                    </p>
                  </div>
                </button>

                <div className="text-right shrink-0 tabular-nums">
                  <div
                    className="text-sm font-semibold font-mono"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {formatBytes(cat.sizeBytes)}
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {cat.fileCount.toLocaleString()} {t.files}
                  </div>
                </div>
              </div>

              <div
                className="mt-3 pt-2.5 border-t flex items-center justify-between"
                style={{ borderColor: "var(--border-hairline)" }}
              >
                <button
                  onClick={() => setExpandedId(expanded ? null : cat.id)}
                  className="flex items-center gap-1.5 text-[11px] hover:underline cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>
                    {expanded
                      ? lang === "tr"
                        ? "Yolları gizle"
                        : "Hide paths"
                      : `${cat.paths.length} ${lang === "tr" ? "hedef yol" : "target path(s)"}`}
                  </span>
                </button>
              </div>

              {expanded && (
                <div
                  className="mt-2 p-2.5 rounded-lg border space-y-1"
                  style={{
                    backgroundColor: "var(--bg-subtle)",
                    borderColor: "var(--border-hairline)",
                  }}
                >
                  {cat.paths.map((p) => (
                    <div
                      key={p}
                      className="text-[10.5px] font-mono truncate"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {p}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
