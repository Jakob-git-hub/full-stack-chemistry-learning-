import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import LessonActivity from "./LessonActivity";

vi.mock("./MoleculeBuilder", () => ({
  default: () => <div data-testid="molecule-builder" />,
}));

describe("LessonActivity", () => {
  it("renders guided steps and completes a tutorial", () => {
    const onComplete = vi.fn();
    render(
      <LessonActivity
        challenge={{
          type: "tutorial",
          question: "Learn the steps",
          steps: [
            { title: "Observe", content: "Identify the reactants." },
            { title: "Apply", content: "Predict the product." },
          ],
        }}
        onComplete={onComplete}
      />
    );

    expect(screen.getByText("Identify the reactants.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tutorial abschließen" }));

    expect(onComplete).toHaveBeenCalledWith(30);
    expect(
      screen.getByRole("button", { name: "Tutorial abgeschlossen" })
    ).toBeDisabled();
  });

  it("checks quiz answers, loses a heart on a wrong answer, and awards completion", async () => {
    const onComplete = vi.fn();
    const onLoseHeart = vi.fn().mockResolvedValue(undefined);
    render(
      <LessonActivity
        challenge={{
          type: "quiz",
          question: "Which formula is water?",
          options: [
            { id: "wrong", text: "CO₂" },
            { id: "right", text: "H₂O" },
          ],
          correct_option_id: "right",
          explanation: "Water contains two hydrogen atoms and one oxygen atom.",
        }}
        onComplete={onComplete}
        onLoseHeart={onLoseHeart}
      />
    );

    fireEvent.click(screen.getByRole("radio", { name: "CO₂" }));
    fireEvent.click(screen.getByRole("button", { name: "Antwort prüfen" }));
    expect(await screen.findByRole("status")).toHaveTextContent("versuche es erneut");
    expect(onLoseHeart).toHaveBeenCalledOnce();

    // Die falsche Antwort ist markiert und kostet kein zweites Herz.
    expect(screen.getByRole("button", { name: "Antwort prüfen" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "CO₂ falsch" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "H₂O" }));
    expect(screen.getByRole("radio", { name: "CO₂ falsch" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Antwort prüfen" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Water contains");
    expect(onComplete).toHaveBeenCalledWith(30);
  });
});
