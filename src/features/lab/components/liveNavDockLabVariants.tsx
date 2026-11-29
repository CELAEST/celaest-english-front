import React from "react";
import { motion } from "framer-motion";
import {
  CyberInterviewIcon,
  CyberLiveRobotIcon,
  CyberMemoryIcon,
  CyberPathwayIcon,
  CyberReadingIcon,
  CyberSettingsIcon,
  CyberWritingIcon,
} from "../../workspace/components/WorkspaceSidebar";

export interface DockNavItem {
  id: string;
  label: string;
  renderIcon: (active: boolean, size?: number) => React.ReactNode;
}

export type ElevatedOrbActiveStyle =
  | "obsidian_violet"
  | "stealth_rim"
  | "smoked_glass"
  | "living_halo";

export const ELEVATED_ORB_ACTIVE_VARIANTS: readonly {
  id: ElevatedOrbActiveStyle;
  label: string;
  desc: string;
}[] = [
  {
    id: "obsidian_violet",
    label: "A1 · Obsidian Violet Core",
    desc: "Prendido: esfera obsidiana-violeta · Apagado: anillo Stealth cian/violeta",
  },
  {
    id: "stealth_rim",
    label: "A2 · Stealth Luminous Rim",
    desc: "Núcleo negro mate con anillo luminoso rotando sutilmente y punto cian",
  },
  {
    id: "smoked_glass",
    label: "A3 · Smoked Vision Glass",
    desc: "Cristal ahumado oscuro estilo visionOS con reflejo superior limpio",
  },
  {
    id: "living_halo",
    label: "A4 · Living Halo",
    desc: "Obsidiana profunda con halo vivo respirando suavemente al estar activo",
  },
];

export const LAB_LEFT_NAV: readonly DockNavItem[] = [
  { id: "pathway", label: "Path", renderIcon: (a, s = 19) => <CyberPathwayIcon isActive={a} size={s} /> },
  { id: "memory", label: "Vault", renderIcon: (a, s = 19) => <CyberMemoryIcon isActive={a} size={s} /> },
  { id: "interview", label: "Talk", renderIcon: (a, s = 19) => <CyberInterviewIcon isActive={a} size={s} /> },
];

export const LAB_CENTER_LIVE: DockNavItem = {
  id: "live",
  label: "Live",
  renderIcon: (a, s = 22) => <CyberLiveRobotIcon isActive={a} size={s} />,
};

export const LAB_RIGHT_NAV: readonly DockNavItem[] = [
  { id: "reading", label: "Read", renderIcon: (a, s = 19) => <CyberReadingIcon isActive={a} size={s} /> },
  { id: "writing", label: "Write", renderIcon: (a, s = 19) => <CyberWritingIcon isActive={a} size={s} /> },
  { id: "settings", label: "Setup", renderIcon: (a, s = 19) => <CyberSettingsIcon isActive={a} size={s} /> },
];

export interface NavDockVariantProps {
  activeTab: string;
  onSelect: (id: string) => void;
  liveActiveStyle?: ElevatedOrbActiveStyle | undefined;
  layoutScope?: string | undefined;
}

const SideNavButton: React.FC<{
  item: DockNavItem;
  active: boolean;
  onSelect: (id: string) => void;
  showDot?: boolean | undefined;
  layoutScope?: string | undefined;
}> = ({ item, active, onSelect, showDot = false, layoutScope = "dock" }) => (
  <motion.button
    type="button"
    whileTap={{ scale: 0.91 }}
    onClick={() => onSelect(item.id)}
    aria-label={item.label}
    className={`relative w-10 h-10 rounded-xl flex flex-col items-center justify-center cursor-pointer transition-colors ${
      active ? "text-white" : "text-zinc-400 hover:text-zinc-100"
    }`}
  >
    {active && (
      <motion.span
        layoutId={`${layoutScope}-side-pill`}
        transition={{ type: "spring", stiffness: 420, damping: 30 }}
        className="absolute inset-0 rounded-xl bg-white/[0.11] border border-white/[0.08]"
      />
    )}
    <span className="relative z-10 flex flex-col items-center justify-center">
      {item.renderIcon(active, 19)}
      {showDot && active && <span className="w-1 h-1 rounded-full bg-violet-400 mt-0.5" />}
    </span>
  </motion.button>
);

