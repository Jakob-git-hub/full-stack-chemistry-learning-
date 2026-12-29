import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ImportForm from "./ImportForm";
import { fetchImportPrompt, importLesson } from "../../services/lessonGenerator";
import { CURRICULUM } from "../../data/curriculum";
import { ACTIVITIES } from "./GenerateForm";

vi.mock("../../services/lessonGenerator", () => ({
  fetchImportPrompt: vi.fn(),
  importLesson: vi.fn(),
}));

const PROMPT = "Erzeuge eine Lektion als JSON.";
const preset = CURRICULUM.find((topic) => topic.id === "o-sn");

describe("ImportForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "test-project");
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue() } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("fetches the prompt for the entered topic and copies it to the clipboard", async () => {
    fetchImportPrompt.mockResolvedValue(PROMPT);
    render(<ImportForm onCreated={vi.fn()} />);

    fireEvent.change(screen.getByPlaceholderText("z. B. Nukleophile Substitution"), {
      target: { value: "  SN2  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Prompt kopieren" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Prompt kopiert. Füge ihn in dein LLM ein."
    );
    expect(fetchImportPrompt).toHaveBeenCalledWith(
      expect.objectContaining({ topic: "SN2", difficulty: "medium", lessonType: "molecule_builder" })
    );
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(PROMPT);
  });

  it("shows the prompt in a readonly field when the clipboard is unavailable", async () => {
    fetchImportPrompt.mockResolvedValue(PROMPT);
    navigator.clipboard.writeText.mockRejectedValue(new Error("denied"));
    render(<ImportForm onCreated={vi.fn()} />);

    fireEvent.change(screen.getByPlaceholderText("z. B. Nukleophile Substitution"), {
      target: { value: "SN2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Prompt kopieren" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Kopieren hat nicht geklappt – markiere den Prompt und kopiere ihn selbst."
    );
    expect(screen.getByLabelText("Prompt")).toHaveValue(PROMPT);
    expect(screen.getByLabelText("Prompt")).toHaveAttribute("readonly");
  });

  it("asks for a topic before fetching a prompt", async () => {
    render(<ImportForm onCreated={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Prompt kopieren" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Bitte gib ein Thema ein.");
    expect(fetchImportPrompt).not.toHaveBeenCalled();
  });

  it("hints when the JSON field is blank and sends no request", async () => {
    render(<ImportForm onCreated={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Als Entwurf speichern" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Bitte füge zuerst das JSON ein."
    );
    expect(importLesson).not.toHaveBeenCalled();
  });

  it("shows a multi-line backend error and keeps the pasted JSON", async () => {
    importLesson.mockRejectedValue(
      new Error("Aufgabe, question: fehlt\nBitte korrigiere das JSON.")
    );
    render(<ImportForm onCreated={vi.fn()} />);

    const field = screen.getByLabelText("JSON einfügen");
    fireEvent.change(field, { target: { value: '{"title": "Neu"}' } });
    fireEvent.click(screen.getByRole("button", { name: "Als Entwurf speichern" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Aufgabe, question: fehlt");
    const lines = alert.querySelector(".whitespace-pre-line");
    expect(lines).not.toBeNull();
    expect(lines.textContent).toContain("\nBitte korrigiere das JSON.");
    expect(field).toHaveValue('{"title": "Neu"}');
  });

  it("saves the JSON, clears the field and notifies the dashboard", async () => {
    importLesson.mockResolvedValue({ id: "lesson-9", title: "Neu", status: "draft" });
    const onCreated = vi.fn().mockResolvedValue();
    render(<ImportForm onCreated={onCreated} />);

    const field = screen.getByLabelText("JSON einfügen");
    fireEvent.change(field, { target: { value: '{"title": "Neu"}' } });
    fireEvent.click(screen.getByRole("button", { name: "Als Entwurf speichern" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "„Neu“ wurde als Entwurf gespeichert."
    );
    expect(importLesson).toHaveBeenCalledWith({ jsonText: '{"title": "Neu"}', topic: "" });
    expect(onCreated).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(field).toHaveValue(""));
  });

  it("fills topic, difficulty and combined format from a curriculum preset", () => {
    render(<ImportForm preset={preset} onCreated={vi.fn()} />);

    expect(screen.getByLabelText("Thema")).toHaveValue(preset.title);
    expect(screen.getByLabelText("Schwierigkeitsgrad")).toHaveValue(
      preset.level === 1 ? "easy" : preset.level === 2 ? "medium" : "hard"
    );
    expect(screen.getByRole("button", { name: "Kombiniert" })).toHaveAttribute("aria-pressed", "true");
    for (const type of preset.types) {
      expect(screen.getByRole("checkbox", { name: ACTIVITIES[type] })).toBeChecked();
    }
    expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(preset.types.length);
    for (const goal of preset.goals) {
      expect(screen.getByText(goal)).toBeInTheDocument();
    }
  });

  it("sends the preset goals with the prompt request", async () => {
    fetchImportPrompt.mockResolvedValue(PROMPT);
    render(<ImportForm preset={preset} onCreated={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Prompt kopieren" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Prompt kopiert. Füge ihn in dein LLM ein."
    );
    expect(fetchImportPrompt).toHaveBeenCalledWith(
      expect.objectContaining({ topic: preset.title, learningGoals: preset.goals })
    );
  });

  it("saves under the curriculum topic id when a preset is active", async () => {
    importLesson.mockResolvedValue({ id: "lesson-7", title: "Neu", status: "draft" });
    render(<ImportForm preset={preset} onCreated={vi.fn().mockResolvedValue()} />);

    fireEvent.change(screen.getByLabelText("JSON einfügen"), { target: { value: '{"title": "Neu"}' } });
    fireEvent.click(screen.getByRole("button", { name: "Als Entwurf speichern" }));

    await screen.findByRole("status");
    expect(importLesson).toHaveBeenCalledWith({ jsonText: '{"title": "Neu"}', topic: "o-sn" });
  });

  it("drops the preset when the admin edits the topic and saves the typed text", async () => {
    importLesson.mockResolvedValue({ id: "lesson-8", title: "Neu", status: "draft" });
    render(<ImportForm preset={preset} onCreated={vi.fn().mockResolvedValue()} />);

    fireEvent.change(screen.getByLabelText("Thema"), { target: { value: "Aceton" } });
    expect(screen.queryByText(preset.goals[0])).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("JSON einfügen"), { target: { value: '{"title": "Neu"}' } });
    fireEvent.click(screen.getByRole("button", { name: "Als Entwurf speichern" }));

    await screen.findByRole("status");
    expect(importLesson).toHaveBeenCalledWith({ jsonText: '{"title": "Neu"}', topic: "Aceton" });
  });

  it("applies a new preset when the prop changes", () => {
    const other = CURRICULUM.find((topic) => topic.types.length === 1) ?? CURRICULUM[0];
    const { rerender } = render(<ImportForm preset={preset} onCreated={vi.fn()} />);

    rerender(<ImportForm preset={{ ...other }} onCreated={vi.fn()} />);

    expect(screen.getByLabelText("Thema")).toHaveValue(other.title);
  });

  it("disables both actions and explains the demo mode without Appwrite", () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "");
    render(<ImportForm onCreated={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Prompt kopieren" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Als Entwurf speichern" })).toBeDisabled();
    expect(
      screen.getByText(
        "Im Demo-Modus nicht verfügbar: Ohne Appwrite kann keine Lektion gespeichert werden."
      )
    ).toBeInTheDocument();
  });
});
