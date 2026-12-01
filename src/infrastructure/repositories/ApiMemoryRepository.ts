import { IMemoryRepository } from "../../domain/repositories/IMemoryRepository";
import { MemoryCard } from "../../domain/entities/MemoryCard";
import { HttpClient } from "../http/HttpClient";
import { logger } from "../../shared/utils/logger";
import {
  areCardsDuplicate,
  deduplicateMemoryCards,
} from "../../features/memory/services/memoryDeduplication";
import {
  applyClientSrsReview,
  isMemoryCardDueNow,
} from "../../features/memory/services/memorySrsSchedule";

interface SrsLedgerEntry {
  nextReviewAt: string;
  mastered: boolean;
}

type SrsLedger = Record<string, SrsLedgerEntry>;

function getActiveUserId(): string {
  try {
    const token = HttpClient.getAuthToken();
    if (!token) return "anon";
    const parts = token.split(".");
    if (parts.length >= 2) {
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const jsonStr =
        typeof atob === "function"
          ? atob(base64)
          : Buffer.from(base64, "base64").toString("utf-8");
      const payload = JSON.parse(jsonStr);
      return payload.sub || payload.id || payload.user_id || "anon";
    }
  } catch {
    // fallback
  }
  return "anon";
}

function getStorageKey(): string {
  return `lingua_memory_cards_cache_${getActiveUserId()}`;
}

function getLedgerKey(): string {
  return `lingua_memory_srs_ledger_${getActiveUserId()}`;
}

function getSrsLedger(): SrsLedger {
  if (typeof window === "undefined" || !window.localStorage) return {};
  try {
    const raw = localStorage.getItem(getLedgerKey());
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as SrsLedger) : {};
  } catch {
    return {};
  }
}

function updateSrsLedger(cardId: string, entry: SrsLedgerEntry | null): void {
  if (typeof window === "undefined" || !window.localStorage || !cardId) return;
  try {
    const ledger = getSrsLedger();
    if (entry === null) {
      delete ledger[cardId];
    } else {
      ledger[cardId] = entry;
    }
    localStorage.setItem(getLedgerKey(), JSON.stringify(ledger));
  } catch {
    // ignore storage quota errors
  }
}

function reconcileCardWithLedger(card: MemoryCard, ledger: SrsLedger): MemoryCard {
  const entry = ledger[card.id];
  if (!entry) return card;
  if (entry.mastered) {
    return {
      ...card,
      mastered: true,
      nextReviewAt: entry.nextReviewAt,
    };
  }
  const serverDue = card.nextReviewAt ? Date.parse(card.nextReviewAt) : 0;
  const ledgerDue = Date.parse(entry.nextReviewAt);
  if (!Number.isNaN(ledgerDue) && (Number.isNaN(serverDue) || ledgerDue > serverDue)) {
    return {
      ...card,
      mastered: false,
      nextReviewAt: entry.nextReviewAt,
    };
  }
  return card;
}

function getLocalCards(): MemoryCard[] {
  if (typeof window === "undefined" || !window.localStorage) return [];
  try {
    const currentUserId = getActiveUserId();
    const raw = localStorage.getItem(getStorageKey());
    let cards: MemoryCard[] = raw ? JSON.parse(raw) : [];

    // If user is now authenticated, auto-migrate cards created during anonymous onboarding
    if (currentUserId !== "anon") {
      const anonRaw = localStorage.getItem("lingua_memory_cards_cache_anon");
      if (anonRaw) {
        try {
          const anonCards: MemoryCard[] = JSON.parse(anonRaw);
          if (Array.isArray(anonCards) && anonCards.length > 0) {
            const newOrphans = anonCards.filter(
              (anon) => !cards.some((existing) => areCardsDuplicate(existing, anon)),
            );
            if (newOrphans.length > 0) {
              cards = deduplicateMemoryCards([...cards, ...newOrphans]);
              localStorage.setItem(getStorageKey(), JSON.stringify(cards));
            }
            localStorage.removeItem("lingua_memory_cards_cache_anon");
          }
        } catch {
          // ignore parse error
        }
      }
    }

    const deduped = deduplicateMemoryCards(Array.isArray(cards) ? cards : []);
    if (deduped.length !== cards.length) {
      // Self-heal corrupted localStorage automatically
      saveLocalCards(deduped);
    }
    return deduped;
  } catch {
    return [];
  }
}

function saveLocalCards(cards: MemoryCard[]): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const sanitized = deduplicateMemoryCards(Array.isArray(cards) ? cards : []);
    localStorage.setItem(getStorageKey(), JSON.stringify(sanitized));
  } catch {
    // quota exceeded or private mode
  }
}

