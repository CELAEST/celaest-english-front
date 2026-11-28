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
}

const SideNavButton: React.FC<{
  item: DockNavItem;
  active: boolean;
  onSelect: (id: string) => void;
  showDot?: boolean;
}> = ({ item, active, onSelect, showDot = false }) => (
  <button
    type="button"
    onClick={() => onSelect(item.id)}
    aria-label={item.label}
    className={`relative w-10 h-10 rounded-xl flex flex-col items-center justify-center cursor-pointer transition-colors ${
      active ? "text-white bg-white/[0.11]" : "text-zinc-400 hover:text-white"
    }`}
  >
    {item.renderIcon(active, 19)}
    {showDot && active && (
      <span className="w-1 h-1 rounded-full bg-violet-400 mt-0.5" />
    )}
  </button>
);

/**
 * Propuesta A: Elevated Center Orb — medallón central elevado estilo app de voz flagship
 */
export const DockElevatedCenterOrb: React.FC<NavDockVariantProps> = ({ activeTab, onSelect }) => {
  const liveActive = activeTab === "live";
  return (
    <div className="relative w-full max-w-[366px] mx-auto h-[58px] rounded-[22px] bg-[#0B0B13]/95 backdrop-blur-2xl border border-white/[0.1] shadow-[0_14px_40px_rgba(0,0,0,0.85)] px-3 flex items-center justify-between">
      <div className="flex items-center gap-1">
        {LAB_LEFT_NAV.map((item) => (
          <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} />
        ))}
      </div>

      <button
        type="button"
        onClick={() => onSelect("live")}
        aria-label="Live Coach"
        className={`relative -translate-y-3 w-[54px] h-[54px] rounded-full flex items-center justify-center cursor-pointer transition-all duration-200 active:scale-95 ${
          liveActive
            ? "bg-[#F4F4F6] text-[#09090F] shadow-[0_10px_28px_rgba(139,92,246,0.45),0_0_0_4px_rgba(11,11,19,0.95)]"
            : "bg-[#181626] text-white border border-violet-400/40 shadow-[0_10px_24px_rgba(0,0,0,0.75),0_0_0_4px_rgba(11,11,19,0.95)]"
        }`}
      >
        {LAB_CENTER_LIVE.renderIcon(liveActive, 23)}
      </button>

      <div className="flex items-center gap-1">
        {LAB_RIGHT_NAV.map((item) => (
          <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} />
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
          <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} />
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
          <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} />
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
        <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} showDot />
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
        <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} showDot />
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
        <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} />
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
        <SideNavButton key={item.id} item={item} active={activeTab === item.id} onSelect={onSelect} />
      ))}
    </div>
  );
};
