import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import App from "./App";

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
  beforeEach(() => {
    vi.clearAllMocks();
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

    expect(await screen.findByText("Abschnitt 1 von 2")).toBeInTheDocument();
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

  it("shows loading state initially", () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    expect(screen.getByText(/Prüfe Anmeldung/i)).toBeInTheDocument();
  });

  it("#119 setzt data-theme auf das Standardthema und wirft nicht beim lokalen Speicher", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    localStorage.removeItem("chemvibe_theme");
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(
      await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" })
    ).toBeInTheDocument();
  });
});