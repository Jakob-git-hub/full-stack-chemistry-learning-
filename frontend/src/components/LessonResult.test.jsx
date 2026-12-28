import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import LessonResult from "./LessonResult";

// Mock des UserProfileContext
const getAchievementsMock = vi.fn().mockReturnValue([]);
vi.mock("../context/UserProfileContext", () => ({
  useUserProfile: () => ({
    profile: { xp: 100, streak: 3, hearts: 2, level: 2 },
    getAchievements: getAchievementsMock,
  }),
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

describe("LessonResult", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAchievementsMock.mockReturnValue([]);
    // navigator.share mocken (nicht in jsdom vorhanden)
    window.navigator.share = vi.fn();
    window.navigator.clipboard = { writeText: vi.fn().mockResolvedValue() };
    window.alert = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rendert die Lektions-Ergebnis-Ansicht", () => {
    render(<LessonResult {...defaultProps} />);
    expect(screen.getByRole("heading", { name: /Lektion abgeschlossen/ })).toBeInTheDocument();
    expect(screen.getByText(/Methan/i)).toBeInTheDocument();
  });

  it("zeigt XP, Herzen und Streak an", () => {
    render(<LessonResult {...defaultProps} />);
    // Emojis wurden durch SVG-Icons ersetzt: Icon und Wert werden getrennt gerendert
    expect(screen.getByText("XP verdient")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument(); // Herzen: Karte "Leben übrig"
    const streakCard = screen.getByText("Streak").closest(".chemvibe-slide");
    expect(streakCard.querySelector("svg")).toBeInTheDocument(); // Feuer-Icon
    expect(streakCard.textContent).toMatch(/3/); // Streak-Wert
    expect(screen.queryByText(/⚡|❤️|🔥/)).not.toBeInTheDocument();
  });

  it("zählt die verdienten XP bis zum Endwert hoch", async () => {
    render(<LessonResult {...defaultProps} />);
    expect(await screen.findByText("+30", {}, { timeout: 3000 })).toBeInTheDocument();
  });

  it("ruft onNextLesson auf", () => {
    render(<LessonResult {...defaultProps} />);
    fireEvent.click(screen.getByText(/Nächste Lektion/));
    expect(defaultProps.onNextLesson).toHaveBeenCalled();
  });

  it("ruft onReviewMistakes auf", () => {
    render(<LessonResult {...defaultProps} />);
    fireEvent.click(screen.getByText(/Fehler wiederholen/));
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
    await waitFor(() => {
      expect(window.alert).toHaveBeenCalledWith("Ergebnis in die Zwischenablage kopiert!");
    });
  });

  it("#124 verwendet statische Tailwind-Klassen für die Noten-Kachel (keine dynamischen Template-Literale)", () => {
    render(<LessonResult {...defaultProps} score={96} lesson={{ id: "lesson-1", title: "Methan", category: "Organic Chemistry" }} />);
    // Note "Exzellent!" (emerald) → literal bg-emerald-100, kein dynamisches ${grade.color}-100
    expect(screen.getByText("A+")).toHaveClass("bg-[var(--chemvibe-emerald-soft)]");
    expect(screen.getByText("A+")).toHaveClass("border-[var(--chemvibe-emerald)]");
    expect(screen.getByText("A+")).toHaveClass("shadow-[var(--chemvibe-shadow)]");
    expect(screen.getByText("Exzellent!")).toHaveClass("text-[var(--chemvibe-emerald)]");
  });

  it("#121 kündigt jeden Erfolg nur einmal pro Sitzung an (überlebt Remount)", async () => {
    const badge = { id: "badge-1", name: "Erster Schritt", icon: "🎖️", description: "Beschreibung" };
    getAchievementsMock.mockReturnValue([{ ...badge, unlocked: true }]);

    const { unmount } = render(<LessonResult {...defaultProps} />);
    // Die Ankündigung erfolgt asynchron (setState außerhalb des Effekt-Körpers)
    await waitFor(() => expect(screen.getByText(/Neue Erfolge freigeschaltet/)).toBeInTheDocument());
    expect(screen.getByText("Erster Schritt")).toBeInTheDocument();
    unmount();

    // Remount mit demselben freigeschalteten Erfolg → darf nicht erneut angekündigt werden
    render(<LessonResult {...defaultProps} />);
    await waitFor(() => {
      expect(screen.queryByText(/Neue Erfolge freigeschaltet/)).not.toBeInTheDocument();
    });
  });
});

describe("Confetti", () => {
  let frames;
  let nextFrameId;
  let now;
  let ctx;

  // Führt alle wartenden Animationsframes einmal aus (manuelle rAF-Warteschlange)
  const flushFrame = () => {
    const pending = [...frames.values()];
    frames.clear();
    act(() => {
      pending.forEach((cb) => {
        now += 16;
        cb(now);
      });
    });
  };
  const flushFrames = (count) => {
    for (let i = 0; i < count; i++) flushFrame();
  };
  const flushTimers = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  const drawCount = () => ctx.clearRect.mock.calls.length;

  beforeEach(() => {
    frames = new Map();
    nextFrameId = 1;
    now = 0;
    ctx = {
      clearRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      fillRect: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      const id = nextFrameId++;
      frames.set(id, cb);
      return id;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      frames.delete(id);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("zeichnet über mehrere Frames und hört nach dem Ausklingen auf", async () => {
    const { container } = render(<LessonResult {...defaultProps} />);
    await flushTimers();
    flushFrames(5);
    expect(drawCount()).toBeGreaterThanOrEqual(5);

    flushFrames(100);
    expect(frames.size).toBe(0);
    expect(container.querySelector("canvas")).toHaveClass("opacity-0");
  });

  it("animiert erneut, wenn ein neuer Auslöser nach einem abgeschlossenen Ausbruch kommt", async () => {
    const { container, rerender } = render(<LessonResult {...defaultProps} />);
    await flushTimers();
    flushFrames(100);
    expect(frames.size).toBe(0);

    const before = drawCount();
    rerender(<LessonResult {...defaultProps} lesson={{ ...defaultProps.lesson, id: "lesson-2" }} />);
    await flushTimers();
    flushFrames(5);
    expect(drawCount()).toBeGreaterThanOrEqual(before + 5);
    expect(container.querySelector("canvas")).toHaveClass("opacity-100");
  });

  it("bricht die Animation beim Unmount ab", async () => {
    const { unmount } = render(<LessonResult {...defaultProps} />);
    await flushTimers();
    flushFrames(2);

    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
    expect(frames.size).toBe(0);
    const before = drawCount();
    flushFrames(3);
    expect(drawCount()).toBe(before);
  });
});