const ElevatedOrbButton: React.FC<{
  liveActive: boolean;
  styleVariant: ElevatedOrbActiveStyle;
  onSelect: () => void;
}> = ({ liveActive, styleVariant, onSelect }) => {
  const showStealthRim =
    (liveActive && styleVariant === "stealth_rim") ||
    (!liveActive && styleVariant === "obsidian_violet");

  const activeVisualStyle = (): { background: string; border: string; boxShadow: string } => {
    if (!liveActive) {
      if (styleVariant === "obsidian_violet") {
        return {
          background: "radial-gradient(circle at 50% 25%, #1E1B33 0%, #11101C 72%)",
          border: "1px solid rgba(167, 139, 250, 0.35)",
          boxShadow:
            "0 10px 26px rgba(0, 0, 0, 0.88), 0 0 18px rgba(139, 92, 246, 0.22), 0 0 0 4px rgba(11, 11, 19, 0.96)",
        };
      }
      return {
        background: "#141320",
        border: "1px solid rgba(255, 255, 255, 0.12)",
        boxShadow: "0 10px 24px rgba(0, 0, 0, 0.75), 0 0 0 4px rgba(11, 11, 19, 0.96)",
      };
    }
    switch (styleVariant) {
      case "obsidian_violet":
        return {
          background: "radial-gradient(circle at 30% 20%, #8B5CF6 0%, #5B35D5 58%, #221452 100%)",
          border: "1px solid rgba(255, 255, 255, 0.25)",
          boxShadow:
            "0 10px 28px rgba(112, 72, 232, 0.48), inset 0 1px 1px rgba(255, 255, 255, 0.35), 0 0 0 4px rgba(11, 11, 19, 0.96)",
        };
      case "stealth_rim":
        return {
          background: "radial-gradient(circle at 50% 25%, #1E1B33 0%, #11101C 72%)",
          border: "1px solid rgba(167, 139, 250, 0.45)",
          boxShadow:
            "0 10px 26px rgba(0, 0, 0, 0.88), 0 0 22px rgba(139, 92, 246, 0.28), 0 0 0 4px rgba(11, 11, 19, 0.96)",
        };
      case "smoked_glass":
        return {
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(28,25,48,0.92) 48%, rgba(12,11,22,0.98) 100%)",
          border: "1px solid rgba(255, 255, 255, 0.24)",
          boxShadow:
            "0 12px 28px rgba(0, 0, 0, 0.8), inset 0 1px 1px rgba(255, 255, 255, 0.32), 0 0 22px rgba(139, 92, 246, 0.22), 0 0 0 4px rgba(11, 11, 19, 0.96)",
        };
      case "living_halo":
        return {
          background: "radial-gradient(circle at 50% 30%, #241C47 0%, #151226 78%)",
          border: "1px solid rgba(139, 92, 246, 0.72)",
          boxShadow:
            "0 10px 28px rgba(139, 92, 246, 0.36), inset 0 0 14px rgba(139, 92, 246, 0.24), 0 0 0 4px rgba(11, 11, 19, 0.96)",
        };
    }
  };

  return (
    <motion.button
      type="button"
      onClick={onSelect}
      aria-label="Live Coach"
      initial={false}
      animate={{
        y: liveActive ? -13 : -10,
        scale: liveActive ? 1.04 : 1,
      }}
      whileHover={{ scale: liveActive ? 1.07 : 1.04 }}
      whileTap={{ scale: 0.93 }}
      transition={{ type: "spring", stiffness: 420, damping: 24 }}
      style={activeVisualStyle()}
      className="relative w-[54px] h-[54px] rounded-full flex items-center justify-center cursor-pointer text-white"
    >
      {liveActive && styleVariant === "obsidian_violet" && (
        <motion.span
          aria-hidden="true"
          animate={{ opacity: [0.35, 0.65, 0.35], scale: [1, 1.08, 1] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -inset-1 rounded-full bg-violet-500/25 blur-md pointer-events-none"
        />
      )}

      {showStealthRim && (
        <motion.span
          aria-hidden="true"
          animate={{ rotate: 360 }}
          transition={{ duration: 5.5, repeat: Infinity, ease: "linear" }}
          className="absolute -inset-[1.5px] rounded-full pointer-events-none"
          style={{
            background: "conic-gradient(from 0deg, rgba(34,211,238,0.85), rgba(139,92,246,0.75), transparent 55%)",
            WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
            WebkitMaskComposite: "xor",
            maskComposite: "exclude",
            padding: "1.5px",
          }}
        />
      )}

      {liveActive && styleVariant === "smoked_glass" && (
        <span
          aria-hidden="true"
          className="absolute inset-2 rounded-full bg-violet-400/25 blur-sm pointer-events-none"
        />
      )}

      {liveActive && styleVariant === "living_halo" && (
        <motion.span
          aria-hidden="true"
          animate={{ scale: [1, 1.24, 1], opacity: [0.55, 0, 0.55] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: "easeOut" }}
          className="absolute inset-0 rounded-full border border-violet-400/75 pointer-events-none"
        />
      )}

      <span className="relative z-10 flex items-center justify-center">
        {LAB_CENTER_LIVE.renderIcon(liveActive, 23)}
      </span>

      {showStealthRim && (
        <span
          aria-hidden="true"
          className="absolute bottom-[6px] w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22D3EE]"
        />
      )}
    </motion.button>
  );
};

/**
 * Propuesta A: Elevated Center Orb — medallón central elevado estilo app de voz flagship
 */
export const DockElevatedCenterOrb: React.FC<NavDockVariantProps> = ({
  activeTab,
  onSelect,
  liveActiveStyle = "obsidian_violet",
  layoutScope = "orb",
}) => {
  const liveActive = activeTab === "live";
  return (
    <div className="relative w-full max-w-[366px] mx-auto h-[58px] rounded-[22px] bg-[#0B0B13]/95 backdrop-blur-2xl border border-white/[0.1] shadow-[0_14px_40px_rgba(0,0,0,0.85)] px-3 flex items-center justify-between">
      <div className="flex items-center gap-1">
        {LAB_LEFT_NAV.map((item) => (
          <SideNavButton
            key={item.id}
            item={item}
            active={activeTab === item.id}
            onSelect={onSelect}
            layoutScope={layoutScope}
          />
        ))}
      </div>

      <ElevatedOrbButton
        liveActive={liveActive}
        styleVariant={liveActiveStyle}
        onSelect={() => onSelect("live")}
      />

      <div className="flex items-center gap-1">
        {LAB_RIGHT_NAV.map((item) => (
          <SideNavButton
            key={item.id}
            item={item}
            active={activeTab === item.id}
            onSelect={onSelect}
            layoutScope={layoutScope}
          />
        ))}
      </div>
    </div>
  );
};

/**
 * Propuesta B: Split Twin Islands — 2 islas de cristal separando al robot Live en un núcleo propio al centro
 */
export const DockSplitTwinIslands: React.FC<NavDockVariantProps> = ({ activeTab, onSelect }) => {
  const liveActive = activeTab === "live";
  return (
    <div className="w-full max-w-[366px] mx-auto flex items-center justify-between gap-2.5">
      <div className="flex-1 h-[52px] rounded-full bg-[#0C0C15]/92 backdrop-blur-2xl border border-white/[0.09] px-2 flex items-center justify-around shadow-xl">
        {LAB_LEFT_NAV.map((item) => (
          <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} layoutScope="islands" />
        ))}
      </div>

      <motion.button
        type="button"
        whileTap={{ scale: 0.94 }}
        onClick={() => onSelect("live")}
        aria-label="Live Coach"
        className={`w-[56px] h-[56px] shrink-0 rounded-full flex items-center justify-center cursor-pointer transition-all ${
          liveActive
            ? "bg-gradient-to-br from-[#22D3EE] via-[#8B5CF6] to-[#6366F1] text-white shadow-[0_0_26px_rgba(139,92,246,0.55)]"
            : "bg-[#151424] text-zinc-200 border border-white/15 shadow-xl"
        }`}
      >
        {LAB_CENTER_LIVE.renderIcon(liveActive, 23)}
      </motion.button>

      <div className="flex-1 h-[52px] rounded-full bg-[#0C0C15]/92 backdrop-blur-2xl border border-white/[0.09] px-2 flex items-center justify-around shadow-xl">
        {LAB_RIGHT_NAV.map((item) => (
          <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} layoutScope="islands" />
        ))}
      </div>
    </div>
  );
};

