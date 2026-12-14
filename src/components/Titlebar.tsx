import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Minus,
  ShieldAlert,
  ShieldCheck,
  Square,
  X,
  Sun,
  Moon,
  Search,
} from "lucide-react";
import { isTauriRuntime } from "@/lib/tauri";
import type { Lang } from "@/lib/i18n";
import { dict } from "@/lib/i18n";
import type { ThemeMode } from "@/types";

interface TitlebarProps {
  lang: Lang;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
  isAdmin: boolean;
  onElevate: () => void;
  autoPilotEnabled: boolean;
  minimizeToTray: boolean;
}

export function Titlebar({
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onOpenPalette,
  isAdmin,
  onElevate,
  autoPilotEnabled,
  minimizeToTray,
}: TitlebarProps) {
  const t = dict[lang];

  const handleMinimize = async () => {
    if (isTauriRuntime()) await getCurrentWindow().minimize();
  };
  const handleMaximize = async () => {
    if (isTauriRuntime()) await getCurrentWindow().toggleMaximize();
  };
  const handleClose = async () => {
    if (isTauriRuntime()) await getCurrentWindow().close();
  };

  return (
    <header
      data-tauri-drag-region
      className="h-12 shrink-0 flex items-center justify-between px-4 border-b select-none z-30"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-hairline)",
      }}
    >
      {/* Left Brand Mark (Swiss-Nordic Minimalist Logo) */}
      <div data-tauri-drag-region className="flex items-center gap-3">
        <div className="flex items-center gap-2.5">
          <svg viewBox="0 0 128 128" className="w-6 h-6 shrink-0" fill="none">
            <rect x="4" y="4" width="120" height="120" rx="28" fill="#141517" />
            <rect
              x="5"
              y="5"
              width="118"
              height="118"
              rx="27"
              stroke="#FFFFFF"
              strokeOpacity="0.14"
              strokeWidth="2"
            />
            <path d="M64 26L30 96H44.5L64 54.5L83.5 96H98L64 26Z" fill="#F7F7F5" />
            <circle cx="64" cy="84" r="7.5" fill="#2563EB" />
          </svg>
          <span
            data-tauri-drag-region
            className="font-semibold tracking-tight text-[13.5px]"
            style={{ color: "var(--text-primary)" }}
          >
            AetherWin
          </span>
          <span
            className="text-[10.5px] font-mono px-1.5 py-0.5 rounded-md border"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-hairline)",
              color: "var(--text-muted)",
            }}
          >
            1.2.1
          </span>
        </div>

        {/* Subtle Command Palette Trigger */}
        <button
          onClick={onOpenPalette}
          className="hidden sm:flex items-center gap-2 ml-2 px-2.5 py-1 rounded-lg text-xs border transition cursor-pointer"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-hairline)",
            color: "var(--text-secondary)",
          }}
        >
          <Search className="w-3 h-3" style={{ color: "var(--text-muted)" }} />
          <span>{t.topbar.cmdPlaceholder}</span>
          <kbd
            className="ml-2 text-[10px] font-mono px-1.5 py-0.2 rounded border"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-hairline)",
              color: "var(--text-muted)",
            }}
          >
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Right Status & Native Controls */}
      <div className="flex items-center gap-1.5">
        {/* Auto-Pilot Pill */}
        <div
          className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border"
          style={{
            backgroundColor: autoPilotEnabled ? "var(--ok-soft)" : "var(--bg-subtle)",
            borderColor: "transparent",
            color: autoPilotEnabled ? "var(--ok)" : "var(--text-muted)",
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: autoPilotEnabled ? "var(--ok)" : "var(--text-muted)" }}
          />
          <span>{autoPilotEnabled ? t.topbar.autopilotOn : t.topbar.autopilotOff}</span>
        </div>

        {/* Admin Privilege Pill */}
        {isAdmin ? (
          <div
            className="hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border"
            style={{
              backgroundColor: "var(--bg-subtle)",
              borderColor: "var(--border-hairline)",
              color: "var(--text-secondary)",
            }}
          >
            <ShieldCheck className="w-3 h-3" style={{ color: "var(--accent)" }} />
            <span>{t.topbar.admin}</span>
          </div>
        ) : (
          <button
            onClick={onElevate}
            className="hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition cursor-pointer"
            style={{
              backgroundColor: "var(--warn-soft)",
              color: "var(--warn)",
            }}
            title={t.topbar.elevate}
          >
            <ShieldAlert className="w-3 h-3" />
            <span>{t.topbar.elevate}</span>
          </button>
        )}

        {/* Theme Switch (Alabaster / Obsidian) */}
        <button
          onClick={onToggleTheme}
          title={theme === "light" ? t.topbar.themeDark : t.topbar.themeLight}
          className="w-7 h-7 rounded-lg flex items-center justify-center border transition cursor-pointer"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-hairline)",
            color: "var(--text-secondary)",
          }}
          aria-label="Toggle theme"
        >
          {theme === "light" ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
        </button>

        {/* Language Toggle */}
        <button
          onClick={onToggleLang}
          className="h-7 px-2 rounded-lg text-[11px] font-semibold border transition cursor-pointer"
          style={{
            backgroundColor: "var(--bg-subtle)",
            borderColor: "var(--border-hairline)",
            color: "var(--text-primary)",
          }}
          title="TR / EN"
        >
          {lang.toUpperCase()}
        </button>

        {/* Window Controls */}
        <div
          className="flex items-center ml-1 pl-2 border-l gap-0.5"
          style={{ borderColor: "var(--border-hairline)" }}
        >
          <button
            onClick={handleMinimize}
            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Minimize"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleMaximize}
            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Maximize"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={handleClose}
            title={minimizeToTray ? t.topbar.trayHint : "Close"}
            className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-rose-600 hover:text-white transition cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
