import React from "react";
import { ENGLISH_ANATOMY_PILLARS } from "../../data/englishAnatomyData";
import { AnatomyIndexList } from "./AnatomyIndexList";
import { AnatomyMissionBanner } from "./AnatomyMissionBanner";
import { AnatomyPillarSection } from "./AnatomyPillarSection";
import { AnatomyProgressHeader } from "./AnatomyProgressHeader";
import { AnatomyRoadmapFooter } from "./AnatomyRoadmapFooter";
import { AnatomyUniversalFormula } from "./AnatomyUniversalFormula";

export interface AnatomyBlocksSubViewProps {
  activePillarId: string;
  isIndexOpen: boolean;
  speakingText: string | null;
  onToggleIndex: () => void;
  onSelectPillar: (pillarId: string) => void;
  onPlayAudio: (text: string) => void;
}

export const AnatomyBlocksSubView: React.FC<AnatomyBlocksSubViewProps> = ({
  activePillarId,
  isIndexOpen,
  speakingText,
  onToggleIndex,
  onSelectPillar,
  onPlayAudio,
}) => {
  const activePillar =
    ENGLISH_ANATOMY_PILLARS.find((p) => p.id === activePillarId) || ENGLISH_ANATOMY_PILLARS[0]!;

  return (
    <div className="space-y-4 animate-[fadeIn_0.2s_ease-out_both]">
      <AnatomyMissionBanner />
      <AnatomyProgressHeader
        activePillar={activePillar}
        isIndexOpen={isIndexOpen}
        onToggleIndex={onToggleIndex}
      />
      {isIndexOpen ? (
        <AnatomyIndexList activePillarId={activePillar.id} onSelectPillar={onSelectPillar} />
      ) : (
        <>
          <AnatomyPillarSection
            key={activePillar.id}
            pillar={activePillar}
            speakingText={speakingText}
            onPlayAudio={onPlayAudio}
          >
            {activePillar.id === "universal_sentence" && (
              <AnatomyUniversalFormula speakingText={speakingText} onPlayAudio={onPlayAudio} />
            )}
          </AnatomyPillarSection>
          <AnatomyRoadmapFooter activePillarId={activePillar.id} onNavigatePillar={onSelectPillar} />
        </>
      )}
    </div>
  );
};
