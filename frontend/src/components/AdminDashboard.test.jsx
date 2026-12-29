import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import AdminDashboard from "./AdminDashboard";
import { DEMO_DRAFTS, fetchAllLessons, fetchDrafts, fetchLessonById } from "../services/appwrite";
import { CURRICULUM } from "../data/curriculum";
import { importLesson, publishLesson } from "../services/lessonGenerator";

vi.mock("../services/appwrite", () => ({
  fetchDrafts: vi.fn(),
  fetchAllLessons: vi.fn(),
  fetchLessonById: vi.fn(),
  DEMO_DRAFTS: [
    {
      id: "demo-draft-1",
      title: "Demo-Methan",
      category: "Alkane",
      topic: "Kohlenwasserstoffe",
      theory: "Demo-Theorie zu Methan.",
      createdAt: "2026-03-10T12:00:00.000Z",
      challenge: { question: "Baue Methan.", difficulty: "easy" },
    },
  ],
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
  fetchImportPrompt: vi.fn(),
  importLesson: vi.fn(),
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
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "test-project");
    fetchDrafts.mockResolvedValue(drafts);
    fetchAllLessons.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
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

  it("opens a demo draft from the local list without calling the server (#173)", async () => {
    fetchDrafts.mockResolvedValue([DEMO_DRAFTS[0]]);
    render(<AdminDashboard />);

    const heading = await screen.findByText("Demo-Methan");
    const card = heading.closest("article");
    fireEvent.click(within(card).getByRole("button", { name: "Vorschau" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Demo-Methan")).toBeInTheDocument();
    expect(fetchLessonById).not.toHaveBeenCalled();
  });

  it("opens a real draft by calling fetchLessonById", async () => {
    fetchLessonById.mockResolvedValue(drafts[0]);
    render(<AdminDashboard />);

    const heading = await screen.findByText("Methan aufbauen");
    const card = heading.closest("article");
    fireEvent.click(within(card).getByRole("button", { name: "Vorschau" }));

    await screen.findByRole("dialog");
    expect(fetchLessonById).toHaveBeenCalledWith("lesson-1");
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

  it("imports the pasted lesson JSON as a draft and refreshes the draft list", async () => {
    importLesson.mockResolvedValue({ id: "lesson-3", title: "Neu", status: "draft" });
    fetchDrafts
      .mockResolvedValueOnce(drafts)
      .mockResolvedValueOnce([
        ...drafts,
        {
          id: "lesson-3",
          title: "Neu",
          category: "Reaktionsmechanismen",
          theory: "SN2-Reaktionen im Überblick.",
          createdAt: "2026-03-12T12:00:00.000Z",
          challenge: { question: "Ordne die Reaktion ein.", difficulty: "hard" },
        },
      ]);
    render(<AdminDashboard />);

    await screen.findByText("Methan aufbauen");
    const json = JSON.stringify({ title: "Neu", category: "Reaktionsmechanismen", theory: "SN2-Reaktionen im Überblick." });
    fireEvent.change(screen.getByLabelText("JSON einfügen"), {
      target: { value: json },
    });
    fireEvent.click(screen.getByRole("button", { name: "Als Entwurf speichern" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "„Neu“ wurde als Entwurf gespeichert."
    );
    expect(await screen.findByRole("heading", { name: "Neu" })).toBeInTheDocument();
    expect(importLesson).toHaveBeenCalledWith({ jsonText: json, topic: "" });
    expect(fetchDrafts).toHaveBeenCalledTimes(2);
  });

  it("zeigt den Lehrplan und übernimmt ein Thema in das Import-Panel", async () => {
    render(<AdminDashboard />);

    expect(await screen.findByRole("heading", { name: "Lehrplan" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lektion erstellen" }));

    expect(screen.getByLabelText("Thema")).toHaveValue(CURRICULUM[0].title);
  });

  it("shows an import error from the backend and keeps the pasted JSON", async () => {
    importLesson.mockRejectedValue(new Error("Aufgabe, question: fehlt"));
    render(<AdminDashboard />);

    await screen.findByText("Methan aufbauen");
    fireEvent.change(screen.getByLabelText("JSON einfügen"), {
      target: { value: '{"title": "Neu"}' },
    });
    fireEvent.click(screen.getByRole("button", { name: "Als Entwurf speichern" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Aufgabe, question: fehlt"
    );
    expect(screen.getByLabelText("JSON einfügen")).toHaveValue('{"title": "Neu"}');
  });

  it("shows the server message when publishing a lesson fails", async () => {
    publishLesson.mockRejectedValue(new Error("Lektion nicht gefunden"));
    render(<AdminDashboard />);

    const heading = await screen.findByText("Methan aufbauen");
    const card = heading.closest("article");
    fireEvent.click(within(card).getByRole("button", { name: "Veröffentlichen" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Veröffentlichung fehlgeschlagen: Lektion nicht gefunden"
    );
  });
});
