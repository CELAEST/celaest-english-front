import { MemoryCard } from "../../../domain/entities/MemoryCard";

export const MASTERED_INTERVAL_DAYS = 36500;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/**
 * Determines whether a MemoryCard is currently due for active review.
 * Mastered cards ("Easy / No mostrar") and future-scheduled cards return false.
 */
export function isMemoryCardDueNow(card: MemoryCard, nowMs: number = Date.now()): boolean {
  if (card.mastered === true || (card.intervalDays ?? 0) >= MASTERED_INTERVAL_DAYS) {
    return false;
  }
  if (!card.nextReviewAt) {
    return true;
  }
  const dueMs = Date.parse(card.nextReviewAt);
  if (Number.isNaN(dueMs)) {
    return true;
  }
  return dueMs <= nowMs;
}

/**
 * Formats the next interval shown on the "Good" button based on current card SM-2 state.
 */
export function formatGoodIntervalLabel(card: Pick<MemoryCard, "repetitions" | "intervalDays" | "easeFactor">): string {
  const reps = card.repetitions ?? 0;
  if (reps <= 0) return "1d";
  if (reps === 1) return "6d";
  const baseInterval = Math.max(1, card.intervalDays ?? 6);
  const ef = Math.max(1.3, card.easeFactor ?? 2.5);
  return `${Math.max(1, Math.round(baseInterval * ef))}d`;
}

/**
 * Computes deterministic SM-2 state for all 4 rating buttons:
 * - 1 (Again): <1m — stays due in current session, resets streak
 * - 2 (Hard):  12h — scheduled 12 hours ahead
 * - 3 (Good):  1d -> 6d -> interval * EF
 * - 5 (Easy):  Mastered — never shown again
 */
export function applyClientSrsReview(
  card: MemoryCard,
  score: number,
  nowMs: number = Date.now(),
): MemoryCard {
  const prevInterval = Math.max(1, card.intervalDays ?? 1);
  const prevReps = Math.max(0, card.repetitions ?? 0);
  const prevEf = card.easeFactor && card.easeFactor >= 1.3 ? card.easeFactor : 2.5;

  const q = Math.max(0, Math.min(5, score));
  const nextEf = Math.max(1.3, prevEf + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));

  if (q <= 1) {
    return {
      ...card,
      repetitions: 0,
      intervalDays: 1,
      easeFactor: nextEf,
      mastered: false,
      nextReviewAt: new Date(nowMs - 1000).toISOString(),
    };
  }

  if (q === 2) {
    return {
      ...card,
      repetitions: 0,
      intervalDays: 1,
      easeFactor: nextEf,
      mastered: false,
      nextReviewAt: new Date(nowMs + 12 * HOUR_MS).toISOString(),
    };
  }

  if (q >= 5) {
    return {
      ...card,
      repetitions: prevReps + 1,
      intervalDays: MASTERED_INTERVAL_DAYS,
      easeFactor: nextEf,
      mastered: true,
      nextReviewAt: new Date(nowMs + MASTERED_INTERVAL_DAYS * DAY_MS).toISOString(),
    };
  }

  const nextInterval =
    prevReps === 0
      ? 1
      : prevReps === 1
        ? 6
        : Math.max(1, Math.round(prevInterval * nextEf));

  return {
    ...card,
    repetitions: prevReps + 1,
    intervalDays: nextInterval,
    easeFactor: nextEf,
    mastered: false,
    nextReviewAt: new Date(nowMs + nextInterval * DAY_MS).toISOString(),
  };
}
