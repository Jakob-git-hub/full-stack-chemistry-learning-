import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { UserProfileProvider, useUserProfile } from "./context/UserProfileContext";
import { client, databases } from "./services/appwrite";
import * as profileApi from "./services/profileApi";
import { completeLesson as mockCompleteLessonOnServer } from "./services/lessonGenerator";
import { keepUnsaved } from "./utils/unsaved";

// ---------------------------------------------------------------------------
// Test-Helfer: Komponente, die den Context konsumiert
// ---------------------------------------------------------------------------
function ContextConsumer() {
  const ctx = useUserProfile();
  return (
    <div>
      <span data-testid="xp">{ctx.profile?.xp ?? 0}</span>
      <span data-testid="streak">{ctx.profile?.streak ?? 0}</span>
      <span data-testid="hearts">{ctx.profile?.hearts ?? 3}</span>
      <span data-testid="level">{ctx.profile?.level ?? 1}</span>
      <button data-testid="add-xp" onClick={() => ctx.completeLesson("lesson-50", 50, 100, 3)}>
        +50 XP
      </button>
      <button data-testid="add-more-xp" onClick={() => ctx.completeLesson("lesson-51", 50, 100, 3)}>
        +50 XP
      </button>
      <button data-testid="mute" onClick={() => ctx.updateSettings({ sound: false })}>
        Ton aus
      </button>
      <button data-testid="reset" onClick={ctx.resetProgress}>
        Fortschritt löschen
      </button>
      <button data-testid="lose-heart" onClick={ctx.loseHeart}>
        ❤️ verlieren
      </button>
      <button data-testid="regenerate-hearts" onClick={ctx.regenerateHearts}>
        Herzen regenerieren
      </button>
      <button
        data-testid="complete-lesson"
        onClick={() => ctx.completeLesson("lesson-1", 30, 100, 3)}
      >
        Lektion abschließen
      </button>
      <button data-testid="achievements" onClick={() => {}}>
        Erfolge
      </button>
      <span data-testid="practice">{JSON.stringify(ctx.profile?.practice ?? null)}</span>
      <button data-testid="record-wrong" onClick={() => ctx.recordPractice([{ lessonId: "lesson-1", section: null, correct: false }])}>
        Falsch geübt
      </button>
    </div>
  );
}

function Wrapper({ children, user = { $id: "user-1", name: "Test", email: "t@test.de" } }) {
  return (
    <UserProfileProvider user={user}>
      {children}
      <ProfileStatus />
    </UserProfileProvider>
  );
}

function ProfileStatus() {
  const { loading } = useUserProfile();
  return <span data-testid="profile-ready">{loading ? "loading" : "ready"}</span>;
}

async function waitForProfileLoad() {
  await waitFor(() => {
    expect(screen.getByTestId("profile-ready")).toHaveTextContent("ready");
  });
}

// Appwrite nicht konfiguriert -> Demo-Modus (localStorage)
vi.mock("./services/appwrite", () => ({
  client: { config: { project: "" } },
  databases: {
    listDocuments: vi.fn(),
    createDocument: vi.fn(),
    updateDocument: vi.fn(),
  },
  APPWRITE_CONFIG: {
    DATABASE_ID: "chemvibe",
    COLLECTION_ID: "lessons",
    PROFILES_COLLECTION_ID: "user_profiles",
  },
}));

vi.mock("./services/lessonGenerator", () => ({
  completeLesson: vi.fn(),
}));

vi.mock("./services/profileApi", () => ({
  ensureProfile: vi.fn(),
  loseHeart: vi.fn(),
  refillHearts: vi.fn(),
  resetProgress: vi.fn(),
  saveSettings: vi.fn(),
  savePractice: vi.fn(),
}));

