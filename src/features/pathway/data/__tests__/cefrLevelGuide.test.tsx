import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  CEFR_GUIDE_LEVELS,
  CEFR_LEVEL_GUIDES,
} from "../cefrLevelGuideData";
import { PathwayAnatomyModal } from "../../components/knowledge/PathwayAnatomyModal";
import { SpeechSynthesisService } from "../../../conversation/services/speechSynthesisService";

vi.mock("../../../conversation/services/speechSynthesisService", () => ({
  SpeechSynthesisService: {
    speak: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn(),
    subscribePlaybackState: vi.fn(() => () => undefined),
  },
}));

vi.mock("../../services/PhoneticAudioService", () => ({
  PhoneticAudioService: {
    stop: vi.fn(),
    stopLocalOnly: vi.fn(),
  },
}));

describe("CEFR Level Guide — data integrity & adaptive UI", () => {
  it("validates highlight tokens and contrasts across all 6 CEFR levels (A1–C2)", () => {
    for (const code of CEFR_GUIDE_LEVELS) {
      const guide = CEFR_LEVEL_GUIDES[code];
      expect(guide.level).toBe(code);
      expect(guide.modes.length).toBe(3);
      expect(guide.contrasts.length).toBe(3);

      for (const mode of guide.modes) {
        expect(mode.rows.length).toBeGreaterThanOrEqual(2);
        for (const row of mode.rows) {
          expect(
            row.exampleEnglish.toLowerCase(),
            `${code}/${mode.id}/${row.id} highlight mismatch`,
          ).toContain(row.highlightToken.toLowerCase());
        }
      }

      for (const contrast of guide.contrasts) {
        expect(contrast.wrong).not.toBe(contrast.correct);
        expect(
          contrast.correct.toLowerCase(),
          `${code}/${contrast.id} contrast highlight mismatch`,
        ).toContain(contrast.highlightToken.toLowerCase());
      }
    }
  });

  it("opens A1 guide with Pronouns + Verb To Be across Affirmative, Negative, and Question modes", () => {
    render(<PathwayAnatomyModal isOpen={true} onClose={vi.fn()} cefrLevel="A1" />);

    expect(screen.getByText("Pronombres Personales y Verbo To Be")).toBeInTheDocument();
    expect(screen.getByText("He / She")).toBeInTheDocument();
    expect(screen.getByText("(I'm)")).toBeInTheDocument();

    // Switch to Negative
    fireEvent.click(screen.getByRole("tab", { name: /Negativo/i }));
    expect(screen.getByText("am not")).toBeInTheDocument();
    expect(screen.getByText("(I'm not)")).toBeInTheDocument();

    // Switch to Question
    fireEvent.click(screen.getByRole("tab", { name: /Pregunta/i }));
    expect(screen.getByText("+ you ...?")).toBeInTheDocument();

    // Click spoken example triggers native speech synthesis
    fireEvent.click(screen.getByRole("button", { name: /Are you free this afternoon/i }));
    expect(SpeechSynthesisService.speak).toHaveBeenCalledWith(
      "Are you free this afternoon?",
      expect.objectContaining({ lang: "en", voice: "liam" }),
    );
  });

  it("adapts automatically when student is in higher levels (B1 / C1) and switches cleanly to 14 Bloques", () => {
    const { rerender } = render(
      <PathwayAnatomyModal isOpen={true} onClose={vi.fn()} cefrLevel="B1" />,
    );

    expect(
      screen.getByText("Present Perfect (Have / Has), Duración y Condicionales"),
    ).toBeInTheDocument();

    rerender(<PathwayAnatomyModal isOpen={true} onClose={vi.fn()} cefrLevel="C1" />);
    expect(
      screen.getByText("Inversión Enfática, Oraciones Hendidas y Diplomacia"),
    ).toBeInTheDocument();

    // Switch to 14 Bloques view
    fireEvent.click(screen.getByRole("button", { name: /14 Bloques/i }));
    expect(screen.getByText(/Sujetos & Pronombres Personales/i)).toBeInTheDocument();
  });
});
