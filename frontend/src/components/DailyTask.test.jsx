import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import DailyTask from "./DailyTask";

const task = {
  lesson: { id: "l1", title: "Gleichgewicht" },
  section: 2,
  challenge: { type: "quiz", question: "Was passiert?", explanation: "Darum.", options: [{ id: "a", text: "Nichts" }, { id: "b", text: "Viel" }], correct_option_id: "b" },
  answer: null,
};

describe("DailyTask", () => {
  it("schickt die gewählte Antwort ab", async () => {
    const onAnswer = vi.fn().mockResolvedValue();
    render(<DailyTask task={task} onAnswer={onAnswer} />);
    expect(screen.queryByText("Darum.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Viel" }));
    fireEvent.click(screen.getByRole("button", { name: "Antwort prüfen" }));
    await vi.waitFor(() => expect(onAnswer).toHaveBeenCalledWith({ lessonId: "l1", section: 2, optionId: "b" }));
  });

  it("behält die Auswahl, wenn das Speichern scheitert", async () => {
    const onAnswer = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue();
    render(<DailyTask task={task} onAnswer={onAnswer} />);
    fireEvent.click(screen.getByRole("radio", { name: "Nichts" }));
    fireEvent.click(screen.getByRole("button", { name: "Antwort prüfen" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("konnte nicht gespeichert werden");
    fireEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));
    await vi.waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
  });

  it("zeigt nach einer falschen Antwort Lösung und Erklärung, ohne zweiten Versuch", () => {
    render(<DailyTask task={{ ...task, answer: { optionId: "a", correct: false, xp: 0 } }} onAnswer={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Richtig ist: Viel");
    expect(screen.getByRole("status")).toHaveTextContent("Darum.");
    screen.getAllByRole("radio").forEach((radio) => expect(radio).toBeDisabled());
    expect(screen.getByRole("radio", { name: /Viel.*richtig/ })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
