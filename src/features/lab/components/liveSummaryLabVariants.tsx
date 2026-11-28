import React, { useState } from "react";
import { ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Sparkles, Volume2, X } from "lucide-react";
import { LiveSessionSummary } from "../../live-mentor/types";

export const LAB_SUMMARY_SAMPLE: LiveSessionSummary = {
  strength: "¡Excelente esfuerzo hablando en inglés pese a la confusión!",
  upgrades: [
    {
      said: "I did sometimes homeworks in my university.",
      better: "I sometimes did homework at university.",
      tip: "Uso correcto de 'sometimes' y singular 'homework'.",
    },
    {
      said: "I work yesterday I I have been practice English every day and I I do my dinner.",
      better: "I worked yesterday, practiced English every day, and made dinner.",
      tip: "Verbo pasado 'worked' y forma paralela 'practiced'.",
    },
    {
      said: "I want but I need investigation it.",
      better: "I want to, but I need to investigate it.",
      tip: "Añade 'to' y usa infinitivo 'investigate'.",
    },
  ],
};

export interface SummaryVariantProps {
  summary: LiveSessionSummary;
  playingText: string | null;
  onSpeak: (text: string) => void;
  onDismiss: () => void;
  onRestart: () => void;
}

const SpeakMiniButton: React.FC<{
  active: boolean;
  onClick: () => void;
  variant?: "pill" | "icon";
}> = ({ active, onClick, variant = "icon" }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label="Escuchar pronunciación"
    className={`shrink-0 flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
      variant === "pill"
        ? "h-8 px-3 rounded-full text-[11px] font-medium"
        : "h-9 w-9 rounded-full"
    }`}
    style={{
      background: active ? "var(--accent-violet-500)" : "var(--surface-2)",
      color: "var(--text-primary)",
      border: active ? "1px solid var(--accent-violet-300)" : "1px solid var(--glass-border)",
    }}
  >
    <Volume2 className={`w-3.5 h-3.5 ${active ? "animate-pulse" : ""}`} />
    {variant === "pill" && <span>{active ? "Sonando" : "Escuchar"}</span>}
  </button>
);

/**
 * Propuesta 1: Editorial Diff Sheet — cero cajas pesadas, separadores de 1px y jerarquía limpia
 */
