import {
  RefreshCw,
  Layers,
  Bluetooth,
  Music,
  Sliders,
  PanelTop,
  PanelRight,
  Minimize2,
  MonitorUp,
  EyeOff,
} from "lucide-react";
import { dict, type Lang } from "@/lib/i18n";
import type { OverlayConfig, OverlaySnapshot, OverlayStyle } from "@/types";

interface OverlayViewProps {
  lang: Lang;
  config: OverlayConfig;
  snapshot: OverlaySnapshot | null;
  refreshingBt: boolean;
  onUpdateConfig: (next: OverlayConfig) => void;
  onRefreshBluetooth: () => void;
}

function SwitchRow({
  title,
  desc,
  checked,
  onChange,
}: {
  title: string;
  desc?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-4 py-2.5 border-b last:border-0"
      style={{ borderColor: "var(--border-hairline)" }}
    >
      <div>
        <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
          {title}
        </div>
        {desc && (
          <div className="text-[11px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
            {desc}
          </div>
        )}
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

export function OverlayView({
  lang,
  config,
  snapshot,
  refreshingBt,
  onUpdateConfig,
  onRefreshBluetooth,
}: OverlayViewProps) {
  const t = dict[lang].overlay;

  const styles: {
    id: OverlayStyle;
    icon: typeof PanelTop;
    titleTr: string;
    titleEn: string;
    descTr: string;
    descEn: string;
  }[] = [
    {
      id: "dynamic_island",
      icon: PanelTop,
      titleTr: "Dinamik Ada (Üst Orta)",
      titleEn: "Dynamic Island (Top Center)",
      descTr: "30px ince kapsül; fare üstüne gelince açılır, çekince daralır.",
      descEn: "30px slim top capsule; expands on hover, collapses cleanly.",
    },
    {
      id: "edge_dock",
      icon: PanelRight,
      titleTr: "Kenar Çekmecesi",
      titleEn: "Edge Hover Dock",
      descTr: "Sağ/sol kenarda 12px tutamaç; masaüstünde sıfır alan kaplar.",
      descEn: "12px left/right edge handle; zero desktop footprint.",
    },
    {
      id: "mini_pill",
      icon: Minimize2,
      titleTr: "Mikro Köşe Kapsülü",
      titleEn: "Micro Corner Pill",
      descTr: "Seçilen köşede tek satır bilgi çubuğu; oyun kilidi uyumlu.",
      descEn: "Single-line corner pill; click-through gaming ready.",
    },
  ];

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

        <button
          disabled={refreshingBt}
          onClick={onRefreshBluetooth}
          className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshingBt ? "animate-spin" : ""}`} />
          <span>{t.refreshDevices}</span>
        </button>
      </div>

      {/* Direct-to-Desktop Primary Action Banner */}
      <div
        className="surface-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={config.enabled ? { borderColor: "var(--accent-border)" } : undefined}
      >
        <div className="flex items-center gap-3.5">
          <div
            className="w-11 h-11 rounded-xl border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: config.enabled ? "var(--accent-soft)" : "var(--bg-subtle)",
              borderColor: "var(--border-hairline)",
              color: config.enabled ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                {config.enabled
                  ? lang === "tr"
                    ? "Masaüstü Overlay Ana Ekranda Aktif"
                    : "Desktop Overlay Active on Screen"
                  : lang === "tr"
                    ? "Ana Ekrana Doğrudan Overlay Ekle"
                    : "Pin Floating Overlay to Desktop"}
              </span>
              <span
                className="text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: config.enabled ? "var(--ok-soft)" : "var(--bg-subtle)",
                  color: config.enabled ? "var(--ok)" : "var(--text-muted)",
                }}
              >
                {config.enabled
                  ? lang === "tr"
                    ? "Açık"
                    : "Live"
                  : lang === "tr"
                    ? "Kapalı"
                    : "Off"}
              </span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {lang === "tr"
                ? "Uygulama içi önizleme yok — seçtiğin stil doğrudan Windows 11 masaüstünde en üst katmanda açılır. Sıfır logo, sıfır reklam."
                : "No fake preview — spawns directly on your Windows 11 desktop as a clean, brand-free always-on-top HUD."}
            </p>
          </div>
        </div>

        <button
          onClick={() => onUpdateConfig({ ...config, enabled: !config.enabled })}
          className={`shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
            config.enabled ? "btn-secondary" : "btn-primary"
          }`}
        >
          {config.enabled ? (
            <>
              <EyeOff className="w-3.5 h-3.5" />
              <span>{lang === "tr" ? "Ana Ekrandan Kaldır" : "Remove from Desktop"}</span>
            </>
          ) : (
            <>
              <MonitorUp className="w-3.5 h-3.5" />
              <span>{lang === "tr" ? "Ana Ekrana Ekle" : "Add to Desktop"}</span>
            </>
          )}
        </button>
      </div>

      {/* 3 Sleek Overlay Style Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {styles.map((st) => {
          const Icon = st.icon;
          const active = config.style === st.id;
          return (
            <button
              key={st.id}
              onClick={() => onUpdateConfig({ ...config, style: st.id })}
              className="surface-card rounded-2xl p-4 text-left transition cursor-pointer"
              style={active ? { borderColor: "var(--accent)" } : undefined}
            >
              <div className="flex items-center justify-between">
                <div
                  className="w-8 h-8 rounded-lg border flex items-center justify-center"
                  style={{
                    backgroundColor: active ? "var(--accent-soft)" : "var(--bg-subtle)",
                    borderColor: "var(--border-hairline)",
                    color: active ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  <Icon className="w-4 h-4" />
                </div>
                {active && (
                  <span
                    className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    {lang === "tr" ? "Seçili" : "Active"}
                  </span>
                )}
              </div>
              <div className="text-xs font-semibold mt-3" style={{ color: "var(--text-primary)" }}>
                {lang === "tr" ? st.titleTr : st.titleEn}
              </div>
              <p className="text-[11px] mt-1" style={{ color: "var(--text-secondary)" }}>
                {lang === "tr" ? st.descTr : st.descEn}
              </p>
            </button>
          );
        })}
      </div>

      {/* 2-Column Configuration: Modules & Live Devices | Position & Behavior */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Visible Modules + Detected Live Bluetooth & Media */}
        <div className="space-y-4">
          <div className="surface-card rounded-2xl p-5 space-y-2">
            <div
              className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider mb-1"
              style={{ color: "var(--text-muted)" }}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>{t.widgets}</span>
            </div>

            <SwitchRow
              title={t.wSystem}
              checked={config.showSystem}
              onChange={(v) => onUpdateConfig({ ...config, showSystem: v })}
            />
            <SwitchRow
              title={t.wNetwork}
              checked={config.showNetwork}
              onChange={(v) => onUpdateConfig({ ...config, showNetwork: v })}
            />
            <SwitchRow
              title={t.wBluetooth}
              checked={config.showBluetooth}
              onChange={(v) => onUpdateConfig({ ...config, showBluetooth: v })}
            />
            <SwitchRow
              title={t.wMedia}
              checked={config.showMedia}
              onChange={(v) => onUpdateConfig({ ...config, showMedia: v })}
            />
            <SwitchRow
              title={t.wShield}
              checked={config.showShield}
              onChange={(v) => onUpdateConfig({ ...config, showShield: v })}
            />
          </div>

          {/* Detected Bluetooth Peripherals & Media Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="surface-card rounded-2xl p-4 space-y-1.5">
              <div
                className="flex items-center gap-1.5 font-semibold text-xs"
                style={{ color: "var(--text-primary)" }}
              >
                <Bluetooth className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                <span>{t.wBluetooth}</span>
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                {(snapshot?.devices?.length ?? 0) > 0
                  ? snapshot!.devices.map((d) => `${d.name} (${d.batteryPercent}%)`).join(" · ")
                  : t.noBtDevices}
              </p>
            </div>

            <div className="surface-card rounded-2xl p-4 space-y-1.5">
              <div
                className="flex items-center gap-1.5 font-semibold text-xs"
                style={{ color: "var(--text-primary)" }}
              >
                <Music className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                <span>{t.wMedia}</span>
              </div>
              <p className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>
                {snapshot?.nowPlaying?.active
                  ? `${snapshot.nowPlaying.title} — ${snapshot.nowPlaying.artist || snapshot.nowPlaying.appName}`
                  : t.noMedia}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Position, Hover-Expand, Opacity & Click-Through */}
        <div className="surface-card rounded-2xl p-5 space-y-4">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {lang === "tr" ? "Konum & Davranış" : "Placement & Behavior"}
          </div>

          {config.style === "edge_dock" && (
            <div className="space-y-2">
              <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                {lang === "tr" ? "Kenar Tarafı" : "Dock Side"}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ["left", lang === "tr" ? "Sol Kenar" : "Left Edge"],
                    ["right", lang === "tr" ? "Sağ Kenar" : "Right Edge"],
                  ] as [OverlayConfig["edgeSide"], string][]
                ).map(([side, label]) => (
                  <button
                    key={side}
                    onClick={() => onUpdateConfig({ ...config, edgeSide: side })}
                    className="py-2 px-3 rounded-lg text-xs font-medium border transition cursor-pointer"
                    style={
                      config.edgeSide === side
                        ? {
                            backgroundColor: "var(--btn-primary-bg)",
                            color: "var(--btn-primary-fg)",
                            borderColor: "transparent",
                          }
                        : {
                            backgroundColor: "var(--bg-subtle)",
                            color: "var(--text-secondary)",
                            borderColor: "var(--border-hairline)",
                          }
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {config.style === "mini_pill" && (
            <div className="space-y-2">
              <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                {t.position}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ["top-left", t.posTopLeft],
                    ["top-right", t.posTopRight],
                    ["bottom-left", t.posBottomLeft],
                    ["bottom-right", t.posBottomRight],
                  ] as [OverlayConfig["position"], string][]
                ).map(([pos, label]) => (
                  <button
                    key={pos}
                    onClick={() => onUpdateConfig({ ...config, position: pos })}
                    className="py-2 px-3 rounded-lg text-xs font-medium border transition cursor-pointer"
                    style={
                      config.position === pos
                        ? {
                            backgroundColor: "var(--btn-primary-bg)",
                            color: "var(--btn-primary-fg)",
                            borderColor: "transparent",
                          }
                        : {
                            backgroundColor: "var(--bg-subtle)",
                            color: "var(--text-secondary)",
                            borderColor: "var(--border-hairline)",
                          }
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {config.style === "dynamic_island" && (
            <div
              className="p-3 rounded-xl border text-xs"
              style={{
                backgroundColor: "var(--bg-subtle)",
                borderColor: "var(--border-hairline)",
                color: "var(--text-secondary)",
              }}
            >
              {lang === "tr"
                ? "Dinamik Ada ekranın en üst ortasında (6px boşlukla) sabitlenir; fare üzerine gelince detayları açar."
                : "Dynamic Island anchors cleanly at top-center (6px inset) and expands smoothly on mouse hover."}
            </div>
          )}

          <div
            className="space-y-2.5 pt-2 border-t"
            style={{ borderColor: "var(--border-hairline)" }}
          >
            <SwitchRow
              title={lang === "tr" ? "Fare Üstüne Gelince Aç" : "Expand on Hover"}
              desc={
                lang === "tr"
                  ? "Boştayken minicik durur, fare değince detayları ve müzik tuşlarını açar."
                  : "Stays tiny at rest, expands smoothly on hover for details & media controls."
              }
              checked={config.hoverExpand}
              onChange={(v) =>
                onUpdateConfig({
                  ...config,
                  hoverExpand: v,
                  clickThrough: v ? false : config.clickThrough,
                })
              }
            />

            <div className="flex items-center justify-between gap-3 py-1.5">
              <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                {t.opacity} ({config.opacity}%)
              </span>
              <input
                type="range"
                min={60}
                max={100}
                value={config.opacity}
                onChange={(e) =>
                  onUpdateConfig({ ...config, opacity: Number(e.target.value) })
                }
                className="w-40 accent-blue-600 cursor-pointer"
              />
            </div>

            <SwitchRow
              title={t.clickThrough}
              desc={t.clickThroughDesc}
              checked={config.clickThrough}
              onChange={(v) =>
                onUpdateConfig({
                  ...config,
                  clickThrough: v,
                  hoverExpand: v ? false : config.hoverExpand,
                })
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
