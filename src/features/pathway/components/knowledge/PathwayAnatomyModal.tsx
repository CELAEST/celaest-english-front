import React, { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { AppModal } from "../../../../design-system/components/Modal/AppModal";
import {
  CEFR_LEVEL_GUIDES,
  normalizeCefrGuideLevel,
  type CefrGuideLevelCode,
} from "../../data/cefrLevelGuideData";
import { SpeechSynthesisService } from "../../../conversation/services/speechSynthesisService";
import { PhoneticAudioService } from "../../services/PhoneticAudioService";
import { AnatomyBlocksSubView } from "./AnatomyBlocksSubView";
import { GuideHeaderTitle, GuideSection } from "./GuideHeaderTitle";
import { LevelGuideToolbar, type StructureSubView } from "./LevelGuideToolbar";
import { LevelMasteryGuideView } from "./LevelMasteryGuideView";
import { PhoneticsGuideView } from "./PhoneticsGuideView";

export interface PathwayAnatomyModalProps {
  isOpen: boolean;
  onClose: () => void;
  cefrLevel?: string | undefined;
  initialPillarId?: string | undefined;
  initialSection?: GuideSection | undefined;
}

export const PathwayAnatomyModal: React.FC<PathwayAnatomyModalProps> = ({
  isOpen,
  onClose,
  cefrLevel = "A1",
  initialPillarId,
  initialSection = "structure",
}) => {
  const studentLevel = normalizeCefrGuideLevel(cefrLevel);
  const [overrideSection, setOverrideSection] = useState<GuideSection | null>(null);
  const [overrideLevel, setOverrideLevel] = useState<CefrGuideLevelCode | null>(null);
  const [subView, setSubView] = useState<StructureSubView>(initialPillarId ? "blocks" : "level");
  const [activePillarId, setActivePillarId] = useState(initialPillarId || "subjects");
  const [isIndexOpen, setIsIndexOpen] = useState(false);
  const [speakingText, setSpeakingText] = useState<string | null>(null);

  const section = overrideSection ?? initialSection;
  const selectedLevel = overrideLevel ?? studentLevel;

  useEffect(() => {
    if (!isOpen) {
      PhoneticAudioService.stopLocalOnly();
      return;
    }
    return SpeechSynthesisService.subscribePlaybackState((playing) => {
      if (!playing) setSpeakingText(null);
    });
  }, [isOpen]);

  useEffect(
    () => () => {
      PhoneticAudioService.stopLocalOnly();
    },
    [],
  );

  const handleSelectSection = (nextSection: GuideSection) => {
    PhoneticAudioService.stopLocalOnly();
    setSpeakingText(null);
    setOverrideSection(nextSection);
  };

  const handleClose = () => {
    PhoneticAudioService.stopLocalOnly();
    setSpeakingText(null);
    setOverrideSection(null);
    setOverrideLevel(null);
    onClose();
  };

  const handlePlayAudio = (text: string) => {
    PhoneticAudioService.stop();
    setSpeakingText(text);
    void SpeechSynthesisService.speak(text, {
      lang: "en",
      voice: "liam",
      preventSyntheticFallback: true,
      onEnd: () => setSpeakingText(null),
      onError: () => setSpeakingText(null),
    });
  };

  const subtitle =
    section === "phonetics"
      ? "Sonidos y articulación nativa explicados como un pro (44 fonemas)"
      : subView === "level"
        ? `Guía práctica ${selectedLevel}: estructuras esenciales, ejemplos con audio y errores a evitar`
        : "Paso a paso, de lo más fácil a lo más completo (14 bloques)";

  return (
    <AppModal
      isOpen={isOpen}
      onClose={handleClose}
      size="lg"
      icon={<BookOpen size={16} className="text-[#A78BFA]" />}
      title={<GuideHeaderTitle activeSection={section} onSelectSection={handleSelectSection} />}
      subtitle={subtitle}
      bodyClassName="space-y-4 px-4 sm:px-6 py-2 overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
    >
      {section === "structure" ? (
        <div key="guide-structure" className="space-y-4 animate-[fadeIn_0.22s_ease-out_both]">
          <LevelGuideToolbar
            selectedLevel={selectedLevel}
            studentLevel={studentLevel}
            subView={subView}
            onSelectLevel={setOverrideLevel}
            onChangeSubView={setSubView}
          />
          {subView === "level" ? (
            <LevelMasteryGuideView
              guide={CEFR_LEVEL_GUIDES[selectedLevel]}
              speakingText={speakingText}
              onPlayAudio={handlePlayAudio}
            />
          ) : (
            <AnatomyBlocksSubView
              activePillarId={activePillarId}
              isIndexOpen={isIndexOpen}
              speakingText={speakingText}
              onToggleIndex={() => setIsIndexOpen((v) => !v)}
              onSelectPillar={(id) => {
                setActivePillarId(id);
                setIsIndexOpen(false);
              }}
              onPlayAudio={handlePlayAudio}
            />
          )}
        </div>
      ) : (
        <PhoneticsGuideView key="guide-phonetics" />
      )}
    </AppModal>
  );
};

export default PathwayAnatomyModal;