export const SummaryEditorialDiffVariant: React.FC<SummaryVariantProps> = ({
  summary,
  playingText,
  onSpeak,
  onDismiss,
  onRestart,
}) => (
  <div
    className="w-full rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl"
    style={{
      background: "linear-gradient(180deg, rgba(16,15,28,0.96) 0%, rgba(10,10,18,0.98) 100%)",
      border: "1px solid var(--glass-border-hover)",
    }}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-1.5">
        <span
          className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em]"
          style={{ color: "var(--accent-cyan-500)" }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Resumen de tu charla</span>
        </span>
        <p className="text-[13px] leading-snug font-medium" style={{ color: "var(--text-primary)" }}>
          {summary.strength}
        </p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Cerrar resumen"
        className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer hover:bg-white/10"
        style={{ color: "var(--text-tertiary)" }}
      >
        <X className="w-4 h-4" />
      </button>
    </div>

    <div className="divide-y divide-white/[0.07]">
      {summary.upgrades.map((item, idx) => (
        <div key={idx} className="py-3.5 first:pt-1 last:pb-1 space-y-1.5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono" style={{ color: "var(--text-accent)" }}>
                  0{idx + 1}
                </span>
                {item.said && (
                  <span className="text-[11px] line-through truncate" style={{ color: "var(--text-tertiary)" }}>
                    {item.said}
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold leading-snug" style={{ color: "var(--text-primary)" }}>
                {item.better}
              </p>
            </div>
            <SpeakMiniButton active={playingText === item.better} onClick={() => onSpeak(item.better)} />
          </div>
          <p className="text-[11px] pl-6" style={{ color: "var(--text-secondary)" }}>
            {item.tip}
          </p>
        </div>
      ))}
    </div>

    <button
      type="button"
      onClick={onRestart}
      className="w-full h-11 rounded-full text-xs font-semibold tracking-wide flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.98]"
      style={{ background: "#F4F4F6", color: "#0A0A0F" }}
    >
      <span>Seguir conversando</span>
      <ArrowRight className="w-4 h-4" />
    </button>
  </div>
);

/**
 * Propuesta 2: Interactive Focus Deck — 1 mejora enfocada por vez en mobile (cero scroll pesado) + toggle "Ver todas"
 */
export const SummaryFocusDeckVariant: React.FC<SummaryVariantProps> = ({
  summary,
  playingText,
  onSpeak,
  onDismiss,
  onRestart,
}) => {
  const [index, setIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const items = summary.upgrades;
  const active = items[index] ?? items[0];

  return (
    <div
      className="w-full rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl"
      style={{
        background: "var(--surface-1)",
        border: "1px solid var(--glass-border-hover)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-mono uppercase tracking-[0.2em]" style={{ color: "var(--text-accent)" }}>
          Resumen · {items.length} mejoras
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="text-[11px] px-2.5 py-1 rounded-full cursor-pointer"
            style={{ background: "var(--surface-2)", color: "var(--text-secondary)" }}
          >
            {showAll ? "Modo tarjeta" : "Ver todas"}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Cerrar resumen"
            className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer hover:bg-white/10"
            style={{ color: "var(--text-tertiary)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
        {summary.strength}
      </p>

      {showAll ? (
        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="rounded-2xl p-3 flex items-center justify-between gap-2"
              style={{ background: "var(--surface-0)", border: "1px solid var(--glass-border)" }}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  {item.better}
                </p>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                  {item.tip}
                </p>
              </div>
              <SpeakMiniButton active={playingText === item.better} onClick={() => onSpeak(item.better)} />
            </div>
          ))}
        </div>
      ) : (
        active && (
          <div
            className="rounded-2xl p-4 space-y-3"
            style={{ background: "var(--surface-0)", border: "1px solid var(--glass-border)" }}
          >
            {active.said && (
              <p className="text-xs line-through" style={{ color: "var(--text-tertiary)" }}>
                “{active.said}”
              </p>
            )}
            <p className="text-base font-semibold leading-snug" style={{ color: "var(--text-primary)" }}>
              {active.better}
            </p>
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {active.tip}
            </p>
            <div className="pt-1 flex items-center justify-between">
              <SpeakMiniButton
                variant="pill"
                active={playingText === active.better}
                onClick={() => onSpeak(active.better)}
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Anterior"
                  onClick={() => setIndex((i) => (i - 1 + items.length) % items.length)}
                  className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer hover:bg-white/10"
                  style={{ border: "1px solid var(--glass-border)", color: "var(--text-secondary)" }}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-mono px-1.5" style={{ color: "var(--text-tertiary)" }}>
                  {index + 1}/{items.length}
                </span>
                <button
                  type="button"
                  aria-label="Siguiente"
                  onClick={() => setIndex((i) => (i + 1) % items.length)}
                  className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer hover:bg-white/10"
                  style={{ border: "1px solid var(--glass-border)", color: "var(--text-secondary)" }}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )
      )}

      <button
        type="button"
        onClick={onRestart}
        className="w-full h-11 rounded-2xl text-xs font-semibold tracking-wide flex items-center justify-center gap-2 cursor-pointer"
        style={{ background: "var(--gradient-primary)", color: "var(--text-primary)" }}
      >
        <span>Seguir conversando</span>
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
};

/**
 * Propuesta 3: Obsidian Spatial Sheet — estilo iOS native sheet con borde acento izquierdo y badge de logro
 */
export const SummarySpatialDrawerVariant: React.FC<SummaryVariantProps> = ({
  summary,
  playingText,
  onSpeak,
  onDismiss,
  onRestart,
}) => (
  <div
    className="w-full rounded-[28px] p-5 space-y-4 shadow-2xl"
    style={{
      background: "rgba(12, 12, 22, 0.96)",
      border: "1px solid rgba(255,255,255,0.1)",
    }}
  >
    <div className="w-10 h-1 rounded-full mx-auto bg-white/20" />
    <div
      className="rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5"
      style={{ background: "rgba(16, 185, 129, 0.1)", border: "1px solid rgba(16, 185, 129, 0.25)" }}
    >
      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
      <p className="text-xs leading-snug text-emerald-100">{summary.strength}</p>
    </div>

    <div className="space-y-2.5">
      {summary.upgrades.map((item, idx) => (
        <div
          key={idx}
          className="pl-3.5 py-1 flex items-center justify-between gap-3"
          style={{ borderLeft: "2px solid var(--accent-violet-500)" }}
        >
          <div className="space-y-0.5 min-w-0">
            {item.said && (
              <p className="text-[11px] line-through truncate" style={{ color: "var(--text-tertiary)" }}>
                {item.said}
              </p>
            )}
            <p className="text-xs sm:text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              {item.better}
            </p>
            <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
              {item.tip}
            </p>
          </div>
          <SpeakMiniButton active={playingText === item.better} onClick={() => onSpeak(item.better)} />
        </div>
      ))}
    </div>

    <div className="grid grid-cols-5 gap-2 pt-1">
      <button
        type="button"
        onClick={onDismiss}
        className="col-span-2 h-11 rounded-2xl text-xs font-medium cursor-pointer"
        style={{ background: "var(--surface-2)", color: "var(--text-secondary)" }}
      >
        Cerrar
      </button>
      <button
        type="button"
        onClick={onRestart}
        className="col-span-3 h-11 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
        style={{ background: "var(--gradient-primary)", color: "var(--text-primary)" }}
      >
        <span>Seguir</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
);

/**
 * Propuesta 4: Minimalist Conversation Ledger — ultra-aireado, estilo Apple Wallet / Linear
 */
export const SummaryTypographyLedgerVariant: React.FC<SummaryVariantProps> = ({
  summary,
  playingText,
  onSpeak,
  onDismiss,
  onRestart,
}) => (
  <div
    className="w-full rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl"
    style={{
      background: "#090910",
      border: "1px solid rgba(255,255,255,0.09)",
    }}
  >
    <div className="flex items-center justify-between">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.22em]" style={{ color: "var(--text-tertiary)" }}>
          Feedback de Liam
        </p>
        <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
          {summary.strength}
        </p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Cerrar resumen"
        className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer hover:bg-white/10"
        style={{ color: "var(--text-tertiary)" }}
      >
        <X className="w-4 h-4" />
      </button>
    </div>

    <div className="space-y-3">
      {summary.upgrades.map((item, idx) => (
        <div
          key={idx}
          className="rounded-2xl p-3.5 space-y-2"
          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider" style={{ color: "var(--accent-cyan-500)" }}>
              Natural English
            </span>
            <SpeakMiniButton
              variant="pill"
              active={playingText === item.better}
              onClick={() => onSpeak(item.better)}
            />
          </div>
          <p className="text-sm font-semibold leading-snug" style={{ color: "var(--text-primary)" }}>
            {item.better}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]" style={{ color: "var(--text-tertiary)" }}>
            {item.said && <span className="line-through">{item.said}</span>}
            <span>·</span>
            <span style={{ color: "var(--text-secondary)" }}>{item.tip}</span>
          </div>
        </div>
      ))}
    </div>

    <button
      type="button"
      onClick={onRestart}
      className="w-full h-11 rounded-2xl text-xs font-semibold tracking-wide flex items-center justify-center gap-2 cursor-pointer"
      style={{
        background: "linear-gradient(135deg, #22D3EE 0%, #8B5CF6 100%)",
        color: "#07070D",
      }}
    >
      <span>Practicar otro turno</span>
      <ArrowRight className="w-4 h-4" />
    </button>
  </div>
);
