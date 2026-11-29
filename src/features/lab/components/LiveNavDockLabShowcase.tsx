import React, { useState } from "react";
import { LayoutGrid, Mic, Sparkles } from "lucide-react";
import {
  DockElevatedCenterOrb,
  DockSculptedCenterNotch,
  DockSplitTwinIslands,
  DockVoiceCapsuleCenter,
  ELEVATED_ORB_ACTIVE_VARIANTS,
  ElevatedOrbActiveStyle,
  LAB_CENTER_LIVE,
  LAB_LEFT_NAV,
  LAB_RIGHT_NAV,
} from "./liveNavDockLabVariants";

const DOCK_PROPOSALS = [
  { id: "orb", label: "A · Orb Elevado Centro", desc: "Medallón flotante elevado para Live al centro, 3 tabs por lado" },
  { id: "islands", label: "B · Islas Gemelas", desc: "2 píldoras laterales separadas dejando el botón Live libre al medio" },
  { id: "notch", label: "C · Núcleo Esculpido", desc: "Dock continuo con foco central violeta y micro-punto indicador" },
  { id: "capsule", label: "D · Cápsula Live", desc: "Barra pill equilibrada con cápsula Live centrada + etiqueta" },
] as const;

type DockProposalId = (typeof DOCK_PROPOSALS)[number]["id"];

