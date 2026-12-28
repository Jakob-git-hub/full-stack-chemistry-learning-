import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import App from "./App";

// Polyfill requestAnimationFrame for jsdom (used by Header scroll handler,
// LessonInProgress animated counter, Lenis raf loop).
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

vi.mock("appwrite", async (importOriginal) => ({
  ...(await importOriginal()),
  Account: class {
    get = async () => ({ $id: "user-1", name: "Alice", email: "alice@example.com" });
  },
}));

import { client, fetchPublishedLessons, tracking } from "./services/appwrite";

describe("App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    localStorage.removeItem("chemvibe_theme");
    client.config.project = "";
  });

  it("does not contact Appwrite in demo mode", async () => {
    render(<App />);
    await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" });
    expect(fetchPublishedLessons).not.toHaveBeenCalled();
  });

  it("removes the learning path when another view opens", async () => {
    render(<App />);
    await screen.findByText("Lektionen entdecken");
    fireEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
    expect(await screen.findByText("Erscheinungsbild")).toBeInTheDocument();
    await waitFor(
      () => expect(screen.queryByText("Lektionen entdecken")).not.toBeInTheDocument(),
      { timeout: 3000 }
    );
  });

  it("renders the skill tree view by default", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    expect(
      await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" })
    ).toBeInTheDocument();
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
    client.config.project = "test-project";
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
})