function notifyMemoryUpdated(
  card?: Partial<MemoryCard>,
  action?: "created" | "reviewed" | "deleted" | "bookmarked",
) {
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(
        new CustomEvent("celaest:memory-updated", {
          detail: { card, action, timestamp: Date.now() },
        }),
      );
    } catch {
      // ignore
    }
  }
}

export class ApiMemoryRepository implements IMemoryRepository {
  async getDueCards(category?: string): Promise<MemoryCard[]> {
    const query = category ? `?category=${encodeURIComponent(category)}` : "";
    const ledger = getSrsLedger();
    try {
      const res = await HttpClient.get<MemoryCard[]>(`/memory/cards${query}`);
      const serverCards = deduplicateMemoryCards(Array.isArray(res) ? res : []).map((c) =>
        reconcileCardWithLedger({ ...c, pendingSync: false }, ledger),
      );

      // Only merge cards created offline (pendingSync / temporary card_* ID), never resurrecting
      // server-synced cards that were already scheduled into the future, mastered, or deleted.
      const localCards = getLocalCards();
      const unSyncedLocal = localCards.filter(
        (local) =>
          (local.pendingSync === true || local.id.startsWith("card_")) &&
          !serverCards.some((srv) => areCardsDuplicate(srv, local)),
      );

      const syncedReplacements: MemoryCard[] = [];
      if (unSyncedLocal.length > 0 && getActiveUserId() !== "anon") {
        for (const pendingCard of unSyncedLocal) {
          try {
            const uploaded = await HttpClient.post<MemoryCard>("/memory/cards", pendingCard);
            syncedReplacements.push({ ...uploaded, pendingSync: false });
          } catch {
            syncedReplacements.push(pendingCard);
          }
        }
      } else {
        syncedReplacements.push(...unSyncedLocal);
      }

      const mergedAll = deduplicateMemoryCards([...serverCards, ...syncedReplacements]).map((c) =>
        reconcileCardWithLedger(c, ledger),
      );
      saveLocalCards(mergedAll);

      const dueOnly = mergedAll.filter((c) => isMemoryCardDueNow(c));
      if (category) {
        return dueOnly.filter(
          (c) => (c.category || "").toUpperCase() === category.toUpperCase(),
        );
      }
      return dueOnly;
    } catch (err) {
      logger.warn("ApiMemoryRepository.getDueCards fallback to local cache", err);
      const dueLocal = getLocalCards()
        .map((c) => reconcileCardWithLedger(c, ledger))
        .filter((c) => isMemoryCardDueNow(c));
      if (category) {
        return dueLocal.filter(
          (c) => (c.category || "").toUpperCase() === category.toUpperCase(),
        );
      }
      return dueLocal;
    }
  }

  async reviewCard(cardId: string, score: number): Promise<MemoryCard> {
    const localCards = getLocalCards();
    const existing = localCards.find((c) => c.id === cardId);
    const baseCard: MemoryCard = existing ?? {
      id: cardId,
      category: "SPEAKING",
      userSaid: "",
      betterWay: "",
      errorWord: "",
      correctWord: "",
      grammarExplanation: "",
      cefrLevel: "B1",
      intervalDays: 1,
      repetitions: 0,
      easeFactor: 2.5,
    };
    const expected = applyClientSrsReview(baseCard, score);

    if (score <= 1) {
      updateSrsLedger(cardId, null);
    } else {
      updateSrsLedger(cardId, {
        nextReviewAt: expected.nextReviewAt ?? new Date().toISOString(),
        mastered: Boolean(expected.mastered),
      });
    }

    try {
      const serverCard = await HttpClient.post<MemoryCard>("/memory/review", { cardId, score });
      const reconciled: MemoryCard = {
        ...serverCard,
        pendingSync: false,
        mastered: Boolean(serverCard.mastered || expected.mastered),
        nextReviewAt:
          score <= 1
            ? expected.nextReviewAt
            : expected.mastered
              ? expected.nextReviewAt
              : serverCard.nextReviewAt && Date.parse(serverCard.nextReviewAt) > Date.now()
                ? serverCard.nextReviewAt
                : expected.nextReviewAt,
      };
      const updatedLocal =
        existing !== undefined
          ? localCards.map((c) => (c.id === cardId ? reconciled : c))
          : [reconciled, ...localCards];
      saveLocalCards(updatedLocal);
      notifyMemoryUpdated(reconciled, "reviewed");
      return reconciled;
    } catch (err) {
      logger.warn("ApiMemoryRepository.reviewCard fallback to local cache", err);
      if (existing) {
        saveLocalCards(localCards.map((c) => (c.id === cardId ? expected : c)));
        notifyMemoryUpdated(expected, "reviewed");
        return expected;
      }
      throw err;
    }
  }

