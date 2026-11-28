import React, { useState } from "react";
import { Smartphone, Monitor, LayoutGrid } from "lucide-react";
import { BilingualVoicePipeline } from "../../live-mentor/services/bilingualVoicePipeline";
import {
  LAB_SUMMARY_SAMPLE,
  SummaryEditorialDiffVariant,
  SummaryFocusDeckVariant,
  SummarySpatialDrawerVariant,
  SummaryTypographyLedgerVariant,
} from "./liveSummaryLabVariants";

const SUMMARY_PROPOSALS = [
  { id: "editorial", label: "01 Editorial Diff", desc: "Cero cajas pesadas, separadores de 1px y jerarquía clara" },
  { id: "deck", label: "02 Focus Deck (Mobile-First)", desc: "1 mejora enfocada por vez con flechas + toggle Ver todas" },
  { id: "spatial", label: "03 Spatial Sheet", desc: "Estilo iOS sheet con badge de logro y barra lateral violeta" },
  { id: "ledger", label: "04 Minimal Ledger", desc: "Tarjetas ultra-aireadas con botón Escuchar en píldora" },
] as const;

type SummaryProposalId = (typeof SUMMARY_PROPOSALS)[number]["id"];

export const LiveSessionSummaryLabShowcase: React.FC = () => {
  const [selected, setSelected] = useState<SummaryProposalId>("editorial");
  const [compareAll, setCompareAll] = useState(false);
  const [viewport, setViewport] = useState<"mobile" | "desktop">("mobile");
  const [playingText, setPlayingText] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSpeak = (text: string) => {
    setPlayingText(text);
    void BilingualVoicePipeline.speakFluid(text).finally(() => {
      setPlayingText((prev) => (prev === text ? null : prev));
    });
  };

  const renderVariant = (id: SummaryProposalId) => {
    const props = {
      summary: LAB_SUMMARY_SAMPLE,
      playingText,
      onSpeak: handleSpeak,
      onDismiss: () => setStatusMsg("Modal cerrado"),
      onRestart: () => setStatusMsg("Llamada reiniciada con Liam"),
    };
    switch (id) {
      case "editorial":
        return <SummaryEditorialDiffVariant {...props} />;
      case "deck":
        return <SummaryFocusDeckVariant {...props} />;
      case "spatial":
        return <SummarySpatialDrawerVariant {...props} />;
      case "ledger":
        return <SummaryTypographyLedgerVariant {...props} />;
    }
  };

  return (
    <section className="rounded-3xl p-5 sm:p-7 space-y-5 bg-[#090812] border border-white/[0.08]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-semibold text-white">00.A Resumen de tu Charla — 4 Propuestas</h2>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-200">
              Para elegir ganador
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Prueba cómo se ve y suena cada rediseño del modal final tras colgar con Liam.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewport("mobile")}
            className={`px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer border ${
              viewport === "mobile"
                ? "bg-white/15 border-white/25 text-white"
                : "bg-white/[0.03] border-white/[0.08] text-zinc-400"
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>390px</span>
          </button>
          <button
            type="button"
            onClick={() => setViewport("desktop")}
            className={`px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer border ${
              viewport === "desktop"
                ? "bg-white/15 border-white/25 text-white"
                : "bg-white/[0.03] border-white/[0.08] text-zinc-400"
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>Desktop</span>
          </button>
          <button
            type="button"
            onClick={() => setCompareAll((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer border ${
              compareAll
                ? "bg-cyan-500/20 border-cyan-400/40 text-cyan-200"
                : "bg-white/[0.03] border-white/[0.08] text-zinc-300"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{compareAll ? "Ver 1" : "Ver las 4"}</span>
          </button>
        </div>
      </div>

      {!compareAll && (
        <div className="flex flex-wrap gap-2">
          {SUMMARY_PROPOSALS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelected(p.id)}
              className={`px-3.5 py-2 rounded-xl text-xs text-left cursor-pointer border transition-colors ${
                selected === p.id
                  ? "bg-violet-500/20 border-violet-400/50 text-white"
                  : "bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-white"
              }`}
            >
              <span className="font-semibold">{p.label}</span>
            </button>
          ))}
        </div>
      )}

      {statusMsg && (
        <p className="text-[11px] font-mono text-cyan-300">
          Acción probada: {statusMsg}
        </p>
      )}

      {compareAll ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {SUMMARY_PROPOSALS.map((p) => (
            <div key={p.id} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-white">{p.label}</span>
                <span className="text-[11px] text-zinc-400">{p.desc}</span>
              </div>
              <div className="max-w-[390px] mx-auto w-full">{renderVariant(p.id)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex justify-center py-2">
          <div className={viewport === "mobile" ? "w-full max-w-[390px]" : "w-full max-w-[460px]"}>
            {renderVariant(selected)}
          </div>
        </div>
      )}
    </section>
  );
};
