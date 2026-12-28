import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import Profile from "./Profile";

const mockState = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  profile: {
    userId: "Testnutzer",
    xp: 150,
    streak: 5,
    hearts: 3,
    level: 2,
    completedLessons: [
      { lessonId: "l1", title: "Methan", category: "Organic Chemistry", xpEarned: 30, heartsRemaining: 3, completedAt: "2024-01-01T00:00:00Z" },
    ],
  },
}));

// LessonHistory, Badges, AchievementBadge mocken
vi.mock("./LessonHistory", () => ({
  default: function LessonHistoryMock() {
    return <div data-testid="lesson-history">LessonHistory</div>;
  },
}));
vi.mock("./AchievementBadge", () => ({
  default: function AchievementBadgeMock({ achievement }) {
    return (
      <span data-testid={`badge-${achievement.id}`}>
        {achievement.name}
      </span>
    );
  },
}));

vi.mock("../context/UserProfileContext", () => ({
  useUserProfile: () => ({
    profile: mockState.profile,
    loading: false,
    getAchievements: vi.fn().mockReturnValue([
      { id: "first-molecule", name: "Erstes Molekül", unlocked: true, progress: 1, maxProgress: 1 },
      { id: "streak-7", name: "7-Tage-Streak", unlocked: false, progress: 5, maxProgress: 7 },
    ]),
    updateProfile: mockState.updateProfile,
    getDailyGoalProgress: vi.fn().mockReturnValue({ current: 30, target: 50, pct: 60 }),
    updateSettings: vi.fn().mockResolvedValue({}),
  }),
}));

const defaultProps = {
  allLessons: [],
  onRetryLesson: vi.fn(),
  onBack: vi.fn(),
};

const avatarGradient = (container) => container.querySelector(".bg-gradient-to-br");

describe("Profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.updateProfile.mockResolvedValue({});
    mockState.profile.settings = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rendert die Profil-Übersicht mit Avatar, Level, XP, Streak, Herzen", () => {
    render(<Profile {...defaultProps} />);
    expect(screen.getByText(/Testnutzer/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Level 2/i)).toHaveLength(2);
    const streakCard = screen.getByText("Aktueller Streak").closest(".chemvibe-slide");
    expect(streakCard.querySelector("svg")).toBeInTheDocument(); // Flame-Icon ersetzt Emoji
    expect(streakCard.textContent).toContain("5"); // Streak-Wert 5
    expect(screen.getByText("3")).toBeInTheDocument(); // Herzen: StatCard
    expect(screen.queryByText(/⚡|❤️|🔥/)).not.toBeInTheDocument();
  });

  it("zeigt die XP-Bar und Fortschritt zum nächsten Level an", () => {
    render(<Profile {...defaultProps} />);
    expect(screen.getByText(/50 XP bis Level 3/i)).toBeInTheDocument();
    expect(screen.getByText(/50% zum nächsten Level/i)).toBeInTheDocument();
  });

  it("zeigt das Tagesziel an", () => {
    render(<Profile {...defaultProps} />);
    expect(screen.getByText(/Tagesziel/i)).toBeInTheDocument();
    expect(screen.getByText(/30 \/ 50 XP heute/i)).toBeInTheDocument();
  });

  it("wechselt zwischen Tabs (Übersicht, Verlauf, Erfolge, Einstellungen)", () => {
    render(<Profile {...defaultProps} />);
    expect(screen.getByText(/Übersicht/i)).toBeInTheDocument();
    fireEvent.click(screen.getAllByText(/Verlauf/i)[0]);
    expect(screen.getByTestId("lesson-history")).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Erfolge/i));
    expect(screen.getByTestId("badge-first-molecule")).toBeInTheDocument();
    fireEvent.click(screen.getAllByText(/Einstellungen/i)[0]);
    expect(screen.getAllByText(/Einstellungen/i)[1]).toBeInTheDocument();
  });

  it("zeigt Kurz-Statistiken an", () => {
    render(<Profile {...defaultProps} />);
    expect(screen.getByText(/^1$/)).toBeInTheDocument(); // abgeschlossene Lektionen
    expect(screen.getByText("30")).toBeInTheDocument(); // Gesamt-XP aus abgeschlossenen Lektionen
  });

  it("zeigt keinen Button zum manuellen Prüfen der Herzen mehr", () => {
    render(<Profile {...defaultProps} />);
    expect(screen.queryByText(/Jetzt prüfen/)).not.toBeInTheDocument();
    expect(screen.getByText(/regenerieren sich automatisch/)).toBeInTheDocument();
  });

  it("setzt beim Zurücksetzen auch lastHeartRegen und lastLessonDate zurück", async () => {
    render(<Profile {...defaultProps} />);
    fireEvent.click(screen.getAllByText(/Einstellungen/i)[0]);
    fireEvent.click(screen.getByText(/Fortschritt zurücksetzen/));
    fireEvent.click(screen.getByText("Ja, zurücksetzen"));

    await waitFor(() => {
      expect(mockState.updateProfile).toHaveBeenCalledWith({
        xp: 0,
        streak: 0,
        hearts: 3,
        level: 1,
        completedLessons: [],
        lastHeartRegen: null,
        lastLessonDate: null,
      });
    });
  });

  it("zeigt die Akzentfarbe des gewählten Themes mit vollständigen Klassen", () => {
    const { container } = render(<Profile {...defaultProps} />);
    expect(avatarGradient(container).className).toContain("from-[var(--chemvibe-amber)]");

    fireEvent.click(screen.getAllByText(/Einstellungen/i)[0]);
    fireEvent.click(screen.getByText("Rose"));
    expect(screen.getByText("Rose").className).toContain("bg-[var(--chemvibe-rose)]");

    fireEvent.click(screen.getAllByText(/Übersicht/i)[0]);
    expect(avatarGradient(container).className).toContain("from-[var(--chemvibe-rose)]");
    expect(avatarGradient(container).className).toContain("to-[var(--chemvibe-rose-soft)]");
  });

  it("nutzt für ein unbekanntes Theme den Bernstein-Akzent", () => {
    mockState.profile.settings = { theme: "unbekannt" };
    const { container } = render(<Profile {...defaultProps} />);
    expect(avatarGradient(container).className).toContain("from-[var(--chemvibe-amber)]");
  });

  it("beschreibt die Akzentfarbe als Wirkung auf das Profil", () => {
    render(<Profile {...defaultProps} />);
    fireEvent.click(screen.getAllByText(/Einstellungen/i)[0]);
    expect(screen.getByText(/Farbton für dein Profil/)).toBeInTheDocument();
    expect(screen.queryByText(/für die App/)).not.toBeInTheDocument();
  });

  it("ruft onBack auf", () => {
    render(<Profile {...defaultProps} />);
    fireEvent.click(screen.getByTitle("Zurück zum Lernpfad"));
    expect(defaultProps.onBack).toHaveBeenCalled();
  });
});
