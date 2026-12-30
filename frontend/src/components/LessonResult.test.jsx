import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BASE_LESSONS } from "../data/baseLessons";
import LessonResult from "./LessonResult";

const [methane, methanol] = BASE_LESSONS;

// Mock des UserProfileContext
const getAchievementsMock = vi.fn().mockReturnValue([]);
const signedIn = { xp: 100, streak: 3, hearts: 2, level: 2 };
let profile = signedIn;
vi.mock("../context/UserProfileContext", () => ({
  useUserProfile: () => ({ profile, getAchievements: getAchievementsMock }),
}));

const defaultProps = {
  lesson: { id: "lesson-1", title: "Methan", category: "Organic Chemistry" },
  xpReward: 30,
  score: 90,
  heartsRemaining: 2,
  onNextLesson: vi.fn(),
  onReviewMistakes: vi.fn(),
  onBackToSkillTree: vi.fn(),
};

/** Wert zu einer Bezeichnung in der Liste, z. B. "Herzen" → "2 von 3". */
const fact = (label) => screen.getByText(label).nextElementSibling.textContent;

describe("LessonResult", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    profile = signedIn;
    getAchievementsMock.mockReturnValue([]);
    // navigator.share mocken (nicht in jsdom vorhanden)
    window.navigator.share = vi.fn();
    window.navigator.clipboard = { writeText: vi.fn().mockResolvedValue() };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rendert die Lektions-Ergebnis-Ansicht", () => {
    render(<LessonResult {...defaultProps} />);
    expect(screen.getByRole("heading", { name: /Lektion abgeschlossen/ })).toBeInTheDocument();
    expect(screen.getByText(/Methan/i)).toBeInTheDocument();
  });

  it("zeigt Herzen, Streak und den Stand im Level an", () => {
    render(<LessonResult {...defaultProps} />);
    expect(fact("Herzen")).toBe("2 von 3");
    expect(fact("Streak")).toMatch(/Drei Tage/);
    expect(screen.getByRole("progressbar", { name: "Fortschritt in Level 2" })).toBeInTheDocument();
    expect(screen.queryByText(/⚡|❤️|🔥/)).not.toBeInTheDocument();
  });

  it("zeigt die verdienten XP an", () => {
    render(<LessonResult {...defaultProps} />);
    expect(screen.getByText(/\+30/)).toBeInTheDocument();
  });

  it("zeigt die echte Lernzeit und erfindet keine", () => {
    const { unmount } = render(<LessonResult {...defaultProps} timeSpent={74} />);
    expect(fact("Zeit")).toBe("1:14 Min.");
    unmount();
    render(<LessonResult {...defaultProps} />);
    expect(screen.queryByText("Zeit")).not.toBeInTheDocument();
  });

  it("schreibt beim Wiederholen keine XP gut", () => {
    render(<LessonResult {...defaultProps} repeated />);
    expect(screen.queryByText(/\+30/)).not.toBeInTheDocument();
    expect(screen.getByText(/deine XP bleiben gleich/)).toBeInTheDocument();
  });

  it("meldet den Aufstieg in ein neues Level", async () => {
    render(<LessonResult {...defaultProps} leveledUp />);
    expect(await screen.findByText("Level 2 erreicht!")).toBeInTheDocument();
  });

  it("nennt beim Bauen das Molekül und seine Formel", () => {
    render(<LessonResult {...defaultProps} lesson={methanol} nextLesson={methane} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Lektion abgeschlossen: Methanol sitzt.");
    expect(screen.getByText("CH₃OH")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Methan bauen" })).toBeInTheDocument();
  });

  it("zeigt nach dem Quiz die Erklärung", () => {
    const challenge = { type: "quiz", options: [{ id: "a", text: "A" }], explanation: "Weil es so ist." };
    render(<LessonResult {...defaultProps} lesson={{ ...defaultProps.lesson, challenge }} />);
    expect(screen.getByText("Weil es so ist.")).toBeInTheDocument();
  });

  it("ruft onNextLesson auf, aber nicht beim zweiten Klick eines Doppelklicks", () => {
    render(<LessonResult {...defaultProps} />);
    const button = screen.getByText(/Nächste Lektion/);
    fireEvent.click(button, { detail: 2 });
    expect(defaultProps.onNextLesson).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(defaultProps.onNextLesson).toHaveBeenCalledOnce();
  });

  it("führt nach der letzten Lektion zurück zum Lernpfad", () => {
    render(<LessonResult {...defaultProps} nextLesson={null} />);
    expect(screen.queryByText(/Nächste Lektion/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(/Zum Lernpfad/));
    expect(defaultProps.onBackToSkillTree).toHaveBeenCalled();
  });

  it("ruft onReviewMistakes auf", () => {
    render(<LessonResult {...defaultProps} />);
    fireEvent.click(screen.getByText(/Lektion wiederholen/));
    expect(defaultProps.onReviewMistakes).toHaveBeenCalled();
  });

  it("ruft onBackToSkillTree auf", () => {
    render(<LessonResult {...defaultProps} />);
    fireEvent.click(screen.getByText(/Zum Lernpfad/));
    expect(defaultProps.onBackToSkillTree).toHaveBeenCalled();
  });

  it("kopiert das Teilen-Ergebnis in die Zwischenablage (Fallback)", async () => {
    // navigator.share muss nicht verfügbar sein, damit der Clipboard-Fallback greift
    window.navigator.share = undefined;
    render(<LessonResult {...defaultProps} />);
    fireEvent.click(screen.getByText(/Ergebnis teilen/));
    expect(window.navigator.clipboard.writeText).toHaveBeenCalled();
    expect(await screen.findByText("Ergebnis in die Zwischenablage kopiert!")).toBeInTheDocument();
  });

  it("verspricht ohne Konto keine XP und bietet eins an", () => {
    profile = null;
    const onRegister = vi.fn();
    render(<LessonResult {...defaultProps} onRegister={onRegister} />);
    expect(screen.queryByText("+30 XP")).not.toBeInTheDocument();
    expect(screen.queryByText("Streak")).not.toBeInTheDocument();
    expect(screen.getByText("Ohne Account wird dein Fortschritt nicht gespeichert.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Account erstellen" }));
    expect(onRegister).toHaveBeenCalled();
  });

  it("zeigt keine Note, solange jede Lektion 100 Punkte meldet", () => {
    render(<LessonResult {...defaultProps} />);
    expect(screen.queryByText("A+")).not.toBeInTheDocument();
  });

  it("#121 kündigt jeden Erfolg nur einmal pro Sitzung an (überlebt Remount)", async () => {
    const badge = { id: "badge-1", name: "Erster Schritt", icon: "🎖️", description: "Beschreibung" };
    getAchievementsMock.mockReturnValue([{ ...badge, unlocked: true }]);

    const { unmount } = render(<LessonResult {...defaultProps} />);
    expect(screen.getByText(/Neue Erfolge freigeschaltet/)).toBeInTheDocument();
    expect(screen.getByText("Erster Schritt")).toBeInTheDocument();
    unmount();

    // Remount mit demselben freigeschalteten Erfolg → darf nicht erneut angekündigt werden
    render(<LessonResult {...defaultProps} />);
    await waitFor(() => {
      expect(screen.queryByText(/Neue Erfolge freigeschaltet/)).not.toBeInTheDocument();
    });
  });

  it("kündigt nicht als neu an, was schon vor der Lektion freigeschaltet war", () => {
    getAchievementsMock.mockReturnValue([{ id: "badge-2", name: "Alter Hut", description: "", unlocked: true }]);
    render(<LessonResult {...defaultProps} knownBadges={["badge-2"]} />);
    expect(screen.queryByText("Alter Hut")).not.toBeInTheDocument();
  });
});