/**
 * Propuesta C: Sculpted Center Notch — barra continua obsidiana con foco central esculpido + micro punto activo
 */
export const DockSculptedCenterNotch: React.FC<NavDockVariantProps> = ({ activeTab, onSelect }) => {
  const liveActive = activeTab === "live";
  return (
    <div className="w-full max-w-[366px] mx-auto h-[58px] rounded-[24px] bg-[#090911]/95 backdrop-blur-2xl border border-white/[0.09] px-2.5 flex items-center justify-between shadow-2xl">
      {LAB_LEFT_NAV.map((item) => (
        <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} showDot layoutScope="notch" />
      ))}

      <button
        type="button"
        onClick={() => onSelect("live")}
        aria-label="Live Coach"
        className={`w-12 h-11 rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-all ${
          liveActive
            ? "bg-[#7048e8] text-white shadow-[0_0_20px_rgba(112,72,232,0.55)]"
            : "bg-white/[0.06] text-zinc-200 border border-white/[0.1]"
        }`}
      >
        {LAB_CENTER_LIVE.renderIcon(liveActive, 21)}
      </button>

      {LAB_RIGHT_NAV.map((item) => (
        <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} showDot layoutScope="notch" />
      ))}
    </div>
  );
};

/**
 * Propuesta D: Voice Capsule Center — cápsula horizontal dedicada al centro + equilibrio visual lineal
 */
export const DockVoiceCapsuleCenter: React.FC<NavDockVariantProps> = ({ activeTab, onSelect }) => {
  const liveActive = activeTab === "live";
  return (
    <div className="w-full max-w-[366px] mx-auto h-[56px] rounded-full bg-[#0A0A12]/95 backdrop-blur-2xl border border-white/[0.1] px-2.5 flex items-center justify-between shadow-2xl">
      {LAB_LEFT_NAV.map((item) => (
        <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} layoutScope="capsule" />
      ))}

      <button
        type="button"
        onClick={() => onSelect("live")}
        aria-label="Live Coach"
        className={`px-3.5 h-10 rounded-full flex items-center gap-1.5 cursor-pointer transition-all ${
          liveActive
            ? "bg-[#F4F4F6] text-[#0A0A10] shadow-[0_4px_20px_rgba(255,255,255,0.22)]"
            : "bg-white/[0.08] text-white border border-white/10"
        }`}
      >
        {LAB_CENTER_LIVE.renderIcon(liveActive, 18)}
        <span className="text-[10px] font-semibold tracking-wider uppercase">Live</span>
      </button>

      {LAB_RIGHT_NAV.map((item) => (
        <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} layoutScope="capsule" />
      ))}
    </div>
  );
};
