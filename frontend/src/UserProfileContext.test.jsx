import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { UserProfileProvider, useUserProfile } from "./context/UserProfileContext";
import { client, databases } from "./services/appwrite";
import { completeLesson as mockCompleteLessonOnServer } from "./services/lessonGenerator";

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

    fireEvent.click(screen.getByTestId("complete-lesson"));
    await waitFor(() => {
      const profile = JSON.parse(localStorage.getItem("chemvibe_demo_profile"));
      expect(profile.xp).toBe(30);
    });
    expect(screen.getByTestId("xp").textContent).toBe("30");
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

  it("persistiert das Demo-Profil in localStorage", async () => {
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("complete-lesson"));
    await new Promise((r) => setTimeout(r, 0));
    const stored = localStorage.getItem("chemvibe_demo_profile");
    expect(stored).toBeTruthy();
    const parsed = JSON.parse(stored);
    expect(parsed.xp).toBe(30);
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
          is_admin: false,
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

  it("schreibt Offline-Fortschritt direkt in Appwrite, wenn Appwrite konfiguriert aber Backend down ist (Issue #127)", async () => {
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
          is_admin: false,
          settings: {},
          $createdAt: new Date().toISOString(),
        },
      ],
    });
    mockCompleteLessonOnServer.mockResolvedValue({ offline: true });
    databases.updateDocument.mockResolvedValue({});

    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();

    fireEvent.click(screen.getByTestId("complete-lesson"));
    await waitFor(() => {
      expect(databases.updateDocument).toHaveBeenCalled();
    });

    const [dbId, collId, docId, data] = databases.updateDocument.mock.calls[0];
    expect(dbId).toBe("chemvibe");
    expect(collId).toBe("user_profiles");
    expect(docId).toBe("profile-1");
    expect(JSON.parse(data.completed_lessons)).toEqual(
      expect.arrayContaining([expect.objectContaining({ lessonId: "lesson-1" })])
    );
    expect(data.xp).toBe(30);
    expect(data.hearts).toBe(3);
    expect(data.last_lesson_date).toBe(new Date().toISOString().slice(0, 10));
  });

  it("schreibt beim Zurücksetzen last_heart_regen und last_lesson_date als null nach Appwrite", async () => {
    databases.listDocuments.mockResolvedValueOnce({
      documents: [
        {
          $id: "profile-1",
          user_id: "user-1",
          xp: 250,
          streak: 4,
          hearts: 2,
          level: 3,
          completed_lessons: [],
          last_heart_regen: new Date().toISOString(),
          last_lesson_date: new Date().toISOString().slice(0, 10),
          streak_freeze: 0,
          daily_goal: 50,
          is_admin: false,
          settings: {},
          $createdAt: new Date().toISOString(),
        },
      ],
    });
    databases.updateDocument.mockResolvedValue({});

    const ResetButton = () => {
      const { updateProfile } = useUserProfile();
      return (
        <button
          data-testid="reset"
          onClick={() =>
            updateProfile({
              xp: 0,
              streak: 0,
              hearts: 3,
              level: 1,
              completedLessons: [],
              lastHeartRegen: null,
              lastLessonDate: null,
            })
          }
        >
          Reset
        </button>
      );
    };

    render(
      <Wrapper>
        <ResetButton />
      </Wrapper>
    );
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("reset"));

    await waitFor(() => {
      expect(databases.updateDocument).toHaveBeenCalled();
    });
    const [, , docId, data] = databases.updateDocument.mock.calls[0];
    expect(docId).toBe("profile-1");
    expect(data.last_heart_regen).toBeNull();
    expect(data.last_lesson_date).toBeNull();
    expect(data.streak).toBe(0);
    expect(data.hearts).toBe(3);
  });
});

describe("UserProfileContext (Demo-Modus, Zurücksetzen)", () => {
  const KEY = "chemvibe_demo_profile";

  beforeEach(() => {
    vi.clearAllMocks();
    client.config.project = "";
    localStorage.removeItem(KEY);
  });

  afterEach(() => {
    localStorage.removeItem(KEY);
  });

  it("startet den Streak nach dem Zurücksetzen wieder bei 1, wenn heute eine Lektion abgeschlossen wird", async () => {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem(
      KEY,
      JSON.stringify({
        xp: 120,
        streak: 4,
        hearts: 2,
        level: 2,
        lastLessonDate: today,
        lastHeartRegen: new Date().toISOString(),
      })
    );

    const ResetAndConsumer = () => {
      const { updateProfile } = useUserProfile();
      return (
        <>
          <ContextConsumer />
          <button
            data-testid="reset"
            onClick={() =>
              updateProfile({
                xp: 0,
                streak: 0,
                hearts: 3,
                level: 1,
                completedLessons: [],
                lastHeartRegen: null,
                lastLessonDate: null,
              })
            }
          >
            Reset
          </button>
        </>
      );
    };

    render(
      <Wrapper>
        <ResetAndConsumer />
      </Wrapper>
    );
    await waitForProfileLoad();
    fireEvent.click(screen.getByTestId("reset"));
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem(KEY)).lastLessonDate).toBeNull();
    });

    fireEvent.click(screen.getByTestId("complete-lesson"));
    await waitFor(() => {
      const profile = JSON.parse(localStorage.getItem(KEY));
      expect(profile.streak).toBe(1);
      expect(profile.lastLessonDate).toBe(today);
    });
  });
});

