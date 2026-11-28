import React, { useState } from "react";
import { LayoutGrid, Mic } from "lucide-react";
import {
  DockElevatedCenterOrb,
  DockSculptedCenterNotch,
  DockSplitTwinIslands,
  DockVoiceCapsuleCenter,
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
  const [compareAll, setCompareAll] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("live");

  const renderDock = (id: DockProposalId) => {
    switch (id) {
      case "orb":
        return <DockElevatedCenterOrb activeTab={activeTab} onSelect={setActiveTab} />;
      case "islands":
        return <DockSplitTwinIslands activeTab={activeTab} onSelect={setActiveTab} />;
      case "notch":
        return <DockSculptedCenterNotch activeTab={activeTab} onSelect={setActiveTab} />;
      case "capsule":
        return <DockVoiceCapsuleCenter activeTab={activeTab} onSelect={setActiveTab} />;
    }
  };

  return (
    <section className="rounded-3xl p-5 sm:p-7 space-y-5 bg-[#090812] border border-white/[0.08]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-semibold text-white">00.B Mobile Dock Central (Live en el Medio) & Sidebar — 4 Propuestas</h2>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200">
              Mobile-First · Zero Overlap
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Toca los íconos para probar la posición central de Live sobre la pantalla móvil y su equilibrio con el botón INICIAR.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCompareAll((v) => !v)}
          className={`px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer border self-start ${
            compareAll
              ? "bg-cyan-500/20 border-cyan-400/40 text-cyan-200"
              : "bg-white/[0.03] border-white/[0.08] text-zinc-300"
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>{compareAll ? "Ver 1 en teléfono" : "Comparar los 4 Docks"}</span>
        </button>
      </div>

      {!compareAll && (
        <div className="flex flex-wrap gap-2">
          {DOCK_PROPOSALS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelected(p.id)}
              className={`px-3.5 py-2 rounded-xl text-xs cursor-pointer border transition-colors ${
                selected === p.id
                  ? "bg-cyan-500/20 border-cyan-400/50 text-white"
                  : "bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-white"
              }`}
            >
              <span className="font-semibold">{p.label}</span>
            </button>
          ))}
        </div>
      )}

      {compareAll ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          {DOCK_PROPOSALS.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl p-4 space-y-4 bg-[#05050A] border border-white/[0.06]"
            >
              <div>
                <p className="text-xs font-semibold text-white">{p.label}</p>
                <p className="text-[11px] text-zinc-400">{p.desc}</p>
              </div>
              <div className="pt-3">{renderDock(p.id)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row items-center justify-center gap-8 pt-2">
          {/* Simulated 390px mobile stage with bottom clearance */}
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

            <div className="pb-1">{renderDock(selected)}</div>
          </div>

          {/* Matching Desktop Rail Accent Preview */}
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
                className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                  activeTab === "live"
                    ? "bg-[#F4F4F6] text-[#09090F] shadow-[0_0_18px_rgba(139,92,246,0.45)]"
                    : "bg-white/[0.08] text-white border border-violet-400/30"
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
