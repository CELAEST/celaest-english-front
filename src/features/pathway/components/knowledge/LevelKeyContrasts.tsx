import React from "react";
import { Volume2 } from "lucide-react";
import type { CefrGuideLevelCode, LevelTrapContrast } from "../../data/cefrLevelGuideData";
import { HighlightedSentence } from "./HighlightedSentence";

export interface LevelKeyContrastsProps {
  level: CefrGuideLevelCode;
  contrasts: readonly [LevelTrapContrast, LevelTrapContrast, LevelTrapContrast];
  speakingText: string | null;
  onPlayAudio: (text: string) => void;
}

export const LevelKeyContrasts: React.FC<LevelKeyContrastsProps> = ({
  level,
  contrasts,
  speakingText,
  onPlayAudio,
}) => (
  <div className="pt-3 border-t border-white/[0.07] space-y-2.5 select-none">
    <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-white/45 block">
      Contrastes clave para no fallar en {level}
    </span>

    <div className="divide-y divide-white/[0.05]">
      {contrasts.map((item) => {
        const isSpeaking = speakingText === item.correct;
        return (
          <div key={item.id} className="py-2.5 space-y-1">
            <span className="text-xs font-medium text-white/85 block">{item.title}</span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-5 pt-0.5">
              <p className="text-[12.5px] text-white/40 font-light">
                <span className="text-[#F43F5E] font-mono mr-1.5" aria-label="Incorrecto">
                  ✗
                </span>
                <span className="line-through decoration-[#F43F5E]/60">{item.wrong}</span>
              </p>

              <button
                type="button"
                onClick={() => onPlayAudio(item.correct)}
                className="group text-left inline-flex items-baseline gap-2 cursor-pointer"
                title={item.spanish}
              >
                <span className="text-[#4ADE80] font-mono" aria-label="Correcto">
                  ✓
                </span>
                <HighlightedSentence
                  text={item.correct}
                  highlight={item.highlightToken}
                  className={`text-[13px] font-light transition-colors ${
                    isSpeaking ? "text-[#A78BFA]" : "text-white group-hover:text-[#A78BFA]"
                  }`}
                />
                <Volume2
                  size={12}
                  aria-hidden
                  className={`shrink-0 transition-colors ${
                    isSpeaking ? "text-[#A78BFA] animate-pulse" : "text-white/30 group-hover:text-[#A78BFA]"
                  }`}
                />
              </button>
            </div>

            <p className="text-[11px] text-white/45 font-light leading-relaxed">
              {item.whySpanish}
            </p>
          </div>
        );
      })}
    </div>
  </div>
);
