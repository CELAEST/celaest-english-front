import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryView } from "../MemoryView";
import type { MemoryCard } from "../../../../domain/entities/MemoryCard";

const reviewCardMock = vi.fn().mockImplementation(async (cardId: string, score: number) => ({
  id: cardId,
  score,
}));

const seedCards: MemoryCard[] = [
  {
    id: "card-1",
    category: "SPEAKING",
    userSaid: "I have 25 years",
    betterWay: "I am 25 years old",
    translationSpanish: "Tengo 25 años",
    errorWord: "have",
    correctWord: "am",
    grammarExplanation: "Age uses To Be in English.",
    cefrLevel: "A1",
    intervalDays: 1,
    repetitions: 0,
    easeFactor: 2.5,
  },
  {
    id: "card-2",
    category: "SPEAKING",
    userSaid: "Is important today",
    betterWay: "It is important today",
    translationSpanish: "Es importante hoy",
    errorWord: "Is",
    correctWord: "It is",
    grammarExplanation: "Subject pronoun It is mandatory.",
    cefrLevel: "A1",
    intervalDays: 6,
    repetitions: 1,
    easeFactor: 2.5,
  },
];

vi.mock("../../hooks/useMemoryCards", () => ({
  useMemoryCards: () => ({
    cards: seedCards,
    isLoading: false,
    reviewCard: reviewCardMock,
    deleteCard: vi.fn(),
    refetch: vi.fn(),
  }),
}));

vi.mock("../../../../design-system/components/Orb/VideoOrb", () => ({
  VideoOrb: () => <div data-testid="mock-video-orb" />,
}));

describe("MemoryView & MemoryFlashcard — 4 Rating Buttons (Again, Hard, Good, Easy)", () => {
  it("rotates AGAIN (<1m) to back of queue and permanently graduates EASY (No mostrar)", async () => {
    reviewCardMock.mockClear();
    render(<MemoryView isActive={true} />);

    // Card 1 starts visible
    expect(screen.getAllByText(/Tengo 25 años/i).length).toBeGreaterThan(0);

    // Click AGAIN (<1m) -> Card 1 stays in session at the back, Card 2 appears immediately
    fireEvent.click(screen.getByRole("button", { name: /Again \(<1m\)/i }));
    expect(reviewCardMock).toHaveBeenCalledWith("card-1", 1);
    expect(screen.getAllByText(/Es importante hoy/i).length).toBeGreaterThan(0);

    // Card 2 has repetitions=1 so Good shows dynamic "6d" interval, Easy shows "No mostrar"
    expect(screen.getByRole("button", { name: /Good \(6d\)/i })).toBeDefined();
    const easyBtns = screen.getAllByRole("button", { name: /Easy \(No mostrar\)/i });
    expect(easyBtns.length).toBeGreaterThan(0);

    // Click EASY on Card 2 -> Card 2 is removed permanently, Card 1 (from AGAIN) returns!
    fireEvent.click(easyBtns[easyBtns.length - 1]!);
    expect(reviewCardMock).toHaveBeenCalledWith("card-2", 5);
    expect(screen.getAllByText(/Tengo 25 años/i).length).toBeGreaterThan(0);

    // Now click GOOD on Card 1 -> 0 due cards left -> Session Finished!
    const goodBtns = screen.getAllByRole("button", { name: /Good \(1d\)/i });
    fireEvent.click(goodBtns[goodBtns.length - 1]!);
    expect(reviewCardMock).toHaveBeenCalledWith("card-1", 3);
    expect(await screen.findByText(/Session Finished!/i)).toBeDefined();
  });
});