describe("UserProfileContext (Demo-Modus)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.removeItem("chemvibe_demo_profile");
  });

  afterEach(() => {
    localStorage.removeItem("chemvibe_demo_profile");
  });

  it("initialisiert ein Demo-Profil mit Standardwerten", async () => {
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
    expect(client.config.project).toBe("");
    expect(databases.listDocuments).not.toHaveBeenCalled();
    expect(screen.getByTestId("xp").textContent).toBe("0");
    expect(screen.getByTestId("streak").textContent).toBe("0");
    expect(screen.getByTestId("hearts").textContent).toBe("3");
    expect(screen.getByTestId("level").textContent).toBe("1");
  });

  it("lädt und speichert das Demo-Profil ohne angemeldeten Nutzer", async () => {
    render(
      <Wrapper user={null}>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();

    fireEvent.click(screen.getByTestId("add-xp"));
    await waitFor(() => {
      const profile = JSON.parse(localStorage.getItem("chemvibe_demo_profile"));
      expect(profile.xp).toBe(50);
    });
    expect(screen.getByTestId("xp").textContent).toBe("50");
  });

  it("ein Abschluss erhöht XP und berechnet Level (Level = floor(XP/100) + 1)", async () => {
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("add-xp"));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByTestId("xp").textContent).toBe("50");
    expect(screen.getByTestId("level").textContent).toBe("1"); // 50/100 = 0 -> Level 1
  });

  it("erreicht Level 2 bei 100 XP", async () => {
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
    // Zwei Mal 50 XP = 100 -> Level 2
    fireEvent.click(screen.getByTestId("add-xp"));
    await waitFor(() => expect(screen.getByTestId("xp").textContent).toBe("50"));
    fireEvent.click(screen.getByTestId("add-more-xp"));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByTestId("xp").textContent).toBe("100");
    expect(screen.getByTestId("level").textContent).toBe("2");
  });

  it("loseHeart reduziert die Herzen auf mindestens 0", async () => {
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("lose-heart"));
    fireEvent.click(screen.getByTestId("lose-heart"));
    fireEvent.click(screen.getByTestId("lose-heart"));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByTestId("hearts").textContent).toBe("0");
  });

  it("merkt falsche Übungsantworten im Demo-Profil und löscht sie beim Zurücksetzen", async () => {
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("record-wrong"));
    await waitFor(() => {
      const profile = JSON.parse(localStorage.getItem("chemvibe_demo_profile"));
      expect(profile.practice).toEqual({ "lesson-1:-": { at: expect.any(String), wrong: true } });
    });
    fireEvent.click(screen.getByTestId("reset"));
    await waitFor(() => expect(screen.getByTestId("practice").textContent).toBe("{}"));
  });

  it("merkt in der Demo eine falsche Antwort und den Herzverlust im selben Augenblick", async () => {
    const Both = () => {
      const { recordPractice, loseHeart } = useUserProfile();
      return (
        <button data-testid="both" onClick={() => { recordPractice([{ lessonId: "lesson-1", section: null, correct: false }]); loseHeart(); }}>
          Beides
        </button>
      );
    };
    render(
      <Wrapper>
        <Both />
      </Wrapper>
    );
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("both"));
    await waitFor(() => {
      const profile = JSON.parse(localStorage.getItem("chemvibe_demo_profile"));
      expect(profile.hearts).toBe(2);
      expect(profile.practice).toEqual({ "lesson-1:-": { at: expect.any(String), wrong: true } });
    });
  });

  it("startet die Herzregeneration beim Verlust des ersten Herzens", async () => {
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();

    fireEvent.click(screen.getByTestId("lose-heart"));
    await waitFor(() => {
      const profile = JSON.parse(localStorage.getItem("chemvibe_demo_profile"));
      expect(profile.hearts).toBe(2);
      expect(profile.lastHeartRegen).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId("regenerate-hearts"));
    await waitFor(() => {
      const profile = JSON.parse(localStorage.getItem("chemvibe_demo_profile"));
      expect(profile.hearts).toBe(2);
    });
  });

  it("regenerates one heart per elapsed interval and keeps the remaining time", async () => {
    const lastHeartRegen = new Date(Date.now() - 31 * 60 * 1000).toISOString();
    localStorage.setItem(
      "chemvibe_demo_profile",
      JSON.stringify({ hearts: 1, lastHeartRegen })
    );

    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();

    fireEvent.click(screen.getByTestId("regenerate-hearts"));
    await waitFor(() => {
      const profile = JSON.parse(localStorage.getItem("chemvibe_demo_profile"));
      expect(profile.hearts).toBe(2);
      expect(profile.lastHeartRegen).toBe(
        new Date(Date.parse(lastHeartRegen) + 30 * 60 * 1000).toISOString()
      );
    });
  });

  it("resets a streak after a missed day", async () => {
    const missedDate = new Date();
    missedDate.setUTCDate(missedDate.getUTCDate() - 3);
    localStorage.setItem(
      "chemvibe_demo_profile",
      JSON.stringify({
        streak: 5,
        lastLessonDate: missedDate.toISOString().slice(0, 10),
      })
    );

    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();

    fireEvent.click(screen.getByTestId("complete-lesson"));
    await waitFor(() => {
      const profile = JSON.parse(localStorage.getItem("chemvibe_demo_profile"));
      expect(profile.streak).toBe(1);
      expect(profile.lastLessonDate).toBe(new Date().toISOString().slice(0, 10));
    });
  });

  it("löscht den Fortschritt lokal und behält die Einstellungen", async () => {
    localStorage.setItem(
      "chemvibe_demo_profile",
      JSON.stringify({ xp: 250, streak: 5, hearts: 1, level: 3, lastLessonDate: "2026-01-01", settings: { sound: false } })
    );
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("reset"));
    await waitFor(() => expect(screen.getByTestId("xp").textContent).toBe("0"));
    expect(JSON.parse(localStorage.getItem("chemvibe_demo_profile"))).toMatchObject({
      xp: 0, streak: 0, hearts: 3, level: 1, completedLessons: [], lastLessonDate: null, settings: { sound: false },
    });
    expect(profileApi.resetProgress).not.toHaveBeenCalled();
  });

  it("persistiert das Demo-Profil in localStorage", async () => {
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("add-xp"));
    await new Promise((r) => setTimeout(r, 0));
    const stored = localStorage.getItem("chemvibe_demo_profile");
    expect(stored).toBeTruthy();
    const parsed = JSON.parse(stored);
    expect(parsed.xp).toBe(50);
  });

  it("lädt ein bestehendes Demo-Profil aus localStorage", async () => {
    localStorage.setItem(
      "chemvibe_demo_profile",
      JSON.stringify({ xp: 250, streak: 5, hearts: 2, level: 3 })
    );
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
    expect(screen.getByTestId("xp").textContent).toBe("250");
    expect(screen.getByTestId("streak").textContent).toBe("5");
    expect(screen.getByTestId("hearts").textContent).toBe("2");
    expect(screen.getByTestId("level").textContent).toBe("3");
  });

  it("berechnet Erfolge mit Fortschritt", async () => {
    const TestAchievements = () => {
      const { getAchievements, profile } = useUserProfile();
      if (!profile) return null;
      const achs = getAchievements();
      return (
        <div>
          {achs.map((a) => (
            <span key={a.id} data-testid={`ach-${a.id}`}>
              {a.name}:{a.progress}/{a.maxProgress}{a.unlocked ? "✓" : ""}
            </span>
          ))}
        </div>
      );
    };
    render(
      <Wrapper>
        <TestAchievements />
      </Wrapper>
    );
    await waitForProfileLoad();
    expect(screen.getByTestId("ach-first-molecule").textContent).toContain("Erstes Molekül:0/1");
  });

  it("getDailyGoalProgress gibt Fortschritt zurück", async () => {
    const TestDaily = () => {
      const { getDailyGoalProgress } = useUserProfile();
      const d = getDailyGoalProgress();
      return (
        <div>
          <span data-testid="daily-current">{d.current}</span>
          <span data-testid="daily-target">{d.target}</span>
          <span data-testid="daily-pct">{d.pct}</span>
        </div>
      );
    };
    render(
      <Wrapper>
        <TestDaily />
      </Wrapper>
    );
    await waitForProfileLoad();
    expect(screen.getByTestId("daily-target").textContent).toBe("50");
  });
});