export const LiveNavDockLabShowcase: React.FC = () => {
  const [selected, setSelected] = useState<DockProposalId>("orb");
  const [orbActiveStyle, setOrbActiveStyle] = useState<ElevatedOrbActiveStyle>("obsidian_violet");
  const [compareOrbGrid, setCompareOrbGrid] = useState(true);
  const [activeTab, setActiveTab] = useState<string>("live");

  const renderDock = (id: DockProposalId, styleOverride?: ElevatedOrbActiveStyle, scope?: string) => {
    switch (id) {
      case "orb":
        return (
          <DockElevatedCenterOrb
            activeTab={activeTab}
            onSelect={setActiveTab}
            liveActiveStyle={styleOverride ?? orbActiveStyle}
            layoutScope={scope}
          />
        );
      case "islands":
        return <DockSplitTwinIslands activeTab={activeTab} onSelect={setActiveTab} />;
      case "notch":
        return <DockSculptedCenterNotch activeTab={activeTab} onSelect={setActiveTab} />;
      case "capsule":
        return <DockVoiceCapsuleCenter activeTab={activeTab} onSelect={setActiveTab} />;
    }
  };

  const desktopLiveActiveStyle = (): React.CSSProperties => {
    if (activeTab !== "live") return {};
    switch (orbActiveStyle) {
      case "obsidian_violet":
        return {
          background: "radial-gradient(circle at 30% 20%, #8B5CF6 0%, #5B35D5 58%, #221452 100%)",
          boxShadow: "0 0 18px rgba(139,92,246,0.48)",
        };
      case "stealth_rim":
        return {
          background: "#12101F",
          border: "1px solid rgba(34,211,238,0.55)",
          boxShadow: "0 0 16px rgba(139,92,246,0.3)",
        };
      case "smoked_glass":
        return {
          background: "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(28,25,48,0.92) 100%)",
          border: "1px solid rgba(255,255,255,0.24)",
        };
      case "living_halo":
        return {
          background: "#1A1632",
          border: "1px solid rgba(139,92,246,0.75)",
          boxShadow: "0 0 18px rgba(139,92,246,0.38)",
        };
    }
  };

  return (
    <section className="rounded-3xl p-5 sm:p-7 space-y-5 bg-[#090812] border border-white/[0.08]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-semibold text-white">00.B Mobile Dock Central (Live en el Medio) & Sidebar</h2>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-200">
              Dark-Luxury · Zero Blanco Plano
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            4 acabados limpios y dinámicos para el estado <strong className="text-white">prendido</strong> de tu Orb Elevado (sin círculo blanco plano). Toca cualquier ícono para alternar prendido/apagado.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => setActiveTab((prev) => (prev === "live" ? "pathway" : "live"))}
            className="px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer border bg-white/[0.05] border-white/[0.12] text-white hover:bg-white/[0.1]"
          >
            <Sparkles className="w-3.5 h-3.5 text-violet-300" />
            <span>{activeTab === "live" ? "Ver Apagado" : "Ver Prendido"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelected("orb");
              setCompareOrbGrid((v) => !v);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer border ${
              compareOrbGrid && selected === "orb"
                ? "bg-cyan-500/20 border-cyan-400/40 text-cyan-200"
                : "bg-white/[0.03] border-white/[0.08] text-zinc-300"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{compareOrbGrid && selected === "orb" ? "Ver en Teléfono" : "Comparar A1–A4"}</span>
          </button>
        </div>
      </div>

      {/* Selector de estilo de prendido A1-A4 para el Orb Elevado */}
      <div className="space-y-2">
        <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400">
          Acabados Prendido para A · Orb Elevado
        </span>
        <div className="flex flex-wrap gap-2">
          {ELEVATED_ORB_ACTIVE_VARIANTS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                setSelected("orb");
                setOrbActiveStyle(v.id);
                setActiveTab("live");
              }}
              className={`px-3.5 py-2 rounded-xl text-xs cursor-pointer border transition-colors ${
                selected === "orb" && orbActiveStyle === v.id
                  ? "bg-violet-500/25 border-violet-400/60 text-white"
                  : "bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-white"
              }`}
            >
              <span className="font-semibold">{v.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Otros estilos base B/C/D por si quieres alternar */}
      <div className="flex flex-wrap gap-2">
        {DOCK_PROPOSALS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setSelected(p.id);
              if (p.id !== "orb") setCompareOrbGrid(false);
            }}
            className={`px-3 py-1.5 rounded-lg text-[11px] cursor-pointer border transition-colors ${
              selected === p.id
                ? "bg-cyan-500/20 border-cyan-400/50 text-white"
                : "bg-white/[0.02] border-white/[0.06] text-zinc-400 hover:text-white"
            }`}
          >
            <span>{p.label}</span>
          </button>
        ))}
      </div>

      {selected === "orb" && compareOrbGrid ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          {ELEVATED_ORB_ACTIVE_VARIANTS.map((v) => (
            <div
              key={v.id}
              className="rounded-2xl p-4 pt-5 space-y-5 bg-[#05050A] border border-white/[0.06]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-white">{v.label}</p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">{v.desc}</p>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.05] text-zinc-300">
                  {activeTab === "live" ? "Prendido" : "Apagado"}
                </span>
              </div>
              <div className="pt-3">{renderDock("orb", v.id, `cmp-${v.id}`)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row items-center justify-center gap-8 pt-2">
          <div className="w-full max-w-[390px] h-[340px] rounded-[34px] border border-white/[0.12] bg-gradient-to-b from-[#0C1020] via-[#070811] to-[#040409] p-3 flex flex-col justify-between relative overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-3 pt-1 text-[10px] font-mono text-zinc-400">
              <span>9:41</span>
              <span>iOS / Android · {activeTab.toUpperCase()}</span>
            </div>

            <div className="flex flex-col items-center justify-center gap-3 my-auto">
              <div className="w-24 h-24 rounded-full bg-gradient-to-b from-cyan-400/20 to-violet-500/20 border border-white/15 flex items-center justify-center text-white">
                {LAB_CENTER_LIVE.renderIcon(true, 38)}
              </div>
              <div className="h-11 px-6 rounded-full bg-[#F4F4F6] text-[#0A0A0F] text-[11px] font-semibold uppercase tracking-[0.14em] inline-flex items-center gap-2 shadow-lg">
                <Mic className="w-3.5 h-3.5" />
                <span>Iniciar</span>
              </div>
            </div>

            <div className="pb-1">{renderDock(selected, orbActiveStyle, "phone")}</div>
          </div>

          <div className="hidden sm:flex flex-col items-center gap-2 bg-[#06060E] border border-white/[0.08] rounded-2xl p-3">
            <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-400">Desktop</span>
            <div className="flex flex-col items-center gap-1.5">
              {LAB_LEFT_NAV.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer ${
                    activeTab === item.id ? "bg-[#7048e8] text-white" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {item.renderIcon(activeTab === item.id, 18)}
                </button>
              ))}
              <div className="w-7 h-[1px] bg-white/10 my-0.5" />
              <button
                type="button"
                onClick={() => setActiveTab("live")}
                style={desktopLiveActiveStyle()}
                className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-all text-white ${
                  activeTab === "live" ? "" : "bg-[#141320] border border-white/15"
                }`}
              >
                {LAB_CENTER_LIVE.renderIcon(activeTab === "live", 20)}
              </button>
              <div className="w-7 h-[1px] bg-white/10 my-0.5" />
              {LAB_RIGHT_NAV.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer ${
                    activeTab === item.id ? "bg-[#7048e8] text-white" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {item.renderIcon(activeTab === item.id, 18)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