describe("UserProfileContext (Demo-Modus, automatische Herzregeneration)", () => {
  const KEY = "chemvibe_demo_profile";
  const MINUTE = 60 * 1000;
  const T0 = new Date("2026-03-01T10:00:00.000Z");
  let setItemSpy;

  // Profil laden, Effekte committen und sofort fällige Timer ausführen; jede
  // Runde lässt React einen Commit abschließen, der den nächsten Timer plant.
  const flush = async () => {
    for (let round = 0; round < 3; round++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
    }
  };
  const advance = (ms) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  const stored = () => JSON.parse(localStorage.getItem(KEY));

  beforeEach(() => {
    vi.clearAllMocks();
    client.config.project = "";
    localStorage.removeItem(KEY);
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    setItemSpy = vi.spyOn(Storage.prototype, "setItem");
  });

  afterEach(() => {
    setItemSpy.mockRestore();
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    vi.useRealTimers();
    localStorage.removeItem(KEY);
  });

  it("ergänzt ein Herz genau dann, wenn das nächste Herz fällig ist, und speichert dabei einmal", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ hearts: 1, lastHeartRegen: T0.toISOString() })
    );
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await flush();
    expect(screen.getByTestId("hearts").textContent).toBe("1");

    await advance(29 * MINUTE);
    expect(stored().hearts).toBe(1);

    await advance(1 * MINUTE);
    expect(stored().hearts).toBe(2);
    expect(stored().lastHeartRegen).toBe(new Date(T0.getTime() + 30 * MINUTE).toISOString());
    expect(screen.getByTestId("hearts").textContent).toBe("2");

    const profileWrites = setItemSpy.mock.calls.filter(([key]) => key === KEY).length;
    await advance(5 * MINUTE);
    expect(setItemSpy.mock.calls.filter(([key]) => key === KEY).length).toBe(profileWrites);
  });

  it("holt mehrere überfällige Intervalle nach, sobald das Profil geladen ist", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ hearts: 0, lastHeartRegen: new Date(T0.getTime() - 65 * MINUTE).toISOString() })
    );
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await flush();
    expect(stored().hearts).toBe(2);
    expect(screen.getByTestId("hearts").textContent).toBe("2");

    await advance(25 * MINUTE);
    expect(stored().hearts).toBe(3);
    expect(stored().lastHeartRegen).toBeNull();
  });

  it("begrenzt die nachgeholten Herzen auf das Maximum von 3", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ hearts: 2, lastHeartRegen: new Date(T0.getTime() - 65 * MINUTE).toISOString() })
    );
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await flush();
    expect(stored().hearts).toBe(3);
    expect(stored().lastHeartRegen).toBeNull();
  });

  it("prüft beim Zurückkehren in den Tab, ohne auf den Timer zu warten", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ hearts: 1, lastHeartRegen: T0.toISOString() })
    );
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await flush();

    // Zeit läuft weiter, der Timer hat noch nicht gefeuert
    vi.setSystemTime(T0.getTime() + 45 * MINUTE);
    expect(stored().hearts).toBe(1);

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await flush();
    expect(stored().hearts).toBe(2);
    expect(stored().lastHeartRegen).toBe(new Date(T0.getTime() + 30 * MINUTE).toISOString());

    // Der nächste Timer läuft ab dem neuen Zeitstempel
    await advance(15 * MINUTE);
    expect(stored().hearts).toBe(3);
  });

  it("startet bei vollen Herzen keinen Timer", async () => {
    localStorage.setItem(KEY, JSON.stringify({ hearts: 3, lastHeartRegen: null }));
    render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await flush();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("räumt Timer und Sichtbarkeits-Listener beim Unmount auf", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ hearts: 1, lastHeartRegen: T0.toISOString() })
    );
    const removeSpy = vi.spyOn(document, "removeEventListener");
    const { unmount } = render(
      <Wrapper>
        <ContextConsumer />
      </Wrapper>
    );
    await flush();
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();
    expect(removeSpy).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
    removeSpy.mockRestore();
  });
});
