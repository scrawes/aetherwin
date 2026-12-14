import {
  LayoutGrid,
  Gauge,
  Sparkles,
  Cpu,
  SlidersHorizontal,
  Wifi,
  Rocket,
  Bot,
  Flame,
  Leaf,
  Scale,
} from "lucide-react";
import type { NavSection, PerformanceMode } from "@/types";
import type { Lang } from "@/lib/i18n";
import { dict } from "@/lib/i18n";

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  lang: Lang;
  mode: PerformanceMode;
  osVersion: string;
}

const navGroups: { labelTr: string; labelEn: string; items: { id: NavSection; icon: typeof LayoutGrid }[] }[] = [
  {
    labelTr: "Sistem",
    labelEn: "System",
    items: [
      { id: "overview", icon: LayoutGrid },
      { id: "performance", icon: Gauge },
      { id: "cleaner", icon: Sparkles },
      { id: "processes", icon: Cpu },
    ],
  },
  {
    labelTr: "Yapılandırma",
    labelEn: "Configure",
    items: [
      { id: "tweaks", icon: SlidersHorizontal },
      { id: "maintenance", icon: Wifi },
      { id: "startup", icon: Rocket },
      { id: "coordinator", icon: Bot },
    ],
  },
];

export function Sidebar({ active, onSelect, lang, mode, osVersion }: SidebarProps) {
  const t = dict[lang];

  const modeMeta = {
    performance: {
      icon: Flame,
      label: lang === "tr" ? "Performans Modu" : "Performance Mode",
      dot: "var(--warn)",
    },
    eco: {
      icon: Leaf,
      label: lang === "tr" ? "Eco Verimlilik" : "Eco Efficiency",
      dot: "var(--ok)",
    },
    balanced: {
      icon: Scale,
      label: lang === "tr" ? "Dengeli Profil" : "Balanced Profile",
      dot: "var(--accent)",
    },
  }[mode];

  const ModeIcon = modeMeta.icon;

  return (
    <aside
      className="w-56 shrink-0 border-r flex flex-col justify-between p-3 select-none"
      style={{
        backgroundColor: "var(--bg-sidebar)",
        borderColor: "var(--border-hairline)",
      }}
    >
      <div className="space-y-5">
        {navGroups.map((group) => (
          <div key={group.labelEn} className="space-y-1">
            <div
              className="px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {lang === "tr" ? group.labelTr : group.labelEn}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelect(item.id)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition cursor-pointer"
                  style={
                    isActive
                      ? {
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text-primary)",
                          boxShadow: "var(--card-shadow)",
                          border: "1px solid var(--border-hairline)",
                        }
                      : {
                          backgroundColor: "transparent",
                          color: "var(--text-secondary)",
                          border: "1px solid transparent",
                        }
                  }
                >
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={{ color: isActive ? "var(--accent)" : "var(--text-muted)" }}
                  />
                  <span className="truncate">{t.nav[item.id]}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Bottom Serene Status Card */}
      <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: "var(--border-hairline)" }}>
        <button
          onClick={() => onSelect("performance")}
          className="w-full text-left p-3 rounded-xl border transition cursor-pointer surface-card-interactive"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold min-w-0">
              <ModeIcon className="w-3.5 h-3.5 shrink-0" style={{ color: modeMeta.dot }} />
              <span className="truncate" style={{ color: "var(--text-primary)" }}>
                {modeMeta.label}
              </span>
            </div>
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: modeMeta.dot }}
            />
          </div>
          <p
            className="text-[11px] mt-1 truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {osVersion || "Windows 11"}
          </p>
        </button>

        <div
          className="px-1.5 flex items-center justify-between text-[10.5px]"
          style={{ color: "var(--text-muted)" }}
        >
          <span>MIT Open Source</span>
          <span className="font-mono">Rust · Win32</span>
        </div>
      </div>
    </aside>
  );
}
