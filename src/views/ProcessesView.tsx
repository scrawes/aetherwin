import { useMemo, useState } from "react";
import {
  Search,
  RefreshCw,
  Trash2,
  MemoryStick,
  Leaf,
  ShieldCheck,
  Shield,
  XCircle,
  Skull,
  Ban,
} from "lucide-react";
import { dict, type Lang } from "@/lib/i18n";
import { formatBytes } from "@/lib/format";
import type { ProcessEntry } from "@/types";

interface ProcessesViewProps {
  lang: Lang;
  processes: ProcessEntry[];
  busy: boolean;
  onRefresh: () => void;
  onSweepBloat: () => void;
  onTrimRam: () => void;
  onTerminate: (pid: number) => void;
  onForceKillTree: (pid: number) => void;
  onBlockExe: (exeName: string) => void;
  onToggleEco: (pid: number, enable: boolean) => void;
  onToggleWhitelist: (name: string) => void;
}

type FilterTab = "all" | "background_bloat" | "heavy_app" | "protected";

export function ProcessesView({
  lang,
  processes,
  busy,
  onRefresh,
  onSweepBloat,
  onTrimRam,
  onTerminate,
  onForceKillTree,
  onBlockExe,
  onToggleEco,
  onToggleWhitelist,
}: ProcessesViewProps) {
  const t = dict[lang].processes;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterTab>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return processes.filter((p) => {
      if (filter !== "all" && p.category !== filter) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [processes, query, filter]);

  const bloatCount = useMemo(
    () => processes.filter((p) => p.category === "background_bloat").length,
    [processes]
  );

  return (
    <div className="space-y-4">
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
            disabled={busy}
            onClick={onTrimRam}
            className="btn-secondary flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <MemoryStick className="w-3.5 h-3.5" />
            <span>{t.trimRam}</span>
          </button>
          <button
            disabled={busy}
            onClick={onSweepBloat}
            className="btn-primary flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>
              {t.sweepBloat} ({bloatCount})
            </span>
          </button>
          <button
            disabled={busy}
            onClick={onRefresh}
            className="btn-secondary p-2 rounded-xl cursor-pointer"
            title={t.refresh}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 p-1 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-hairline)",
          }}
        >
          {(
            [
              ["all", t.all],
              ["background_bloat", `${t.bloat} (${bloatCount})`],
              ["heavy_app", t.heavy],
              ["protected", t.protected],
            ] as [FilterTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
              style={
                filter === id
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

        <div className="relative w-full sm:w-64">
          <Search
            className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs border focus:outline-none"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-hairline)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      </div>

      {/* Process Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead
              className="sticky top-0 border-b text-[10.5px] uppercase tracking-wider"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-muted)",
              }}
            >
              <tr>
                <th className="py-3 px-4 font-semibold">{t.colName}</th>
                <th className="py-3 px-3 font-semibold">{t.colCategory}</th>
                <th className="py-3 px-3 font-semibold text-right">{t.colMemory}</th>
                <th className="py-3 px-3 font-semibold text-right">{t.colCpu}</th>
                <th className="py-3 px-4 font-semibold text-right">{t.colActions}</th>
              </tr>
            </thead>
            <tbody className="text-xs">
              {filtered.map((proc) => (
                <tr
                  key={proc.pid}
                  className="border-b last:border-b-0 transition"
                  style={{ borderColor: "var(--border-hairline)" }}
                >
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2">
                      <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                        {proc.name}
                      </span>
                      <span
                        className="text-[10.5px] font-mono tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        #{proc.pid}
                      </span>
                      {proc.ecoModeApplied && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: "var(--ok-soft)",
                            color: "var(--ok)",
                          }}
                        >
                          <Leaf className="w-2.5 h-2.5" />
                          EcoQoS
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className="text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                      style={
                        proc.isProtected
                          ? { backgroundColor: "var(--bg-subtle)", color: "var(--text-muted)" }
                          : proc.category === "background_bloat"
                            ? { backgroundColor: "var(--warn-soft)", color: "var(--warn)" }
                            : proc.category === "heavy_app"
                              ? { backgroundColor: "var(--accent-soft)", color: "var(--accent)" }
                              : {
                                  backgroundColor: "var(--bg-subtle)",
                                  color: "var(--text-secondary)",
                                }
                      }
                    >
                      {proc.isProtected
                        ? t.locked
                        : proc.category === "background_bloat"
                          ? t.bloat
                          : proc.category === "heavy_app"
                            ? t.heavy
                            : "App"}
                    </span>
                  </td>
                  <td
                    className="py-2.5 px-3 text-right font-mono tabular-nums"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {formatBytes(proc.memoryBytes)}
                  </td>
                  <td
                    className="py-2.5 px-3 text-right font-mono tabular-nums"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {proc.cpuUsage.toFixed(1)}%
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      {proc.isProtected ? (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] px-2 py-1"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {t.locked}
                        </span>
                      ) : (
                        <>
                          <button
                            onClick={() => onToggleEco(proc.pid, !proc.ecoModeApplied)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer"
                            style={
                              proc.ecoModeApplied
                                ? {
                                    backgroundColor: "var(--ok-soft)",
                                    color: "var(--ok)",
                                    borderColor: "transparent",
                                  }
                                : {
                                    backgroundColor: "var(--bg-surface)",
                                    color: "var(--text-secondary)",
                                    borderColor: "var(--border-hairline)",
                                  }
                            }
                          >
                            <Leaf className="w-3 h-3" />
                            <span>{t.ecoMode}</span>
                          </button>

                          <button
                            onClick={() => onToggleWhitelist(proc.name)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer"
                            style={
                              proc.isWhitelisted
                                ? {
                                    backgroundColor: "var(--accent-soft)",
                                    color: "var(--accent)",
                                    borderColor: "var(--accent-border)",
                                  }
                                : {
                                    backgroundColor: "var(--bg-surface)",
                                    color: "var(--text-muted)",
                                    borderColor: "var(--border-hairline)",
                                  }
                            }
                            title={t.whitelist}
                          >
                            <Shield className="w-3 h-3" />
                          </button>

                          <button
                            disabled={proc.isWhitelisted}
                            onClick={() => onTerminate(proc.pid)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                            style={{
                              backgroundColor: "var(--danger-soft)",
                              color: "var(--danger)",
                            }}
                            title={t.kill}
                          >
                            <XCircle className="w-3 h-3" />
                            <span>{t.kill}</span>
                          </button>

                          <button
                            disabled={proc.isWhitelisted}
                            onClick={() => onForceKillTree(proc.pid)}
                            className="inline-flex items-center px-1.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-hairline)",
                              color: "var(--danger)",
                            }}
                            title={
                              lang === "tr"
                                ? "Zorla Süreç Ağacını Sonlandır (taskkill /F /T)"
                                : "Force Kill Process Tree (taskkill /F /T)"
                            }
                          >
                            <Skull className="w-3 h-3" />
                          </button>

                          <button
                            disabled={proc.isWhitelisted}
                            onClick={() => onBlockExe(proc.name)}
                            className="inline-flex items-center px-1.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-hairline)",
                              color: "var(--text-primary)",
                            }}
                            title={
                              lang === "tr"
                                ? "Windows IFEO ile Kalıcı Engelle"
                                : "Block Permanently via Windows IFEO"
                            }
                          >
                            <Ban className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
