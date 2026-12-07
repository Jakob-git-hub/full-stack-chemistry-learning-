import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import AdminDashboard from "./AdminDashboard";
import { fetchDrafts, fetchLessonById } from "../services/appwrite";
import { generateLesson, generateLessonViaSpider } from "../services/lessonGenerator";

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
  generateLessonViaSpider: vi.fn(),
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
    expect(screen.getByText("Zu prüfen")).toBeInTheDocument();
    expect(screen.getByText("Themenbereiche")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Estergruppe" },
    });

    expect(screen.getByRole("heading", { name: "Ester verstehen" })).toBeInTheDocument();
    expect(screen.queryByText("Methan aufbauen")).not.toBeInTheDocument();
  });

  it("filters by category and offers a reset when no draft matches", async () => {
    render(<AdminDashboard />);

    await screen.findByText("Methan aufbauen");
    fireEvent.change(screen.getByLabelText("Nach Kategorie filtern"), {
      target: { value: "Ester" },
    });
    expect(screen.getByRole("heading", { name: "Ester verstehen" })).toBeInTheDocument();
    expect(screen.queryByText("Methan aufbauen")).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "unbekannt" },
    });
    expect(screen.getByText("Nichts gefunden")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Filter zurücksetzen" }));
    expect(screen.getByText("Methan aufbauen")).toBeInTheDocument();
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
    const heading = await screen.findByText("Methan aufbauen");
    const card = heading.closest("article");
    fireEvent.click(within(card).getByRole("button", { name: "Vorschau" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText("C")).toBeInTheDocument();
    expect(within(dialog).getByText("carbon (10, 20)")).toBeInTheDocument();
  });

  it("does not crash when sorting drafts without a title by title", async () => {
    fetchDrafts.mockResolvedValue([
      ...drafts,
      {
        id: "lesson-untitled",
        category: "Alkane",
        topic: "Kohlenwasserstoffe",
        createdAt: "2026-03-12T12:00:00.000Z",
        challenge: { question: "Baue etwas.", difficulty: "easy" },
      },
    ]);
    render(<AdminDashboard />);

    await screen.findByText("Methan aufbauen");
    fireEvent.change(screen.getByLabelText(/Entwürfe sortieren/i), {
      target: { value: "title" },
    });

    // Untitled draft is rendered with the fallback instead of crashing the comparator.
    expect(screen.getByText("Unbenannte Lektion")).toBeInTheDocument();
    expect(screen.getByText("Methan aufbauen")).toBeInTheDocument();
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
    generateLessonViaSpider.mockResolvedValue({ title: "SN2-Reaktionen" });
    fireEvent.click(screen.getByRole("button", { name: "Lektion generieren" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "„SN2-Reaktionen“ wurde als Entwurf erstellt."
    );
    expect(
      await screen.findByRole("heading", { name: "SN2-Reaktionen" })
    ).toBeInTheDocument();
    expect(generateLessonViaSpider).toHaveBeenCalledWith({
      topic: "Nukleophile Substitution",
      difficulty: "hard",
      lessonType: "tutorial",
      lessonFormat: "single",
      formats: ["molecule_builder"],
    });
    expect(fetchDrafts).toHaveBeenCalledTimes(2);
  });

  it("shows a generation error from the backend", async () => {
    generateLessonViaSpider.mockRejectedValue(new Error("Admin API key required"));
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