// ---------------------------------------------------------------------------
// Appwrite konfiguriert: loadProfile-Fehlerbehandlung (Issue #127)
// ---------------------------------------------------------------------------
describe("UserProfileContext (Appwrite konfiguriert)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.config.project = "test-project";
    localStorage.removeItem("chemvibe_demo_profile");
  });

  afterEach(() => {
    client.config.project = "";
    localStorage.removeItem("chemvibe_demo_profile");
  });

  it("behält das zuletzt bekannte Profil bei einem loadProfile-Fehler statt auf Defaults zurückzusetzen", async () => {
    // Erstes Laden erfolgreich: Profil mit 250 XP
    databases.listDocuments.mockResolvedValueOnce({
      documents: [
        {
          $id: "profile-1",
          user_id: "user-1",
          xp: 250,
          streak: 5,
          hearts: 2,
          level: 3,
          completed_lessons: [],
          last_heart_regen: null,
          last_lesson_date: null,
          streak_freeze: 0,
          daily_goal: 50,
          settings: {},
          $createdAt: new Date().toISOString(),
        },
      ],
    });

    const Capture = () => {
      const { profile, refresh } = useUserProfile();
      return (
        <div>
          <span data-testid="xp">{profile?.xp ?? 0}</span>
          <button data-testid="refresh" onClick={refresh}>
            Refresh
          </button>
        </div>
      );
    };

    render(
      <Wrapper>
        <Capture />
      </Wrapper>
    );
    await waitFor(() => {
      expect(screen.getByTestId("xp").textContent).toBe("250");
    });

    // Zweiter Aufruf schlägt fehl: Profil darf nicht auf Defaults (0 XP)
    // zurückgesetzt werden, der zuletzt bekannte Stand muss erhalten bleiben.
    databases.listDocuments.mockRejectedValueOnce(new Error("Appwrite down"));
    fireEvent.click(screen.getByTestId("refresh"));
    await waitFor(() => {
      expect(screen.getByTestId("xp").textContent).toBe("250");
    });
  });

  const DOC = {
    $id: "profile-1", user_id: "user-1", xp: 120, streak: 2, hearts: 2, level: 2, completed_lessons: "[]",
    last_heart_regen: "2026-01-01T10:00:00.000Z", settings: '{"sound":true}',
  };
  const renderOnline = async (documents = [DOC]) => {
    databases.listDocuments.mockResolvedValue({ documents });
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
  };

  afterEach(() => {
    // Nichts davon darf die App selbst schreiben.
    expect(databases.createDocument).not.toHaveBeenCalled();
    expect(databases.updateDocument).not.toHaveBeenCalled();
  });

  it("lässt ein fehlendes Profil vom Backend anlegen", async () => {
    profileApi.ensureProfile.mockResolvedValue({ ...DOC, xp: 0 });
    await renderOnline([]);
    expect(profileApi.ensureProfile).toHaveBeenCalledWith("user-1");
    expect(screen.getByTestId("hearts").textContent).toBe("2");
  });

  it("zeigt einen Herzverlust sofort und übernimmt die letzte Antwort", async () => {
    const answers = [];
    profileApi.loseHeart.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    await renderOnline();
    fireEvent.click(screen.getByTestId("lose-heart"));
    await waitFor(() => expect(screen.getByTestId("hearts").textContent).toBe("1"));
    fireEvent.click(screen.getByTestId("lose-heart"));
    await waitFor(() => expect(screen.getByTestId("hearts").textContent).toBe("0"));
    answers[0]({ ...DOC, hearts: 1 });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByTestId("hearts").textContent).toBe("0");
    answers[1]({ ...DOC, hearts: 0, xp: 121 });
    await waitFor(() => expect(screen.getByTestId("xp").textContent).toBe("121"));
  });

  it("übernimmt aus der Antwort auf eine Übungsantwort nur das Feld practice, nicht ältere Herzen", async () => {
    profileApi.loseHeart.mockImplementation(() => new Promise(() => {}));
    profileApi.savePractice.mockResolvedValue({ ...DOC, hearts: 2, practice: '{"lesson-1:-":{"at":"2027-01-01","wrong":true}}' });
    await renderOnline();
    fireEvent.click(screen.getByTestId("lose-heart"));
    await waitFor(() => expect(screen.getByTestId("hearts").textContent).toBe("1"));
    fireEvent.click(screen.getByTestId("record-wrong"));
    await waitFor(() => expect(screen.getByTestId("practice").textContent).toContain("lesson-1"));
    expect(screen.getByTestId("hearts").textContent).toBe("1");
    expect(profileApi.savePractice).toHaveBeenCalledWith("user-1", [{ lessonId: "lesson-1", section: null, correct: false }]);
  });

  const PRACTICED = '{"lesson-1:-":{"at":"2027-01-01","wrong":true}}';

  it("behält eine gemerkte Übung, wenn die ältere Antwort auf den Herzverlust später kommt", async () => {
    let answerLoss;
    profileApi.loseHeart.mockImplementation(() => new Promise((resolve) => { answerLoss = resolve; }));
    profileApi.savePractice.mockResolvedValue({ ...DOC, practice: PRACTICED });
    await renderOnline();
    fireEvent.click(screen.getByTestId("lose-heart"));
    fireEvent.click(screen.getByTestId("record-wrong"));
    await waitFor(() => expect(screen.getByTestId("practice").textContent).toContain("lesson-1"));
    answerLoss({ ...DOC, hearts: 1, xp: 121 });
    await waitFor(() => expect(screen.getByTestId("xp").textContent).toBe("121"));
    expect(screen.getByTestId("practice").textContent).toContain("lesson-1");
  });

  it("speichert Übungen nacheinander, auch nach einem Fehler", async () => {
    const answers = [];
    const errors = [];
    profileApi.savePractice.mockClear().mockImplementation(() => new Promise((resolve, reject) => { answers.push({ resolve, reject }); }));
    const Capture = () => {
      const { recordPractice } = useUserProfile();
      const wrong = (lessonId) => [{ lessonId, section: null, correct: false }];
      return (
        <>
          <button data-testid="record-a" onClick={() => recordPractice(wrong("a")).catch((err) => errors.push(err.message))}>A</button>
          <button data-testid="record-b" onClick={() => recordPractice(wrong("b")).catch((err) => errors.push(err.message))}>B</button>
        </>
      );
    };
    databases.listDocuments.mockResolvedValue({ documents: [DOC] });
    render(<Wrapper><Capture /></Wrapper>);
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("record-a"));
    fireEvent.click(screen.getByTestId("record-b"));
    await new Promise((r) => setTimeout(r, 0));
    expect(profileApi.savePractice).toHaveBeenCalledOnce();
    answers[0].reject(new Error("offline"));
    await waitFor(() => expect(errors).toEqual(["offline"]));
    await waitFor(() => expect(profileApi.savePractice).toHaveBeenCalledTimes(2));
    await act(async () => answers[1].resolve(DOC));
  });

  it("löscht den Fortschritt erst, wenn eine laufende Übung gespeichert ist", async () => {
    let answerPractice;
    profileApi.savePractice.mockImplementation(() => new Promise((resolve) => { answerPractice = resolve; }));
    profileApi.resetProgress.mockClear().mockResolvedValue({ ...DOC, xp: 0 });
    await renderOnline();
    fireEvent.click(screen.getByTestId("record-wrong"));
    fireEvent.click(screen.getByTestId("reset"));
    await new Promise((r) => setTimeout(r, 0));
    expect(profileApi.resetProgress).not.toHaveBeenCalled();
    answerPractice({ ...DOC, practice: PRACTICED });
    await waitFor(() => expect(screen.getByTestId("xp").textContent).toBe("0"));
    expect(screen.getByTestId("practice").textContent).toBe("{}");
  });

  it("übernimmt nach einem Kontowechsel keine späte Antwort des vorigen Kontos", async () => {
    let answerPractice;
    let answerLoss;
    let loadUser2;
    profileApi.savePractice.mockImplementation(() => new Promise((resolve) => { answerPractice = resolve; }));
    profileApi.loseHeart.mockImplementation(() => new Promise((resolve) => { answerLoss = resolve; }));
    databases.listDocuments
      .mockResolvedValueOnce({ documents: [DOC] })
      .mockImplementationOnce(() => new Promise((resolve) => { loadUser2 = resolve; }));
    const app = (id) => <Wrapper user={{ $id: id }}><ContextConsumer /></Wrapper>;
    const { rerender } = render(app("user-1"));
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("record-wrong"));
    fireEvent.click(screen.getByTestId("lose-heart"));
    await waitFor(() => expect(profileApi.savePractice).toHaveBeenCalledOnce());

    rerender(app("user-2"));
    await act(async () => {
      answerPractice({ ...DOC, practice: PRACTICED });
      await Promise.resolve();
    });
    expect(screen.getByTestId("practice").textContent).toBe("{}");

    await waitFor(() => expect(loadUser2).toBeTypeOf("function"));
    await act(async () => loadUser2({ documents: [{ ...DOC, $id: "profile-2", user_id: "user-2", xp: 7, hearts: 3 }] }));
    await waitFor(() => expect(screen.getByTestId("xp").textContent).toBe("7"));
    await act(async () => {
      answerLoss({ ...DOC, hearts: 1 });
    });
    expect(screen.getByTestId("practice").textContent).toBe("{}");
    expect(screen.getByTestId("xp").textContent).toBe("7");
    expect(screen.getByTestId("hearts").textContent).toBe("3");
  });

  it("meldet einen Fehler beim Speichern einer Übungsantwort und ändert das Profil nicht", async () => {
    let outcome = null;
    const Capture = () => {
      const { recordPractice } = useUserProfile();
      return (
        <button data-testid="record" onClick={() => recordPractice([{ lessonId: "lesson-1", section: 1, correct: false }]).catch((err) => { outcome = err; })}>
          Üben
        </button>
      );
    };
    profileApi.savePractice.mockRejectedValue(Object.assign(new Error("offline"), { status: 503 }));
    databases.listDocuments.mockResolvedValue({ documents: [DOC] });
    render(
      <Wrapper>
        <Capture />
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("record"));
    await waitFor(() => expect(outcome?.status).toBe(503));
    expect(screen.getByTestId("practice").textContent).toBe("{}");
  });

  it("schließt die Lektion erst ab, wenn der Herzverlust gespeichert ist", async () => {
    let answer;
    profileApi.loseHeart.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
    mockCompleteLessonOnServer.mockClear().mockResolvedValue({ xp: 150, level: 2 });
    await renderOnline();
    fireEvent.click(screen.getByTestId("lose-heart"));
    await waitFor(() => expect(screen.getByTestId("hearts").textContent).toBe("1"));
    fireEvent.click(screen.getByTestId("add-xp"));
    await new Promise((r) => setTimeout(r, 0));
    expect(mockCompleteLessonOnServer).not.toHaveBeenCalled();
    answer({ ...DOC, hearts: 1 });
    await waitFor(() => expect(mockCompleteLessonOnServer).toHaveBeenCalledTimes(1));
  });

  it("behält den Herzverlust, wenn das Backend nicht antwortet", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    profileApi.loseHeart.mockRejectedValue(new TypeError("Failed to fetch"));
    await renderOnline();
    fireEvent.click(screen.getByTestId("lose-heart"));
    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(screen.getByTestId("hearts").textContent).toBe("1");
    warn.mockRestore();
  });

  it("übernimmt aufgefüllte Herzen, Einstellungen und Zurücksetzen vom Backend", async () => {
    profileApi.refillHearts.mockResolvedValue({ ...DOC, hearts: 3, last_heart_regen: null });
    profileApi.saveSettings.mockResolvedValue({ ...DOC, xp: 125 });
    profileApi.resetProgress.mockResolvedValue({ ...DOC, xp: 0 });
    await renderOnline();
    fireEvent.click(screen.getByTestId("regenerate-hearts"));
    await waitFor(() => expect(screen.getByTestId("hearts").textContent).toBe("3"));
    fireEvent.click(screen.getByTestId("mute"));
    await waitFor(() => expect(screen.getByTestId("xp").textContent).toBe("125"));
    expect(profileApi.saveSettings).toHaveBeenCalledWith("user-1", { sound: false });
    fireEvent.click(screen.getByTestId("reset"));
    await waitFor(() => expect(screen.getByTestId("xp").textContent).toBe("0"));
  });

  it("speichert eine als Gast geschaffte Lektion nach der Anmeldung im Account, aber nur einmal", async () => {
    const doc = (fields) => ({ documents: [{ $id: "p", user_id: "user-1", xp: 0, completed_lessons: "[]", ...fields }] });
    databases.listDocuments
      .mockResolvedValueOnce(doc())
      .mockResolvedValue(doc({ xp: 30, completed_lessons: JSON.stringify([{ lessonId: "lesson-1" }]) }));
    mockCompleteLessonOnServer.mockResolvedValue({});
    const user = { $id: "user-1" };
    const app = (who) => <Wrapper user={who}><ContextConsumer /></Wrapper>;

    const { rerender } = render(app(null));
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("complete-lesson"));
    expect(mockCompleteLessonOnServer).not.toHaveBeenCalled();

    rerender(app(user));
    await waitFor(() => expect(screen.getByTestId("xp")).toHaveTextContent("30"));
    expect(mockCompleteLessonOnServer).toHaveBeenCalledTimes(1);
    expect(mockCompleteLessonOnServer).toHaveBeenCalledWith(expect.objectContaining({ lessonId: "lesson-1", heartsRemaining: 3 }));

    rerender(app(null));
    rerender(app({ ...user }));
    await waitForProfileLoad();
    expect(mockCompleteLessonOnServer).toHaveBeenCalledTimes(1);
  });

  it("lässt eine Gast-Lektion weg, die der Account schon hat", async () => {
    databases.listDocuments.mockResolvedValue({
      documents: [{ $id: "p", user_id: "user-1", xp: 70, completed_lessons: JSON.stringify([{ lessonId: "lesson-1" }]) }],
    });
    const { rerender } = render(<Wrapper user={null}><ContextConsumer /></Wrapper>);
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("complete-lesson"));
    rerender(<Wrapper user={{ $id: "user-1" }}><ContextConsumer /></Wrapper>);
    await waitFor(() => expect(screen.getByTestId("xp")).toHaveTextContent("70"));
    expect(mockCompleteLessonOnServer).not.toHaveBeenCalled();
  });

  it("zeigt ohne Verbindung kein leeres Profil", async () => {
    databases.listDocuments.mockRejectedValue(new TypeError("Failed to fetch"));
    const Status = () => {
      const { profile, error } = useUserProfile();
      return <span data-testid="status">{profile ? "Profil" : error}</span>;
    };
    render(<Wrapper><Status /></Wrapper>);
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("unreachable"));
  });

  it("trägt eine Lektion nach, die ohne Netz fertig wurde", async () => {
    localStorage.clear();
    databases.listDocuments.mockResolvedValue({ documents: [DOC] });
    mockCompleteLessonOnServer.mockReset().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue({});
    const Finish = () => {
      const { completeLesson, unsaved } = useUserProfile();
      return <button onClick={() => completeLesson("lesson-9", 30, 100, 2).catch(() => {})}>offen: {unsaved.length}</button>;
    };
    const { unmount } = render(<Wrapper><Finish /></Wrapper>);
    await waitForProfileLoad();
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(screen.getByRole("button")).toHaveTextContent("offen: 1"));
    unmount();

    render(<Wrapper><Finish /></Wrapper>);
    await waitFor(() => expect(mockCompleteLessonOnServer).toHaveBeenCalledTimes(2));
    expect(mockCompleteLessonOnServer).toHaveBeenLastCalledWith(expect.objectContaining({ lessonId: "lesson-9", heartsRemaining: 2 }));
    await waitFor(() => expect(localStorage.getItem("chemvibe_unsaved_lessons")).toBeNull());
  });

  it("meldet eine Lektion nicht noch einmal, wenn nur die Antwort verloren ging", async () => {
    localStorage.clear();
    const doc = (lessons) => ({ documents: [{ ...DOC, completed_lessons: JSON.stringify(lessons) }] });
    const before = { lessonId: "lesson-9", completedAt: "2026-01-01T10:00:00+00:00", xpEarned: 30 };
    const Finish = () => {
      const { completeLesson, unsaved } = useUserProfile();
      return <button onClick={() => completeLesson("lesson-9", 30, 100, 2).catch(() => {})}>offen: {unsaved.length}</button>;
    };
    // Erster Abschluss und Wiederholung. Der Server speichert immer vor dem Abbruch, also vor finishedAt.
    for (const known of [[], [before]]) {
      databases.listDocuments.mockResolvedValue(doc(known));
      mockCompleteLessonOnServer.mockReset().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue({});
      const { unmount } = render(<Wrapper><Finish /></Wrapper>);
      await waitForProfileLoad();
      fireEvent.click(screen.getByRole("button"));
      await waitFor(() => expect(screen.getByRole("button")).toHaveTextContent("offen: 1"));
      unmount();

      databases.listDocuments.mockResolvedValue(doc([{ ...before, completedAt: "2026-01-02T10:00:00+00:00" }]));
      const again = render(<Wrapper><Finish /></Wrapper>);
      await waitFor(() => expect(localStorage.getItem("chemvibe_unsaved_lessons")).toBeNull());
      expect(mockCompleteLessonOnServer).toHaveBeenCalledTimes(1);
      again.unmount();
    }
  });

  it("trägt eine Wiederholung nach, die den Server nie erreicht hat", async () => {
    localStorage.clear();
    const lesson = { lessonId: "lesson-9", heartsRemaining: 2 };
    const completedAt = "2026-01-01T10:00:00+00:00";
    keepUnsaved("user-1", lesson, completedAt);
    databases.listDocuments.mockResolvedValue({
      documents: [{ ...DOC, completed_lessons: JSON.stringify([{ lessonId: "lesson-9", completedAt }]) }],
    });
    mockCompleteLessonOnServer.mockReset().mockResolvedValue({});
    render(<Wrapper><ContextConsumer /></Wrapper>);
    await waitFor(() => expect(mockCompleteLessonOnServer).toHaveBeenCalledTimes(1));
  });

  it("reicht einen Serverfehler beim Lektionsabschluss an den Aufrufer weiter (kein stiller Erfolg)", async () => {
    databases.listDocuments.mockResolvedValueOnce({
      documents: [
        {
          $id: "profile-1",
          user_id: "user-1",
          xp: 0,
          streak: 0,
          hearts: 3,
          level: 1,
          completed_lessons: [],
          last_heart_regen: null,
          last_lesson_date: null,
          streak_freeze: 0,
          daily_goal: 50,
          settings: {},
          $createdAt: new Date().toISOString(),
        },
      ],
    });
    mockCompleteLessonOnServer.mockRejectedValueOnce(
      Object.assign(new Error("Backend-Anfrage fehlgeschlagen (HTTP 500)."), { status: 500 })
    );
    databases.updateDocument.mockResolvedValue({});

    let outcome = null;
    const Capture = () => {
      const ctx = useUserProfile();
      return (
        <button
          data-testid="complete-capture"
          onClick={() =>
            ctx
              .completeLesson("lesson-1", 30, 100, 3, "Methan", "Alkanes", 42)
              .then(
                (value) => {
                  outcome = { value };
                },
                (error) => {
                  outcome = { error };
                }
              )
          }
        >
          Abschließen
        </button>
      );
    };

    render(
      <Wrapper>
        <Capture />
      </Wrapper>
    );
    await waitForProfileLoad();

    fireEvent.click(screen.getByTestId("complete-capture"));
    await waitFor(() => {
      expect(outcome).not.toBeNull();
    });

    expect(outcome.error).toBeDefined();
    expect(outcome.error.status).toBe(500);
    expect(databases.updateDocument).not.toHaveBeenCalled();
  });
});
