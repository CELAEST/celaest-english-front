import React from "react";
import type { CefrLevelGuide } from "../../data/cefrLevelGuideData";
import { LevelConjugationMatrix } from "./LevelConjugationMatrix";
import { LevelKeyContrasts } from "./LevelKeyContrasts";

export interface LevelMasteryGuideViewProps {
  guide: CefrLevelGuide;
  speakingText: string | null;
  onPlayAudio: (text: string) => void;
}

export const LevelMasteryGuideView: React.FC<LevelMasteryGuideViewProps> = ({
  guide,
  speakingText,
  onPlayAudio,
}) => (
  <article className="space-y-4 py-0.5 animate-[fadeIn_0.2s_ease-out_both] select-none">
    <header className="space-y-1">
      <span className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#A78BFA] block">
        {guide.eyebrow}
      </span>
      <h3 className="text-lg sm:text-xl font-normal text-white tracking-tight">
        {guide.title}
      </h3>
      <p className="text-xs sm:text-[13px] text-white/70 font-light leading-relaxed">
        {guide.summary}
      </p>
    </header>

    <LevelConjugationMatrix
      key={guide.level}
      modes={guide.modes}
      speakingText={speakingText}
      onPlayAudio={onPlayAudio}
    />

    <LevelKeyContrasts
      level={guide.level}
      contrasts={guide.contrasts}
      speakingText={speakingText}
      onPlayAudio={onPlayAudio}
    />
  </article>
);
