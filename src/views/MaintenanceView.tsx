import {
  Wifi,
  Activity,
  RefreshCw,
  FolderSync,
  ShieldCheck,
  Globe,
  ArrowDown,
  ArrowUp,
} from "lucide-react";
import { dict, type Lang } from "@/lib/i18n";
import { formatBytes } from "@/lib/format";
import type { LatencyResult, SystemTelemetry } from "@/types";

interface MaintenanceViewProps {
  lang: Lang;
  telemetry: SystemTelemetry | null;
  latencies: LatencyResult[];
  probing: boolean;
  busy: boolean;
  onMeasureLatency: () => void;
  onApplyDns: (preset: string) => void;
  onFlushDns: () => void;
  onRestartExplorer: () => void;
  onCheckHealth: () => void;
}

const DNS_PRESETS = [
  {
    id: "cloudflare",
    name: "Cloudflare",
    ips: "1.1.1.1 · 1.0.0.1",
    noteTr: "En düşük gecikme & gizlilik",
    noteEn: "Lowest latency & privacy",
  },
  {
    id: "google",
    name: "Google DNS",
    ips: "8.8.8.8 · 8.8.4.4",
    noteTr: "Küresel kararlılık",
    noteEn: "Global reliability",
  },
  {
    id: "quad9",
    name: "Quad9 Security",
    ips: "9.9.9.9 · 149.112.112.112",
    noteTr: "Zararlı alan adı koruması",
    noteEn: "Malware domain blocking",
  },
  {
    id: "dhcp",
    name: "Automatic (DHCP)",
    ips: "ISP Default",
    noteTr: "Varsayılan ağ ayarlarına dön",
    noteEn: "Restore default ISP DNS",
  },
];

export function MaintenanceView({
  lang,
  telemetry,
  latencies,
  probing,
  busy,
  onMeasureLatency,
  onApplyDns,
  onFlushDns,
  onRestartExplorer,
  onCheckHealth,
}: MaintenanceViewProps) {
  const t = dict[lang].maintenance;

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

        {/* Live Network Strip */}
        <div
          className="flex items-center gap-4 px-3.5 py-2 rounded-xl border text-xs font-mono tabular-nums shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-hairline)",
            color: "var(--text-primary)",
          }}
        >
          <span className="inline-flex items-center gap-1">
            <ArrowDown className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
            {formatBytes(telemetry?.netRxBytesSec ?? 0)}/s
          </span>
          <span className="inline-flex items-center gap-1">
            <ArrowUp className="w-3.5 h-3.5" style={{ color: "var(--text-muted)" }} />
            {formatBytes(telemetry?.netTxBytesSec ?? 0)}/s
          </span>
        </div>
      </div>

      {/* Live Latency Probe */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4" style={{ color: "var(--accent)" }} />
            <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              {t.latencyTitle}
            </h3>
          </div>
          <button
            disabled={probing}
            onClick={onMeasureLatency}
            className="btn-secondary flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${probing ? "animate-spin" : ""}`} />
            <span>{probing ? t.measuring : t.runPing}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {latencies.map((item) => (
            <div
              key={item.target}
              className="p-3.5 rounded-xl border flex items-center justify-between"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
              }}
            >
              <span className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                {item.target}
              </span>
              <span
                className="text-xs font-mono font-semibold tabular-nums"
                style={{
                  color: !item.reachable
                    ? "var(--danger)"
                    : (item.avgMs ?? 99) < 35
                      ? "var(--ok)"
                      : "var(--warn)",
                }}
              >
                {item.reachable && item.avgMs !== null ? `${item.avgMs.toFixed(1)} ms` : "Offline"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Fast DNS Switcher */}
      <div className="surface-card rounded-2xl p-5 space-y-3.5">
        <div>
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4" style={{ color: "var(--text-muted)" }} />
            <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              {t.dnsTitle}
            </h3>
          </div>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
            {t.dnsSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {DNS_PRESETS.map((dns) => (
            <button
              key={dns.id}
              disabled={busy}
              onClick={() => onApplyDns(dns.id)}
              className="btn-secondary p-3.5 rounded-xl text-left flex flex-col justify-between gap-2 cursor-pointer disabled:opacity-50"
            >
              <div>
                <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  {dns.name}
                </div>
                <div
                  className="text-[10.5px] font-mono mt-0.5"
                  style={{ color: "var(--accent)" }}
                >
                  {dns.ips}
                </div>
              </div>
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lang === "tr" ? dns.noteTr : dns.noteEn}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* System Maintenance Actions */}
      <div className="surface-card rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
          {t.toolsTitle}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              icon: Wifi,
              title: t.flushDnsTitle,
              desc: t.flushDnsDesc,
              onClick: onFlushDns,
            },
            {
              icon: FolderSync,
              title: t.explorerTitle,
              desc: t.explorerDesc,
              onClick: onRestartExplorer,
            },
            {
              icon: ShieldCheck,
              title: t.dismTitle,
              desc: t.dismDesc,
              onClick: onCheckHealth,
            },
          ].map((tool) => {
            const Icon = tool.icon;
            return (
              <div
                key={tool.title}
                className="p-4 rounded-xl border flex flex-col justify-between gap-4"
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderColor: "var(--border-hairline)",
                }}
              >
                <div>
                  <div
                    className="w-8 h-8 rounded-lg border flex items-center justify-center mb-3"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-hairline)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                    {tool.title}
                  </div>
                  <p
                    className="text-[11.5px] mt-1 leading-relaxed"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {tool.desc}
                  </p>
                </div>

                <button
                  disabled={busy}
                  onClick={tool.onClick}
                  className="btn-primary w-full py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {t.runAction}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
