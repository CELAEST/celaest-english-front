import React from "react";
import { Layers, Sparkles } from "lucide-react";
import {
  CEFR_GUIDE_LEVELS,
  type CefrGuideLevelCode,
} from "../../data/cefrLevelGuideData";

export type StructureSubView = "level" | "blocks";

export interface LevelGuideToolbarProps {
  selectedLevel: CefrGuideLevelCode;
  studentLevel: CefrGuideLevelCode;
  subView: StructureSubView;
  onSelectLevel: (level: CefrGuideLevelCode) => void;
  onChangeSubView: (view: StructureSubView) => void;
}

export const LevelGuideToolbar: React.FC<LevelGuideToolbarProps> = ({
  selectedLevel,
  studentLevel,
  subView,
  onSelectLevel,
  onChangeSubView,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-white/[0.07] select-none">
    <div
      role="tablist"
      aria-label="Nivel de guía"
      className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {CEFR_GUIDE_LEVELS.map((code) => {
        const isSelected = subView === "level" && selectedLevel === code;
        const isCurrent = studentLevel === code;
        return (
          <button
            key={code}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => {
              onSelectLevel(code);
              onChangeSubView("level");
            }}
            className={`relative min-h-[32px] px-2.5 rounded-lg text-xs font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
              isSelected
                ? "bg-white/[0.09] text-white font-semibold border border-white/[0.16]"
                : "text-white/45 hover:text-white/85 border border-transparent hover:bg-white/[0.03]"
            }`}
          >
            <span>{code}</span>
            {isCurrent && (
              <span
                title="Tu nivel actual"
                className="w-1.5 h-1.5 rounded-full bg-[#A78BFA] shrink-0"
              />
            )}
          </button>
        );
      })}
    </div>

    <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.03] border border-white/[0.07]">
      <button
        type="button"
        onClick={() => onChangeSubView("level")}
        className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-mono flex items-center gap-1.5 transition-colors cursor-pointer ${
          subView === "level" ? "bg-white/[0.1] text-white" : "text-white/45 hover:text-white/80"
        }`}
      >
        <Sparkles size={11} className="text-[#A78BFA]" />
        <span>Guía {selectedLevel}</span>
      </button>
      <button
        type="button"
        onClick={() => onChangeSubView("blocks")}
        className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-mono flex items-center gap-1.5 transition-colors cursor-pointer ${
          subView === "blocks" ? "bg-white/[0.1] text-white" : "text-white/45 hover:text-white/80"
        }`}
      >
        <Layers size={11} />
        <span>14 Bloques</span>
      </button>
    </div>
  </div>
);
