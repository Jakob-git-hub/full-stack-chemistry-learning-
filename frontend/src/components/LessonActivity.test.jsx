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

    fireEvent.click(screen.getByRole("radio", { name: "H₂O" }));
    fireEvent.click(screen.getByRole("button", { name: "Antwort prüfen" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Water contains");
    expect(onComplete).toHaveBeenCalledWith(30);
  });

  it("zeigt für nicht darstellbare Aufgabentypen eine Meldung statt des Baukastens", () => {
    const onComplete = vi.fn();
    render(
      <LessonActivity
        challenge={{ type: "mechanism_step", question: "Pfeile setzen" }}
        onComplete={onComplete}
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent("noch nicht angezeigt werden");
    expect(screen.queryByTestId("molecule-builder")).not.toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("zeigt die Meldung auch ohne Aufgabe", () => {
    render(<LessonActivity challenge={null} />);
    expect(screen.getByRole("status")).toHaveTextContent("noch nicht angezeigt werden");
  });
});
