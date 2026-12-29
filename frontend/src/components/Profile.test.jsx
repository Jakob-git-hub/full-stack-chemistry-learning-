import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, within } from "@testing-library/react";
import Profile from "./Profile";

vi.mock("./LessonHistory", () => ({
  default: function LessonHistoryMock() {
    return <div data-testid="lesson-history">LessonHistory</div>;
  },
}));
vi.mock("./AchievementBadge", () => ({
  default: function AchievementBadgeMock({ achievement }) {
    return <span data-testid={`badge-${achievement.id}`}>{achievement.name}</span>;
  },
}));

const NOW = new Date("2024-01-05T12:00:00Z");

const base = {
  userId: "Testnutzer",
  xp: 150,
  streak: 5,
  hearts: 3,
  level: 2,
  lastLessonDate: "2024-01-05",
  completedLessons: [
    { lessonId: "l1", title: "Methan", category: "Organic Chemistry", xpEarned: 30, heartsRemaining: 3, completedAt: "2024-01-01T00:00:00Z" },
  ],
};
const context = {};

vi.mock("../context/UserProfileContext", () => ({ useUserProfile: () => context }));

const defaultProps = { allLessons: [], onRetryLesson: vi.fn(), onBack: vi.fn(), onLogin: vi.fn(), onLogout: vi.fn() };

/** Der Wert neben einem Namen in der Übersicht, z. B. "Streak" → "5 Tage" */
const valueOf = (label) => within(screen.getByText(label, { selector: "dt" }).parentElement).getAllByRole("definition")[0].textContent;

