import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import App from "./App";

// Polyfill requestAnimationFrame for jsdom.
if (typeof window !== "undefined" && !window.requestAnimationFrame) {
  window.requestAnimationFrame = (cb) => setTimeout(cb, 16);
  window.cancelAnimationFrame = (id) => clearTimeout(id);
}

// Mock appwrite module
vi.mock("./services/appwrite", () => ({
  fetchPublishedLessons: vi.fn(),
  tracking: {
    pageview: vi.fn(),
    track: vi.fn(),
  },
  APPWRITE_CONFIG: {
    DATABASE_ID: "chemvibe",
    COLLECTION_ID: "lessons",
  },
  client: {
    config: { project: "" },
  },
}));

import { fetchPublishedLessons, tracking } from "./services/appwrite";

describe("App", () => {
  // Den Code der Ansichten vorab übersetzen. Sonst zählt das auf einem langsamen Rechner
  // zur Wartezeit von findBy (1 s), und ein Test scheitert, ohne dass etwas kaputt ist.
  beforeAll(() =>
    Promise.all([
      import("./components/LessonInProgress"),
      import("./components/LessonResult"),
      import("./components/Profile"),
      import("./components/reference/Reference"),
      import("./components/olympiad/Olympiad"),
    ]), 30000);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    // Schritte im Verlauf laufen nach; erst danach räumt setupTests ihn leer.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    localStorage.clear();
    localStorage.removeItem("chemvibe_theme");
  });

  it("renders the skill tree view by default", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    expect(
      await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" })
    ).toBeInTheDocument();
  });

  it("öffnet die Olympiade, löst die Demo-Aufgabe und schreibt XP gut", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Hauptnavigation" });
    fireEvent.click(within(nav).getByRole("button", { name: "Olympiade" }));
    fireEvent.click(await screen.findByRole("button", { name: "Aufgabe lösen" }));
    await screen.findByRole("navigation", { name: "Teilaufgaben" });
    expect(within(nav).getByRole("button", { name: "Olympiade" })).toHaveAttribute("aria-current", "page");
    const goTo = (id) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Teilaufgabe ${id},`) }));
    goTo("c");
    fireEvent.change(screen.getByLabelText("Deine Zahl"), { target: { value: "0,84" } });
    goTo("d");
    fireEvent.change(screen.getByLabelText("Deine Zahl"), { target: { value: "4,99" } });
    goTo("f");
    fireEvent.change(screen.getByLabelText("Deine Antwort"), { target: { value: "Ethylacetat" } });
    goTo("g");
    fireEvent.click(screen.getByRole("button", { name: "Aufgabe abgeben" }));
    fireEvent.click(await screen.findByRole("button", { name: "Trotzdem abgeben" }));
    // 7 von 13 automatisch bewerteten Punkten
    expect(await screen.findByText("+50 XP")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("chemvibe_demo_profile"))).toMatchObject({ xp: 50, streak: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Alle Aufgaben" }));
    expect(await screen.findByText(/7 von 16 Punkten/)).toBeInTheDocument();
  });

  it("shows the landing page to newcomers only and starts the first lesson from it", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Erstes Molekül bauen" }));
    expect(await screen.findByText("Methan aufbauen")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Zurück zum Lernpfad" }));
    expect(await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Erstes Molekül bauen" })).not.toBeInTheDocument();
  });

  it("plugs the loose atom into the landing page model from the keyboard", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    const atom = await screen.findByRole("button", { name: "Wasserstoff an das Methan stecken" });
    fireEvent.click(atom);
    await waitFor(() => expect(atom).not.toBeInTheDocument());
    expect(screen.queryByText("Hier fehlt ein Wasserstoff. Steck ihn an.")).not.toBeInTheDocument();
  });

  it("opens a lesson from its accessible lesson card", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" })
    );

    expect(await screen.findByText("Methan aufbauen")).toBeInTheDocument();
    expect(tracking.pageview).toHaveBeenCalledWith(
      `${window.location.origin}${window.location.pathname}#lesson-in-progress`
    );
    expect(tracking.track).toHaveBeenCalledWith("lesson_started", {
      props: { lessonId: "demo-1", category: "Organic Chemistry" },
    });
  });

  it("keeps the base lesson tree when published lessons are available", async () => {
    fetchPublishedLessons.mockResolvedValue([
      {
        id: "published-1",
        title: "SN2-Reaktionen",
        category: "Reaktionsmechanismen",
        theory: "Eine veröffentlichte Lektion.",
        challenge: { difficulty: "hard" },
      },
    ]);

    render(<App />);

    expect(
      await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Lektion starten: SN2-Reaktionen" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Reaktionsmechanismen" })
    ).toBeInTheDocument();
  });

  it("zeigt das Kapitel nur einmal, egal in welcher Sprache die Lektion sie nennt", async () => {
    fetchPublishedLessons.mockResolvedValue([
      { id: "published-1", title: "Aceton", category: "Organische Chemie", theory: "Text", challenge: {} },
    ]);
    render(<App />);
    await screen.findByRole("button", { name: /Aceton/ });
    expect(screen.getAllByRole("heading", { name: "Erste Moleküle" })).toHaveLength(1);
  });

  it("provides utility navigation on small screens", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: "Menü öffnen" }));

    const mobileNavigation = screen.getByRole("navigation", {
      name: "Mobile-Navigation",
    });
    expect(
      within(mobileNavigation).getByRole("button", { name: /Einstellungen/ })
    ).toBeInTheDocument();
    fireEvent.click(within(mobileNavigation).getByRole("button", { name: "Nachschlagen" }));
    expect(await screen.findByRole("tab", { name: "Periodensystem" })).toBeInTheDocument();
  });

  it("applies the light theme by default", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    localStorage.removeItem("chemvibe_theme");
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(
      await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" })
    ).toBeInTheDocument();
  });

  it("applies a saved dark theme and shows the light-mode toggle", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    // Repliziere App's Modul-Level-Initialisierung: persisted Wert in
    // localStorage und data-theme, bevor die Komponente gerendert wird.
    localStorage.setItem("chemvibe_theme", "dark");
    document.documentElement.dataset.theme = "dark";
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe("dark");
    // Der Umschalter muss den Dunkle-Modus widerspiegeln (bietet Hellmodus an),
    // statt beim gespeicherten "dark"-Theme auf "Dunkel"/Lichtmodus zu stehen.
    expect(
      await screen.findByRole("button", { name: /Hellmodus aktivieren/ })
    ).toBeInTheDocument();
  });

  it("zeigt Nachschlagen als Seite und merkt sich, was dort offen liegt", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    const header = within(await screen.findByRole("navigation", { name: "Hauptnavigation" }));
    fireEvent.click(header.getByRole("button", { name: "Nachschlagen" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Gold,/ }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(header.getByRole("button", { name: "Nachschlagen" })).toHaveAttribute("aria-current", "page");
    expect(document.title).toBe("Nachschlagen – ChemVibe");
    expect(screen.queryByRole("button", { name: "Zurück zur Lektion" })).not.toBeInTheDocument();

    fireEvent.click(header.getByRole("button", { name: "Lernpfad" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Gold,/ })).not.toBeInTheDocument());
    fireEvent.click(header.getByRole("button", { name: "Nachschlagen" }));
    expect(await screen.findByRole("button", { name: /^Gold,/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("schlägt mitten in der Lektion nach und kommt zum selben Aufbau zurück", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Losbauen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Kohlenstoff hinzufügen" }));
    const atoms = () => screen.getAllByRole("button", { name: /^Kohlenstoff, \d von 4/ });
    await waitFor(() => expect(atoms().length).toBeGreaterThan(0));
    const built = atoms();
    const progress = screen.getByRole("progressbar").getAttribute("aria-valuenow");

    fireEvent.click(screen.getByRole("button", { name: "Nachschlagen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Zurück zur Lektion" }));
    await waitFor(() => expect(screen.queryByRole("tab", { name: "Periodensystem" })).not.toBeInTheDocument());
    expect(atoms()).toEqual(built);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", progress);
    expect(screen.getByText("3 von 3 Herzen")).toBeInTheDocument();
  });

  it("lässt die wartende Lektion los, sobald man auf den Lernpfad wechselt", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Nachschlagen" }));
    await screen.findByRole("button", { name: "Zurück zur Lektion" });
    fireEvent.click(screen.getByRole("button", { name: "Lernpfad" }));
    await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" });
    fireEvent.click(screen.getByRole("button", { name: "Nachschlagen" }));
    await screen.findByRole("tab", { name: "Periodensystem" });
    expect(screen.queryByRole("button", { name: "Zurück zur Lektion" })).not.toBeInTheDocument();
  });

  it("holt niemanden zum Nachschlagen zurück, der beim Laden schon weitergegangen ist", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" }));
    const lookup = await screen.findByRole("button", { name: "Nachschlagen" });
    const back = screen.getByRole("button", { name: "Zurück zum Lernpfad" });
    fireEvent.click(lookup);
    fireEvent.click(back);
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(screen.queryByRole("tab", { name: "Periodensystem" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lektion starten: Methan aufbauen" })).toBeInTheDocument();
  });

  describe("Zurück-Taste", () => {
    const back = () => act(async () => {
      window.history.back();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    const openMethane = async () => {
      fetchPublishedLessons.mockResolvedValue([]);
      render(<App />);
      fireEvent.click(await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" }));
      await screen.findByRole("button", { name: "Losbauen" });
    };

    it("führt aus der Lektion auf den Lernpfad", async () => {
      await openMethane();
      await back();
      expect(await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Losbauen" })).not.toBeInTheDocument();
    });

    it("führt vom Nachschlagen in die wartende Lektion", async () => {
      await openMethane();
      fireEvent.click(screen.getByRole("button", { name: "Nachschlagen" }));
      await screen.findByRole("button", { name: "Zurück zur Lektion" });
      await back();
      expect(await screen.findByRole("button", { name: "Losbauen" })).toBeVisible();
      expect(screen.queryByRole("tab", { name: "Periodensystem" })).not.toBeInTheDocument();
    });

    it("öffnet nach dem Neuladen dieselbe Lektion", async () => {
      window.history.replaceState({ chemvibe: [{ view: "skilltree" }, { view: "lesson-in-progress", lessonId: "demo-2" }] }, "");
      fetchPublishedLessons.mockResolvedValue([]);
      render(<App />);
      expect(await screen.findByText("Methanol aufbauen")).toBeInTheDocument();
    });
  });

  describe("Üben", () => {
    const quiz = {
      id: "published-quiz",
      title: "Alkane",
      category: "Organische Chemie",
      theory: "Text",
      challenge: {
        type: "quiz",
        question: "Welches Alkan hat ein C?",
        explanation: "Darum.",
        options: [{ id: "a", text: "Methan" }, { id: "b", text: "Wasser" }],
        correct_option_id: "a",
      },
    };
    const seedDemo = (extra = {}) =>
      localStorage.setItem(
        "chemvibe_demo_profile",
        JSON.stringify({ completedLessons: [{ lessonId: "published-quiz", completedAt: "2026-12-30T10:00:00.000Z" }], ...extra })
      );
    const back = () => act(async () => {
      window.history.back();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    it("zeigt die Karte, wenn eine geschaffte Lektion Fragen hat", async () => {
      seedDemo();
      fetchPublishedLessons.mockResolvedValue([quiz]);
      render(<App />);
      expect(await screen.findByRole("button", { name: "Runde starten" })).toBeInTheDocument();
      expect(screen.getByText("1 Frage aus deinen Lektionen.")).toBeInTheDocument();
    });

    it("zeigt keine Karte ohne geschaffte Lektion mit Fragen", async () => {
      fetchPublishedLessons.mockResolvedValue([quiz]);
      render(<App />);
      await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" });
      expect(screen.queryByRole("button", { name: "Runde starten" })).not.toBeInTheDocument();
    });

    it("öffnet die Runde, und die Zurück-Taste führt auf den Lernpfad", async () => {
      seedDemo({ practice: { "published-quiz:-": { at: "2026-12-30", wrong: true } } });
      fetchPublishedLessons.mockResolvedValue([quiz]);
      render(<App />);
      expect(await screen.findByText("Falsch beantwortet: 1 Frage. Sie kommt zuerst.")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Runde starten" }));
      expect(await screen.findByRole("heading", { name: "Welches Alkan hat ein C?" })).toBeInTheDocument();
      expect(document.title).toBe("Üben – ChemVibe");

      await back();
      expect(await screen.findByRole("button", { name: "Runde starten" })).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "Welches Alkan hat ein C?" })).not.toBeInTheDocument();
    });

    it("merkt sich eine Antwort im Demo-Profil", async () => {
      seedDemo();
      fetchPublishedLessons.mockResolvedValue([quiz]);
      render(<App />);
      fireEvent.click(await screen.findByRole("button", { name: "Runde starten" }));
      fireEvent.click(await screen.findByRole("radio", { name: "Wasser" }));
      fireEvent.click(screen.getByRole("button", { name: "Antwort prüfen" }));
      await waitFor(() =>
        expect(JSON.parse(localStorage.getItem("chemvibe_demo_profile")).practice).toEqual({
          "published-quiz:-": { at: expect.any(String), wrong: true },
        })
      );
    });
  });
});