  async createCard(card: Partial<MemoryCard>): Promise<MemoryCard> {
    const fallbackId =
      card.id ||
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `card_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

    const localCard: MemoryCard = {
      id: fallbackId,
      category: card.category || "READING",
      userSaid: card.userSaid || "",
      betterWay: card.betterWay || "",
      translationSpanish: card.translationSpanish || "",
      errorWord: card.errorWord || card.betterWay || "",
      correctWord: card.correctWord || card.betterWay || "",
      grammarExplanation: card.grammarExplanation || "",
      cefrLevel: card.cefrLevel || "B1",
      audioUrl: card.audioUrl,
      bookmarked: false,
      mastered: false,
      pendingSync: true,
      intervalDays: 1,
      repetitions: 0,
      easeFactor: 2.5,
      nextReviewAt: new Date(Date.now() - 60_000).toISOString(),
      createdAt: new Date().toISOString(),
    };

    // If an identical non-mastered card already exists in local storage with a server UUID, reuse it
    const localCards = getLocalCards();
    const ledger = getSrsLedger();
    const existing = localCards
      .map((c) => reconcileCardWithLedger(c, ledger))
      .find((c) => areCardsDuplicate(c, localCard));
    if (existing && existing.id && !existing.id.startsWith("card_") && !existing.mastered) {
      notifyMemoryUpdated(existing, "created");
      return existing;
    }

    try {
      const serverCard = await HttpClient.post<MemoryCard>("/memory/cards", card);
      updateSrsLedger(serverCard.id, null);
      const syncedServerCard: MemoryCard = {
        ...serverCard,
        mastered: false,
        pendingSync: false,
      };
      const currentLocal = getLocalCards();
      const filtered = currentLocal.filter(
        (c) =>
          c.id !== syncedServerCard.id &&
          c.id !== fallbackId &&
          !areCardsDuplicate(c, syncedServerCard),
      );
      saveLocalCards(deduplicateMemoryCards([syncedServerCard, ...filtered]));
      notifyMemoryUpdated(syncedServerCard, "created");
      return syncedServerCard;
    } catch (err) {
      logger.warn("ApiMemoryRepository.createCard failed on server, persisting locally to prevent data loss", err);
      const currentLocal = getLocalCards();
      const filtered = currentLocal.filter(
        (c) => c.id !== fallbackId && !areCardsDuplicate(c, localCard),
      );
      saveLocalCards(deduplicateMemoryCards([localCard, ...filtered]));
      notifyMemoryUpdated(localCard, "created");
      return localCard;
    }
  }

  async toggleBookmark(cardId: string): Promise<{ cardId: string; bookmarked: boolean }> {
    try {
      const res = await HttpClient.post<{ cardId: string; bookmarked: boolean }>(
        `/memory/cards/${cardId}/bookmark`,
      );
      const localCards = getLocalCards();
      const existing = localCards.find((c) => c.id === cardId);
      if (existing) {
        existing.bookmarked = res.bookmarked;
        saveLocalCards(localCards);
        notifyMemoryUpdated(existing, "bookmarked");
      }
      return res;
    } catch {
      const localCards = getLocalCards();
      const existing = localCards.find((c) => c.id === cardId);
      const nextBookmark = existing ? !existing.bookmarked : true;
      if (existing) {
        const updated = { ...existing, bookmarked: nextBookmark };
        saveLocalCards(
          localCards.map((c) => (c.id === cardId ? updated : c)),
        );
        notifyMemoryUpdated(updated, "bookmarked");
      }
      return { cardId, bookmarked: nextBookmark };
    }
  }

  async deleteCard(cardId: string): Promise<{ cardId: string; deleted: boolean }> {
    try {
      await HttpClient.delete<{ cardId: string; deleted: boolean }>(
        `/memory/cards/${cardId}`,
      );
    } catch {
      // ignore
    }
    const localCards = getLocalCards();
    saveLocalCards(localCards.filter((c) => c.id !== cardId));
    updateSrsLedger(cardId, null);
    notifyMemoryUpdated({ id: cardId } as MemoryCard, "deleted");
    return { cardId, deleted: true };
  }
}

export const apiMemoryRepository = new ApiMemoryRepository();

