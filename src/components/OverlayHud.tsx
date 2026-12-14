import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Cpu,
  MemoryStick,
  ArrowDown,
  ArrowUp,
  Mouse,
  Headphones,
  Keyboard,
  Gamepad2,
  Battery,
  Music,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ShieldCheck,
  ShieldAlert,
  Bluetooth,
  X,
} from "lucide-react";
import { api, isTauriRuntime } from "@/lib/tauri";
import { formatBytes } from "@/lib/format";
import type {
  BluetoothBatteryDevice,
  OverlayConfig,
  OverlaySnapshot,
  ThemeMode,
} from "@/types";

function DeviceIcon({
  category,
  className = "w-3 h-3",
}: {
  category: BluetoothBatteryDevice["category"];
  className?: string;
}) {
  switch (category) {
    case "mouse":
      return <Mouse className={className} />;
    case "audio":
      return <Headphones className={className} />;
    case "keyboard":
      return <Keyboard className={className} />;
    case "gamepad":
      return <Gamepad2 className={className} />;
    case "system":
      return <Battery className={className} />;
    default:
      return <Bluetooth className={className} />;
  }
}

export function OverlayCard({
  config,
  snapshot,
  expanded,
  interactive = true,
  onHoverChange,
  onMediaAction,
  onHide,
}: {
  config: OverlayConfig;
  snapshot: OverlaySnapshot | null;
  expanded: boolean;
  interactive?: boolean;
  onHoverChange?: (hovering: boolean) => void;
  onMediaAction?: (action: "play_pause" | "next" | "prev") => void;
  onHide?: () => void;
}) {
  const opacityFrac = Math.max(0.6, Math.min(1, config.opacity / 100));
  const isExpanded = expanded && config.hoverExpand && !config.clickThrough;
  const firstDev = snapshot?.devices?.[0] ?? null;
  const media = snapshot?.nowPlaying ?? null;
  const hasMedia = config.showMedia && !!media?.active;

  // === 1. EDGE DOCK (COLLAPSED ULTRA-SLIM HANDLE) ===
  if (config.style === "edge_dock" && !isExpanded) {
    const isLeft = config.edgeSide === "left";
    return (
      <div
        onMouseEnter={() => onHoverChange?.(true)}
        onMouseLeave={() => onHoverChange?.(false)}
        className={`h-[72px] w-[12px] flex items-center justify-center cursor-pointer transition-all border ${
          isLeft ? "rounded-r-full border-l-0" : "rounded-l-full border-r-0"
        }`}
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-strong)",
          opacity: opacityFrac,
        }}
      >
        <div
          className="w-[3px] h-7 rounded-full"
          style={{
            backgroundColor:
              (snapshot?.recentAlertCount ?? 0) > 0 ? "var(--danger)" : "var(--accent)",
          }}
        />
      </div>
    );
  }

  // === 2. COLLAPSED DYNAMIC ISLAND OR MINI PILL (ZERO BRANDING, ZERO HEADER, RAZOR-THIN) ===
  if (!isExpanded) {
    const isIsland = config.style === "dynamic_island";
    return (
      <div
        onMouseEnter={() => onHoverChange?.(true)}
        onMouseLeave={() => onHoverChange?.(false)}
        className="h-[30px] px-3 rounded-full border flex items-center justify-center gap-2.5 select-none transition-all"
        style={{
          backgroundColor: isIsland ? "#111215" : "var(--bg-surface)",
          borderColor: isIsland ? "rgba(255,255,255,0.12)" : "var(--border-strong)",
          color: isIsland ? "#F3F4F6" : "var(--text-primary)",
          opacity: opacityFrac,
          maxWidth: isIsland ? 224 : 252,
        }}
      >
        {config.showShield && (
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{
              backgroundColor:
                (snapshot?.recentAlertCount ?? 0) > 0
                  ? "#FB7185"
                  : snapshot?.shieldActive
                    ? "#34D399"
                    : "#64748B",
            }}
          />
        )}

        {config.showSystem && (
          <span className="inline-flex items-center gap-2 text-[11px] font-mono tabular-nums shrink-0">
            <span className="inline-flex items-center gap-1">
              <Cpu className="w-3 h-3" style={{ color: isIsland ? "#60A5FA" : "var(--accent)" }} />
              {(snapshot?.cpuUsage ?? 0).toFixed(0)}%
            </span>
            <span className="opacity-35">·</span>
            <span className="inline-flex items-center gap-1">
              <MemoryStick className="w-3 h-3 opacity-70" />
              {(snapshot?.ramUsagePercent ?? 0).toFixed(0)}%
            </span>
          </span>
        )}

        {!config.showSystem && hasMedia && media && (
          <span className="inline-flex items-center gap-1.5 text-[11px] min-w-0">
            <Music className="w-3 h-3 shrink-0" style={{ color: isIsland ? "#60A5FA" : "var(--accent)" }} />
            <span className="truncate font-medium">{media.title}</span>
          </span>
        )}

        {config.showBluetooth && firstDev && (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums shrink-0">
            <DeviceIcon category={firstDev.category} className="w-3 h-3 opacity-75" />
            <span
              style={{
                color: firstDev.batteryPercent <= 20 ? "#FB7185" : undefined,
              }}
            >
              {firstDev.batteryPercent}%
            </span>
          </span>
        )}

        {config.showSystem && hasMedia && !firstDev && media && (
          <span className="inline-flex items-center gap-1 text-[10.5px] min-w-0">
            <Music className="w-2.5 h-2.5 shrink-0" style={{ color: isIsland ? "#60A5FA" : "var(--accent)" }} />
            <span className="truncate opacity-85">{media.title}</span>
          </span>
        )}
      </div>
    );
  }

  // === 3. EXPANDED HOVER PANEL (CLEAN DATA ONLY — NO LOGO / NO ADS / NO HEADER) ===
  const isIsland = config.style === "dynamic_island";
  const panelBg = isIsland ? "#121317" : "var(--bg-surface)";
  const panelBorder = isIsland ? "rgba(255,255,255,0.12)" : "var(--border-strong)";
  const panelText = isIsland ? "#F3F4F6" : "var(--text-primary)";
  const panelMuted = isIsland ? "#9CA3AF" : "var(--text-secondary)";
  const dividerColor = isIsland ? "rgba(255,255,255,0.08)" : "var(--border-hairline)";

  return (
    <div
      onMouseEnter={() => onHoverChange?.(true)}
      onMouseLeave={() => onHoverChange?.(false)}
      className="rounded-2xl border p-3 space-y-2.5 select-none transition-all"
      style={{
        backgroundColor: panelBg,
        borderColor: panelBorder,
        color: panelText,
        opacity: opacityFrac,
        width: config.style === "edge_dock" ? 268 : 304,
      }}
    >
      {/* Row 1: Compact System + Network + Shield dot + Subtle Hide Hatch */}
      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
        <div className="flex items-center gap-2.5">
          {config.showSystem && (
            <>
              <span className="inline-flex items-center gap-1 font-semibold">
                <Cpu className="w-3.5 h-3.5" style={{ color: isIsland ? "#60A5FA" : "var(--accent)" }} />
                {(snapshot?.cpuUsage ?? 0).toFixed(0)}%
              </span>
              <span className="inline-flex items-center gap-1 font-semibold">
                <MemoryStick className="w-3.5 h-3.5" style={{ color: panelMuted }} />
                {(snapshot?.ramUsagePercent ?? 0).toFixed(0)}%
              </span>
            </>
          )}
          {config.showShield && (
            <span
              className="inline-flex items-center gap-1 text-[10px]"
              style={{
                color: (snapshot?.recentAlertCount ?? 0) > 0 ? "#FB7185" : "#34D399",
              }}
            >
              {(snapshot?.recentAlertCount ?? 0) > 0 ? (
                <ShieldAlert className="w-3 h-3" />
              ) : (
                <ShieldCheck className="w-3 h-3" />
              )}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {config.showNetwork && (
            <div className="flex items-center gap-2 text-[10.5px]" style={{ color: panelMuted }}>
              <span className="inline-flex items-center gap-0.5">
                <ArrowDown className="w-3 h-3" style={{ color: isIsland ? "#60A5FA" : "var(--accent)" }} />
                {formatBytes(snapshot?.netRxBytesSec ?? 0, 0)}/s
              </span>
              <span className="inline-flex items-center gap-0.5">
                <ArrowUp className="w-3 h-3" />
                {formatBytes(snapshot?.netTxBytesSec ?? 0, 0)}/s
              </span>
            </div>
          )}

          {interactive && !config.clickThrough && onHide && (
            <button
              onClick={onHide}
              title="Overlay'i Gizle / Hide Overlay"
              className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-white/10 transition cursor-pointer opacity-60 hover:opacity-100"
              style={{ color: panelMuted }}
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Bluetooth & Peripheral Batteries */}
      {config.showBluetooth && (snapshot?.devices?.length ?? 0) > 0 && (
        <div className="pt-2 border-t space-y-1.5" style={{ borderColor: dividerColor }}>
          {(snapshot?.devices ?? []).slice(0, 3).map((dev) => (
            <div key={dev.id} className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <span style={{ color: panelMuted }}>
                  <DeviceIcon category={dev.category} className="w-3 h-3" />
                </span>
                <span className="truncate font-medium">{dev.name}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                <div
                  className="w-9 h-1.5 rounded-full overflow-hidden"
                  style={{
                    backgroundColor: isIsland ? "rgba(255,255,255,0.1)" : "var(--bg-subtle)",
                  }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${dev.batteryPercent}%`,
                      backgroundColor:
                        dev.batteryPercent <= 20
                          ? "#FB7185"
                          : dev.batteryPercent <= 40
                            ? "#FBBF24"
                            : "#34D399",
                    }}
                  />
                </div>
                <span className="w-7 text-right text-[10.5px]" style={{ color: panelMuted }}>
                  {dev.batteryPercent}%
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Row 3: Now Playing Media + Controls */}
      {hasMedia && media && (
        <div
          className="pt-2 border-t flex items-center justify-between gap-2"
          style={{ borderColor: dividerColor }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Music
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: isIsland ? "#60A5FA" : "var(--accent)" }}
            />
            <div className="min-w-0">
              <div className="text-[11.5px] font-semibold truncate leading-tight">
                {media.title}
              </div>
              <div className="text-[10px] truncate" style={{ color: panelMuted }}>
                {media.artist || media.appName}
              </div>
            </div>
          </div>

          {interactive && onMediaAction && (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                onClick={() => onMediaAction("prev")}
                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 transition cursor-pointer"
                style={{ color: panelMuted }}
              >
                <SkipBack className="w-3 h-3" />
              </button>
              <button
                onClick={() => onMediaAction("play_pause")}
                className="w-6 h-6 rounded-md flex items-center justify-center transition cursor-pointer"
                style={{
                  backgroundColor: isIsland ? "#F3F4F6" : "var(--btn-primary-bg)",
                  color: isIsland ? "#111215" : "var(--btn-primary-fg)",
                }}
              >
                {media.isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              </button>
              <button
                onClick={() => onMediaAction("next")}
                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 transition cursor-pointer"
                style={{ color: panelMuted }}
              >
                <SkipForward className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Standalone entry component for the floating transparent Tauri `overlay` window */
export function OverlayHudWindow() {
  const [config, setConfig] = useState<OverlayConfig>({
    enabled: true,
    style: "dynamic_island",
    position: "top-right",
    edgeSide: "right",
    hoverExpand: true,
    layout: "compact",
    clickThrough: false,
    opacity: 94,
    showSystem: true,
    showNetwork: false,
    showBluetooth: true,
    showMedia: true,
    showShield: false,
  });
  const [snapshot, setSnapshot] = useState<OverlaySnapshot | null>(null);
  const [expanded, setExpanded] = useState(false);
  const expandedRef = useRef(false);
  const collapseTimer = useRef<number | null>(null);

  const handleHoverChange = (hovering: boolean) => {
    if (!config.hoverExpand || config.clickThrough) return;
    if (collapseTimer.current) {
      window.clearTimeout(collapseTimer.current);
      collapseTimer.current = null;
    }
    if (hovering) {
      if (!expandedRef.current) {
        expandedRef.current = true;
        setExpanded(true);
        api.setOverlayExpanded(true);
      }
    } else {
      collapseTimer.current = window.setTimeout(() => {
        if (expandedRef.current) {
          expandedRef.current = false;
          setExpanded(false);
          api.setOverlayExpanded(false);
        }
      }, 260);
    }
  };

  useEffect(() => {
    document.documentElement.classList.add("is-overlay");

    const applyTheme = (theme: ThemeMode) => {
      if (theme === "dark") document.documentElement.classList.add("dark");
      else document.documentElement.classList.remove("dark");
    };

    (async () => {
      try {
        const s = await api.getSettings();
        setConfig(s.overlay);
        applyTheme(s.theme);
        setSnapshot(await api.getOverlaySnapshot());
      } catch {
        // Ignore init error
      }
    })();

    const timer = window.setInterval(async () => {
      try {
        setSnapshot(await api.getOverlaySnapshot());
      } catch {
        // Ignore poll error
      }
    }, 2500);

    let unlisten: (() => void) | undefined;
    if (isTauriRuntime()) {
      listen<OverlayConfig>("overlay-config-changed", async (ev) => {
        setConfig(ev.payload);
        expandedRef.current = false;
        setExpanded(false);
        const s = await api.getSettings();
        applyTheme(s.theme);
      }).then((fn) => {
        unlisten = fn;
      });
    }

    return () => {
      window.clearInterval(timer);
      if (collapseTimer.current) window.clearTimeout(collapseTimer.current);
      if (unlisten) unlisten();
    };
  }, []);

  const alignClass =
    config.style === "edge_dock"
      ? config.edgeSide === "left"
        ? "items-center justify-start"
        : "items-center justify-end"
      : config.style === "dynamic_island"
        ? "items-start justify-center"
        : "items-start justify-center";

  return (
    <div className={`w-screen h-screen flex ${alignClass} bg-transparent overflow-hidden p-0.5`}>
      <OverlayCard
        config={config}
        snapshot={snapshot}
        expanded={expanded}
        interactive={!config.clickThrough}
        onHoverChange={handleHoverChange}
        onMediaAction={(action) => {
          api.mediaControl(action);
        }}
        onHide={() => {
          api.hideOverlay();
        }}
      />
    </div>
  );
}
