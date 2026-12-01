import React, { useState } from "react";
import { Volume2 } from "lucide-react";
import type { LevelGuideMode } from "../../data/cefrLevelGuideData";
import { HighlightedSentence } from "./HighlightedSentence";

export interface LevelConjugationMatrixProps {
  modes: readonly [LevelGuideMode, LevelGuideMode, LevelGuideMode];
  speakingText: string | null;
  onPlayAudio: (text: string) => void;
}

export const LevelConjugationMatrix: React.FC<LevelConjugationMatrixProps> = ({
  modes,
  speakingText,
  onPlayAudio,
}) => {
  const [modeIdx, setModeIdx] = useState(0);
  const activeMode = modes[modeIdx] ?? modes[0];

  return (
    <div className="space-y-3 select-none">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
        <div role="tablist" aria-label="Modo gramatical" className="inline-flex items-center gap-1">
          {modes.map((m, idx) => {
            const active = idx === modeIdx;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setModeIdx(idx)}
                className={`min-h-[30px] px-2.5 rounded-lg text-xs font-mono transition-colors cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? "bg-[#A78BFA]/15 text-white border border-[#A78BFA]/35"
                    : "text-white/45 hover:text-white/80 border border-transparent"
                }`}
              >
                <span className={active ? "text-[#C4B5FD]" : "text-white/35"}>{m.badge}</span>
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
        <span className="text-[11px] font-mono text-[#C4B5FD]/85 truncate">
          {activeMode.formulaSummary}
        </span>
      </div>

      <div className="divide-y divide-white/[0.05]">
        {activeMode.rows.map((row) => {
          const isSpeaking = speakingText === row.exampleEnglish;
          return (
            <div
              key={row.id}
              className="py-2.5 grid grid-cols-1 sm:grid-cols-[235px_1fr] gap-1.5 sm:gap-5 items-start group"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-sm font-semibold text-white">{row.subjectLabel}</span>
                  <span className="text-white/25 text-xs">→</span>
                  <span className="font-mono text-xs sm:text-[13px] font-semibold text-[#DDD6FE] px-1.5 py-0.5 rounded bg-[#A78BFA]/12 border border-[#A78BFA]/25">
                    {row.verbForm}
                  </span>
                  {row.shortForm && (
                    <span className="font-mono text-[10.5px] text-emerald-300/85">({row.shortForm})</span>
                  )}
                </div>
                <p className="text-[11.5px] text-white/55 font-light">{row.spanishMeaning}</p>
                <p className="text-[10.5px] text-white/35 font-light">{row.usageTip}</p>
              </div>

              <button
                type="button"
                onClick={() => onPlayAudio(row.exampleEnglish)}
                className="text-left flex flex-col gap-0.5 cursor-pointer pt-0.5"
                title="Escuchar pronunciación nativa"
              >
                <span className="inline-flex items-baseline gap-2">
                  <HighlightedSentence
                    text={`“${row.exampleEnglish}”`}
                    highlight={row.highlightToken}
                    className={`text-[13px] sm:text-[13.5px] font-light transition-colors ${
                      isSpeaking ? "text-[#A78BFA]" : "text-white/90 group-hover:text-white"
                    }`}
                  />
                  <Volume2
                    size={12}
                    aria-hidden
                    className={`shrink-0 transition-colors ${
                      isSpeaking ? "text-[#A78BFA] animate-pulse" : "text-white/30 group-hover:text-[#A78BFA]"
                    }`}
                  />
                </span>
                <span className="text-[11.5px] text-white/45 font-light">{row.exampleSpanish}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
