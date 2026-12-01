import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { motion } from "framer-motion";
import { MemoryHeader } from "./MemoryHeader";
import { MemoryFilterTabs } from "./MemoryFilterTabs";
import { MemoryCardCarousel } from "./MemoryCardCarousel";
import { MemoryEmptyState } from "./MemoryEmptyState";
import { MemoryCompletionView } from "./MemoryCompletionView";
import { VideoOrb } from "../../../design-system/components/Orb/VideoOrb";
import { useMemoryCards } from "../hooks/useMemoryCards";
import { apiMemoryRepository } from "../../../infrastructure/repositories/ApiMemoryRepository";
import { MemoryCard } from "../../../domain/entities/MemoryCard";
import { deduplicateMemoryCards } from "../services/memoryDeduplication";
import { isMemoryCardDueNow } from "../services/memorySrsSchedule";
import { MemorySkeleton } from "./MemorySkeleton";
import { ErrorBoundary } from "../../../shared/components/ErrorBoundary";
import { logger } from "../../../shared/utils/logger";

export interface MemoryViewProps {
  onBackToWorkspace?: (() => void) | undefined;
  onNavigate?: ((route: string) => void) | undefined;
  initialCategory?: string | undefined;
  isActive?: boolean | undefined;
}

const CATEGORIES = ["SPEAKING", "READING", "WRITING"] as const;