describe("Profile", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    vi.clearAllMocks();
    Object.assign(context, {
      profile: base,
      loading: false,
      getAchievements: vi.fn().mockReturnValue([
        { id: "first-molecule", name: "Erstes Molekül", unlocked: true, progress: 1, maxProgress: 1 },
        { id: "streak-7", name: "7-Tage-Streak", unlocked: false, progress: 5, maxProgress: 7 },
      ]),
      getDailyGoalProgress: vi.fn().mockReturnValue({ current: 30, target: 50, pct: 60 }),
      updateSettings: vi.fn().mockResolvedValue({}),
      updateProfile: vi.fn().mockResolvedValue({}),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.dataset.theme = "light";
    localStorage.clear();
  });

  it("zeigt Name, Level, XP, Streak und Herzen", () => {
    render(<Profile {...defaultProps} />);
    expect(screen.getByText(/Testnutzer/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Level 2" })).toBeInTheDocument();
    expect(screen.getByText(/150 XP gesammelt/)).toBeInTheDocument();
    expect(valueOf("Streak")).toBe("5 Tage");
    expect(valueOf("Herzen")).toBe("3 von 3");
    expect(screen.queryByText(/⚡|❤️|🔥/)).not.toBeInTheDocument();
  });

  it("zeigt den Weg zum nächsten Level", () => {
    render(<Profile {...defaultProps} />);
    expect(screen.getByText(/50 XP bis Level 3/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Fortschritt in Level 2" })).toHaveAttribute("aria-valuenow", "50");
  });

  it("zeigt das Tagesziel", () => {
    render(<Profile {...defaultProps} />);
    expect(valueOf("Tagesziel")).toBe("30 von 50 XP");
    expect(screen.getByRole("progressbar", { name: "Tagesziel" })).toHaveAttribute("aria-valuenow", "60");
  });

  it("zeigt die Lerntage der letzten Woche", () => {
    render(<Profile {...defaultProps} />);
    const days = screen.getAllByText(/(?:gelernt|nicht gelernt)$/).map((node) => node.textContent);
    expect(days).toEqual([
      "Samstag: nicht gelernt", "Sonntag: nicht gelernt", "Montag: gelernt", "Dienstag: gelernt",
      "Mittwoch: gelernt", "Donnerstag: gelernt", "Heute: gelernt",
    ]);
  });

  it("zeigt einen abgerissenen Streak nicht mehr an", () => {
    context.profile = { ...base, lastLessonDate: "2024-01-02" };
    render(<Profile {...defaultProps} />);
    expect(valueOf("Streak")).toBe("0 Tage");
  });

  it("sagt, wann das nächste Herz kommt", () => {
    context.profile = { ...base, hearts: 1, lastHeartRegen: "2024-01-05T11:48:00Z" };
    render(<Profile {...defaultProps} />);
    expect(valueOf("Herzen")).toBe("1 von 3");
    expect(screen.getByText("Nächstes Herz in 18 Min.")).toBeInTheDocument();
  });

  it("wechselt zwischen Tabs (Übersicht, Verlauf, Erfolge, Einstellungen)", () => {
    render(<Profile {...defaultProps} />);
    expect(screen.getByText(/Übersicht/i)).toBeInTheDocument();
    fireEvent.click(screen.getAllByText(/Verlauf/i)[0]);
    expect(screen.getByTestId("lesson-history")).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Erfolge/i));
    expect(screen.getByTestId("badge-first-molecule")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "1 von 2 Erfolgen" })).toBeInTheDocument();
    fireEvent.click(screen.getAllByText(/Einstellungen/i)[0]);
    expect(screen.getAllByText(/Einstellungen/i)[1]).toBeInTheDocument();
  });

  it("wechselt die Tabs auch mit den Pfeiltasten", () => {
    render(<Profile {...defaultProps} />);
    fireEvent.keyDown(screen.getByRole("tab", { name: "Übersicht" }), { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "Einstellungen" })).toHaveFocus();
    expect(screen.getByRole("tab", { name: "Einstellungen" })).toHaveAttribute("aria-selected", "true");
  });

  it("öffnet den gewünschten Tab", () => {
    render(<Profile {...defaultProps} initialTab="settings" />);
    expect(screen.getByRole("heading", { name: "Einstellungen" })).toBeInTheDocument();
  });

  it("schaltet den Ton um und nimmt es zurück, wenn das Speichern scheitert", async () => {
    context.updateSettings = vi.fn().mockRejectedValue(new Error("offline"));
    render(<Profile {...defaultProps} initialTab="settings" />);
    const sound = screen.getByRole("switch", { name: /Klickgeräusch/ });
    expect(sound).toHaveAttribute("aria-checked", "true");
    fireEvent.click(sound);
    expect(sound).toHaveAttribute("aria-checked", "false");
    expect(context.updateSettings).toHaveBeenCalledWith({ sound: false });
    expect(await screen.findByRole("alert")).toHaveTextContent(/nicht gespeichert/);
    expect(sound).toHaveAttribute("aria-checked", "true");
  });

  it("wechselt zwischen hellem und dunklem Design", () => {
    render(<Profile {...defaultProps} initialTab="settings" />);
    fireEvent.click(screen.getByRole("radio", { name: "Dunkel" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByRole("radio", { name: "Dunkel" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Hell" }));
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("schaltet Demo-Modus um", async () => {
    render(<Profile {...defaultProps} />);
    fireEvent.click(screen.getAllByText(/Einstellungen/i)[0]);
    await act(async () => {
      fireEvent.click(screen.getByText(/Zum Appwrite-Modus wechseln/));
    });
    expect(screen.getByText(/Zum Demo-Modus wechseln/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByText(/Zum Demo-Modus wechseln/));
    });
    expect(context.updateSettings).toHaveBeenLastCalledWith({ demoMode: true });
  });

  it("löscht den Fortschritt erst nach Rückfrage", async () => {
    render(<Profile {...defaultProps} initialTab="settings" />);
    fireEvent.click(screen.getByRole("button", { name: "Fortschritt löschen" }));
    const dialog = screen.getByRole("dialog", { name: "Fortschritt löschen?" });
    expect(dialog).toHaveTextContent("150 XP, 1 Lektion");
    expect(within(dialog).getByRole("button", { name: "Abbrechen" })).toHaveFocus();
    expect(context.updateProfile).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Fortschritt löschen" }));
    });
    expect(context.updateProfile).toHaveBeenCalledWith(
      expect.objectContaining({ xp: 0, streak: 0, hearts: 3, level: 1, completedLessons: [], lastLessonDate: null })
    );
    expect(screen.getByText("Dein Fortschritt ist gelöscht.")).toBeInTheDocument();
  });

  it("zeigt ohne Profil den Weg zur Anmeldung", () => {
    context.profile = null;
    render(<Profile {...defaultProps} />);
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Anmelden" }));
    expect(defaultProps.onLogin).toHaveBeenCalled();
  });

  it("zeigt den Ladezustand an", () => {
    context.loading = true;
    render(<Profile {...defaultProps} />);
    expect(screen.getByRole("status")).toHaveTextContent(/Lade Profil/);
  });

  it("führt zurück zum Lernpfad", () => {
    render(<Profile {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: "Weiterlernen" }));
    expect(defaultProps.onBack).toHaveBeenCalled();
  });
});
