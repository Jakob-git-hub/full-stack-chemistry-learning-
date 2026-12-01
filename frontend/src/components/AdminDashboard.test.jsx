import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import AdminDashboard from "./AdminDashboard";
import { fetchDrafts, fetchLessonById } from "../services/appwrite";
import { generateLesson } from "../services/lessonGenerator";

vi.mock("../services/appwrite", () => ({
  fetchDrafts: vi.fn(),
  fetchLessonById: vi.fn(),
  databases: {
    updateDocument: vi.fn(),
    deleteDocument: vi.fn(),
  },
  APPWRITE_CONFIG: {
    DATABASE_ID: "chemvibe",
    COLLECTION_ID: "lessons",
  },
}));

vi.mock("../services/lessonGenerator", () => ({
  generateLesson: vi.fn(),
  publishLesson: vi.fn(),
  deleteLesson: vi.fn(),
}));

const drafts = [
  {
    id: "lesson-1",
    title: "Methan aufbauen",
    category: "Alkane",
    topic: "Kohlenwasserstoffe",
    theory: "Einführung in Methan und seine Bindungen.",
    createdAt: "2026-03-10T12:00:00.000Z",
    challenge: { question: "Baue ein Methan-Molekül.", difficulty: "easy" },
  },
  {
    id: "lesson-2",
    title: "Ester verstehen",
    category: "Ester",
    theory: "Eine Einführung in die Estergruppe.",
    createdAt: "2026-03-11T12:00:00.000Z",
    challenge: { question: "Erkenne die funktionelle Gruppe.", difficulty: "medium" },
  },
];

describe("AdminDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchDrafts.mockResolvedValue(drafts);
  });

  it("shows draft metrics and filters lessons by search text", async () => {
    render(<AdminDashboard />);

    expect(await screen.findByText("Methan aufbauen")).toBeInTheDocument();
    expect(screen.getAllByText("Zu prüfen").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Themenbereiche").length).toBeGreaterThan(0);

    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Estergruppe" },
    });

    expect(screen.getAllByText("Ester verstehen").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("Methan aufbauen").length).toBe(0);
  });

  it("filters by category and offers a reset when no draft matches", async () => {
    render(<AdminDashboard />);

    await screen.findByText("Methan aufbauen");
    fireEvent.change(screen.getByLabelText("Nach Kategorie filtern"), {
      target: { value: "Ester" },
    });
    expect(screen.getAllByText("Ester verstehen").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("Methan aufbauen").length).toBe(0);

    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "unbekannt" },
    });
    expect(screen.getByText("Nichts gefunden")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Filter zurücksetzen" }));
    expect(screen.getAllByText("Methan aufbauen").length).toBeGreaterThan(0);
  });

  it("opens a lesson preview with the full lesson content", async () => {
    fetchLessonById.mockResolvedValue({
      ...drafts[0],
      challenge: {
        ...drafts[0].challenge,
        target_smiles: "C",
        target_atoms: [{ type: "carbon", x: 10, y: 20 }],
      },
    });

    render(<AdminDashboard />);
    await screen.findByText("Methan aufbauen");
    fireEvent.click(screen.getAllByRole("button", { name: "Vorschau" })[0]);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getAllByText("C")[1]).toBeInTheDocument();
    expect(screen.getByText("carbon (10, 20)")).toBeInTheDocument();
  });

  it("generates a draft from the entered topic and refreshes the draft list", async () => {
    generateLesson.mockResolvedValue({ title: "SN2-Reaktionen" });
    fetchDrafts
      .mockResolvedValueOnce(drafts)
      .mockResolvedValueOnce([
        ...drafts,
        {
          id: "lesson-3",
          title: "SN2-Reaktionen",
          category: "Reaktionsmechanismen",
          theory: "SN2-Reaktionen im Überblick.",
          createdAt: "2026-03-12T12:00:00.000Z",
          challenge: { question: "Ordne die Reaktion ein.", difficulty: "hard" },
        },
      ]);
    render(<AdminDashboard />);

    await screen.findByText("Methan aufbauen");
    fireEvent.change(screen.getByPlaceholderText("z. B. Nukleophile Substitution"), {
      target: { value: "  Nukleophile Substitution  " },
    });
    fireEvent.change(screen.getByLabelText("Schwierigkeitsgrad"), {
      target: { value: "hard" },
    });
    fireEvent.change(screen.getByLabelText("Lektionstyp"), {
      target: { value: "tutorial" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lektion generieren" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "„SN2-Reaktionen“ wurde als Entwurf erstellt."
    );
    expect(
      await screen.findByRole("heading", { name: "SN2-Reaktionen" })
    ).toBeInTheDocument();
    expect(generateLesson).toHaveBeenCalledWith({
      topic: "Nukleophile Substitution",
      difficulty: "hard",
      lessonType: "tutorial",
      lessonFormat: "single",
      formats: ["molecule_builder"],
    });
    expect(fetchDrafts).toHaveBeenCalledTimes(2);
  });

  it("generates a combined-format draft with multiple activity types", async () => {
    generateLesson.mockResolvedValue({ title: "Kombinierte Lektion", lesson_type: "combined" });
    fetchDrafts
      .mockResolvedValueOnce(drafts)
      .mockResolvedValueOnce([
        ...drafts,
        {
          id: "lesson-3",
          title: "Kombinierte Lektion",
          category: "Gemischt",
          lesson_type: "combined",
          sections: [
            { id: "s1", title: "Theorie", type: "theory", content: "Einführung." },
            { id: "s2", title: "Quiz", type: "challenge", challenge: { type: "quiz", question: "Frage?", options: [], correct_option_id: "1" } },
          ],
          createdAt: "2026-03-12T12:00:00.000Z",
        },
      ]);
    render(<AdminDashboard />);

    await screen.findByText("Methan aufbauen");
    fireEvent.change(screen.getByPlaceholderText("z. B. Nukleophile Substitution"), {
      target: { value: "  Kombinierte Reaktion  " },
    });
    fireEvent.change(screen.getByLabelText("Schwierigkeitsgrad"), {
      target: { value: "medium" },
    });
    // Lektionsformat auf "Kombiniert" umstellen
    fireEvent.click(screen.getByRole("button", { name: "Kombiniert" }));
    // Tutorial-Checkbox aktivieren
    fireEvent.click(screen.getByRole("checkbox", { name: "Geführtes Tutorial" }));
    fireEvent.click(screen.getByRole("button", { name: "Lektion generieren" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "„Kombinierte Lektion“ wurde als Entwurf erstellt."
    );
    expect(generateLesson).toHaveBeenCalledWith({
      topic: "Kombinierte Reaktion",
      difficulty: "medium",
      lessonType: "molecule_builder",
      lessonFormat: "combined",
      formats: ["molecule_builder", "tutorial"],
    });
    expect(fetchDrafts).toHaveBeenCalledTimes(2);
  });

  it("shows a generation error from the backend", async () => {
    generateLesson.mockRejectedValue(new Error("Admin API key required"));
    render(<AdminDashboard />);

    await screen.findByText("Methan aufbauen");
    fireEvent.change(screen.getByPlaceholderText("z. B. Nukleophile Substitution"), {
      target: { value: "SN2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lektion generieren" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Admin API key required"
    );
  });
});