export const MemoryView: React.FC<MemoryViewProps> = ({
  onBackToWorkspace,
  onNavigate,
  initialCategory,
  isActive = true,
}) => {
  const getInitialTabIndex = (cat?: string): number => {
    if (!cat) return 0;
    const upper = cat.toUpperCase().trim();
    if (upper === "READING") return 1;
    if (upper === "WRITING") return 2;
    return 0;
  };

  const [manualTab, setManualTab] = useState<number | null>(() =>
    initialCategory ? getInitialTabIndex(initialCategory) : null,
  );
  const [prevInitialCategory, setPrevInitialCategory] = useState(initialCategory);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [reviewedSessionCount, setReviewedSessionCount] = useState(0);
  const [isSessionCompleted, setIsSessionCompleted] = useState(false);
  const [slideDirection, setSlideDirection] = useState<number>(1);
  const [graduatedIds, setGraduatedIds] = useState<Record<string, true>>({});
  const [againOrder, setAgainOrder] = useState<Record<string, number>>({});
  const againSeqRef = useRef(0);
  const reviewingCardRef = useRef<string | null>(null);

  if (initialCategory !== prevInitialCategory) {
    setPrevInitialCategory(initialCategory);
    if (initialCategory) {
      setManualTab(getInitialTabIndex(initialCategory));
      setSelectedIdx(0);
    }
  }

  const { cards = [], isLoading, reviewCard, deleteCard, refetch } = useMemoryCards();

  // Instant zero-reload reactivity: re-fetch cards whenever user returns to or activates Memory tab
  useEffect(() => {
    if (isActive && typeof refetch === "function") {
      void refetch();
    }
  }, [isActive, refetch]);

  // If user explicitly saves a card again in Reading/Speaking/Writing, allow it back into the active deck
  useEffect(() => {
    const onMemoryEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ card?: { id?: string }; action?: string }>).detail;
      if (detail?.action === "created" && detail.card?.id) {
        const createdId = detail.card.id;
        setGraduatedIds((prev) => {
          if (!prev[createdId]) return prev;
          const next = { ...prev };
          delete next[createdId];
          return next;
        });
        setIsSessionCompleted(false);
      }
    };
    window.addEventListener("celaest:memory-updated", onMemoryEvent);
    return () => window.removeEventListener("celaest:memory-updated", onMemoryEvent);
  }, []);

  const normalizeCategory = (cat?: string): string => {
    const upper = (cat || "").toUpperCase().trim();
    if (upper === "SPEAKING" || upper === "INTERVIEW" || upper === "CONVERSATION")
      return "SPEAKING";
    if (upper === "READING") return "READING";
    if (upper === "WRITING") return "WRITING";
    return upper || "SPEAKING";
  };

  const cardList = useMemo(() => {
    const rawCards = Array.isArray(cards) ? cards : [];
    return deduplicateMemoryCards(rawCards).filter(
      (c) => !graduatedIds[c.id] && isMemoryCardDueNow(c),
    );
  }, [cards, graduatedIds]);

  const { speakingCount, readingCount, writingCount } = useMemo(() => {
    let speaking = 0;
    let reading = 0;
    let writing = 0;
    for (const c of cardList) {
      const n = normalizeCategory(c?.category);
      if (n === "SPEAKING") speaking++;
      else if (n === "READING") reading++;
      else if (n === "WRITING") writing++;
    }
    return { speakingCount: speaking, readingCount: reading, writingCount: writing };
  }, [cardList]);

  // Intelligent initial auto-tab derivation without cascading useEffect setState
  const activeTab =
    manualTab !== null
      ? manualTab
      : speakingCount > 0
        ? 0
        : readingCount > 0
          ? 1
          : writingCount > 0
            ? 2
            : 0;

  const currentCategory = CATEGORIES[activeTab] || "SPEAKING";

  // Filter real due cards by category and rotate AGAIN (<1m) cards to the back of the queue
  const filteredCards = useMemo(() => {
    const inCategory = cardList.filter((c) => normalizeCategory(c?.category) === currentCategory);
    return [...inCategory].sort((a, b) => (againOrder[a.id] ?? 0) - (againOrder[b.id] ?? 0));
  }, [cardList, currentCategory, againOrder]);

  const totalCards = filteredCards.length;
  const safeActiveIndex = Math.min(selectedIdx, Math.max(0, totalCards - 1));
  const activeCard: MemoryCard | undefined = filteredCards[safeActiveIndex];

  const hasAnyCardsInOtherTabs = useMemo(
    () =>
      (activeTab !== 0 && speakingCount > 0) ||
      (activeTab !== 1 && readingCount > 0) ||
      (activeTab !== 2 && writingCount > 0),
    [activeTab, speakingCount, readingCount, writingCount],
  );

  // Stable callbacks so memoized children (carousel, flashcard, filter tabs)
  // don't re-render on unrelated parent state changes (e.g. flip, hover).
  const onFlip = useCallback(() => setIsFlipped((prev) => !prev), []);
  const onBookmark = useCallback(
    (cardId: string) => apiMemoryRepository.toggleBookmark(cardId),
    [],
  );

  // Contextual routing: Speaking -> interview, Reading -> reading, Writing -> writing
  const handleStartPractice = useCallback(() => {
    if (onNavigate) {
      if (currentCategory === "SPEAKING") {
        onNavigate("interview");
      } else if (currentCategory === "READING") {
        onNavigate("reading");
      } else if (currentCategory === "WRITING") {
        onNavigate("writing");
      } else {
        onNavigate("interview");
      }
      return;
    }
    onBackToWorkspace?.();
  }, [currentCategory, onNavigate, onBackToWorkspace]);

  const handleTabSwitch = useCallback((idx: number) => {
    setManualTab(idx);
    setSelectedIdx(0);
    setSlideDirection(1);
    setIsFlipped(false);
    setIsSessionCompleted(false);
  }, []);

  const handleSwitchToAvailableCategory = useCallback(() => {
    if (readingCount > 0) handleTabSwitch(1);
    else if (writingCount > 0) handleTabSwitch(2);
    else if (speakingCount > 0) handleTabSwitch(0);
  }, [readingCount, writingCount, speakingCount, handleTabSwitch]);

  const handleNextCard = useCallback(() => {
    if (totalCards === 0) return;
    setSlideDirection(1);
    setIsFlipped(false);
    setSelectedIdx((prev) => (prev + 1) % totalCards);
  }, [totalCards]);

  const handlePrevCard = useCallback(() => {
    if (totalCards === 0) return;
    setSlideDirection(-1);
    setIsFlipped(false);
    setSelectedIdx((prev) => (prev - 1 + totalCards) % totalCards);
  }, [totalCards]);

  const handleSelectCard = useCallback(
    (idx: number) => {
      if (idx === selectedIdx || idx < 0 || idx >= totalCards) return;
      setSlideDirection(idx > selectedIdx ? 1 : -1);
      setIsFlipped(false);
      setSelectedIdx(idx);
    },
    [selectedIdx, totalCards],
  );

  const handleReviewScore = useCallback(
    async (score: number) => {
      if (!activeCard || reviewingCardRef.current === activeCard.id) return;
      const targetId = activeCard.id;
      reviewingCardRef.current = targetId;
      setManualTab(activeTab);

      const staysInSession = score <= 1; // AGAIN (<1m) repeats at end of active deck; HARD/GOOD/EASY graduate
      setSlideDirection(1);
      setIsFlipped(false);

      if (staysInSession) {
        againSeqRef.current += 1;
        const seq = againSeqRef.current;
        setAgainOrder((prev) => ({ ...prev, [targetId]: seq }));
        if (totalCards > 1 && safeActiveIndex >= totalCards - 1) {
          setSelectedIdx(0);
        } else {
          setSelectedIdx(safeActiveIndex);
        }
      } else {
        const remainingAfter = totalCards - 1;
        setGraduatedIds((prev) => ({ ...prev, [targetId]: true }));
        setReviewedSessionCount((prev) => prev + 1);

        if (remainingAfter <= 0) {
          setIsSessionCompleted(true);
          setSelectedIdx(0);
        } else if (safeActiveIndex >= remainingAfter) {
          setSelectedIdx(0);
        } else {
          setSelectedIdx(safeActiveIndex);
        }
      }

      try {
        await reviewCard(targetId, score);
      } catch (err) {
        logger.warn("Failed to update SRS review score:", err);
      } finally {
        if (reviewingCardRef.current === targetId) {
          reviewingCardRef.current = null;
        }
      }
    },
    [activeCard, activeTab, reviewCard, safeActiveIndex, totalCards],
  );

  // Global Keyboard Shortcuts (Space to flip, 1/2/3/4 to rate Again/Hard/Good/Easy, Left/Right to navigate, Esc to exit)
  useEffect(() => {
    if (!isActive) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      if (e.key === "Escape" && onBackToWorkspace) {
        onBackToWorkspace();
      } else if (!isSessionCompleted && totalCards > 0) {
        if (e.key === " " || e.code === "Space") {
          e.preventDefault();
          setIsFlipped((prev) => !prev);
        } else if (e.key === "1") {
          e.preventDefault();
          void handleReviewScore(1);
        } else if (e.key === "2") {
          e.preventDefault();
          void handleReviewScore(2);
        } else if (e.key === "3") {
          e.preventDefault();
          void handleReviewScore(3);
        } else if (e.key === "4") {
          e.preventDefault();
          void handleReviewScore(5);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          handleNextCard();
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          handlePrevCard();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isActive,
    isSessionCompleted,
    totalCards,
    handleReviewScore,
    handleNextCard,
    handlePrevCard,
    onBackToWorkspace,
  ]);

  const handleDeleteCard = useCallback(
    async (cardId: string) => {
      try {
        await deleteCard(cardId);
        setIsFlipped(false);
        if (selectedIdx >= totalCards - 1 && selectedIdx > 0) {
          setSelectedIdx((prev) => prev - 1);
        }
      } catch (err) {
        logger.error("Failed to delete card", err);
      }
    },
    [deleteCard, selectedIdx, totalCards],
  );

  return (
    <div className="relative w-full h-[100dvh] max-h-[100dvh] bg-[#000001] text-white flex flex-col justify-between select-none overflow-hidden p-2.5 xs:p-3 sm:p-5 lg:px-8 pt-1.5 xs:pt-2 sm:pt-4 pb-24 sm:pb-24 lg:pb-5">
      {/* ── Subtle Permanent Ambient Background Illuminations (GPU-optimized for mobile) ── */}
      {/* Violet core glow — center-left, anchors the card area */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[35%] left-[30%] w-[320px] sm:w-[500px] h-[260px] sm:h-[400px] z-0 blur-[36px] sm:blur-[80px]"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(112, 72, 232, 0.12), transparent 70%)",
        }}
      />
      {/* Emerald accent — bottom-right, subtle warmth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[10%] right-[15%] w-[280px] sm:w-[420px] h-[220px] sm:h-[350px] z-0 blur-[36px] sm:blur-[90px]"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(52, 211, 153, 0.07), transparent 70%)",
        }}
      />
      {/* Indigo whisper — top-right, secondary depth layer (hidden on mobile to prevent GPU fill-rate throttling) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-[5%] right-[25%] w-[380px] h-[300px] z-0 hidden sm:block blur-[70px]"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(162, 127, 243, 0.09), transparent 70%)",
        }}
      />
      {/* Warm crimson hint — bottom-left, very faint for tonal richness (hidden on mobile to save GPU cycles) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[20%] left-[10%] w-[300px] h-[250px] z-0 hidden sm:block blur-[80px]"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(248, 113, 113, 0.05), transparent 70%)",
        }}
      />

      {/* Root Background Glowing Memory Sphere — Visible only on sm+ screens to preserve mobile layout */}
      {!isSessionCompleted && (
        <div className="pointer-events-none absolute right-4 sm:right-6 md:right-8 lg:right-12 xl:right-16 top-1 sm:top-2 w-[120px] sm:w-[140px] md:w-[160px] lg:w-[180px] h-[120px] sm:h-[140px] md:h-[160px] lg:h-[180px] z-0 opacity-90 rounded-full overflow-hidden hidden sm:block">
          <VideoOrb
            isActive={isActive}
            className="h-full w-full object-contain scale-110 pointer-events-none mix-blend-screen"
          />
        </div>
      )}

      <motion.main
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="relative mx-auto flex h-full w-full max-w-6xl flex-col justify-between overflow-hidden z-10 min-h-0"
      >
        {/* Header — cuando vacío, muestra “Your Personalized Memory Deck” arriba y deja solo botón abajo */}
        {totalCards === 0 && !isLoading && !isSessionCompleted ? (
          <MemoryHeader
            title="Your Personalized Memory Deck"
            subtitle='Click "Add to Memory" during practice to curate your deck.'
            onBack={onBackToWorkspace}
          />
        ) : (
          <MemoryHeader onBack={onBackToWorkspace} />
        )}

        {/* Category Filter Tabs — Persistent in DOM, never unmounts, kinetic laser line glides seamlessly */}
        <div className="relative z-20 shrink-0 pt-0.5 pb-2 sm:pb-4">
          <MemoryFilterTabs
            activeTab={activeTab}
            speakingCount={speakingCount}
            readingCount={readingCount}
            writingCount={writingCount}
            onTabChange={handleTabSwitch}
          />
        </div>

        {/* Content Deck Area — avoids outer AnimatePresence mode="wait" deadlock with carousel's nested AnimatePresence */}
        <div className="relative flex-1 min-h-0 flex flex-col w-full overflow-visible">
          {isSessionCompleted ? (
            <motion.div
              key="completed"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 min-h-0 flex items-center justify-center"
            >
              <MemoryCompletionView
                reviewedCount={reviewedSessionCount || 1}
                category={currentCategory}
                onRestart={
                  totalCards > 0
                    ? () => {
                        setIsSessionCompleted(false);
                        setSelectedIdx(0);
                        setIsFlipped(false);
                      }
                    : undefined
                }
                onReturnToOverview={() => {
                  setIsSessionCompleted(false);
                  setReviewedSessionCount(0);
                  setSelectedIdx(0);
                  setIsFlipped(false);
                  if (hasAnyCardsInOtherTabs) {
                    handleSwitchToAvailableCategory();
                  }
                }}
              />
            </motion.div>
          ) : isLoading && totalCards === 0 ? (
            <motion.div
              key="loading-skeleton"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flex-1 min-h-0 flex items-center justify-center w-full"
            >
              <MemorySkeleton embedded />
            </motion.div>
          ) : totalCards === 0 ? (
            <motion.div
              key={`empty-${activeTab}`}
              initial={{ opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.99 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex-1 min-h-0 flex flex-col w-full"
            >
              <MemoryEmptyState
                category={currentCategory}
                hasOtherCards={hasAnyCardsInOtherTabs}
                onSwitchCategory={handleSwitchToAvailableCategory}
                onStartPractice={handleStartPractice}
                hideHeader={true}
                isActive={isActive}
              />
            </motion.div>
          ) : (
            <motion.div
              key="deck-container"
              initial={{ opacity: 0, y: 8, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.99 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 min-h-0 flex items-center justify-center my-auto py-2 sm:py-3 pb-2 lg:pb-4 overflow-hidden"
            >
              <ErrorBoundary
                fallback={
                  <div className="flex flex-col items-center justify-center p-6 text-center text-white/60 space-y-2">
                    <p className="text-sm">Reiniciando tarjeta de memoria...</p>
                    <button
                      type="button"
                      onClick={() => setSelectedIdx(0)}
                      className="text-xs text-[#A27FF3] hover:underline cursor-pointer"
                    >
                      Reintentar mazo
                    </button>
                  </div>
                }
              >
                <MemoryCardCarousel
                  cards={filteredCards}
                  activeIndex={safeActiveIndex}
                  isFlipped={isFlipped}
                  onFlip={onFlip}
                  onPrev={handlePrevCard}
                  onNext={handleNextCard}
                  onBookmark={onBookmark}
                  onDelete={handleDeleteCard}
                  onReviewScore={handleReviewScore}
                  direction={slideDirection}
                  onSelectIndex={handleSelectCard}
                />
              </ErrorBoundary>
            </motion.div>
          )}
        </div>
      </motion.main>
    </div>
  );
};
