import { describe, expect, it } from "vitest";
import {
  createDefaultProfile,
  mapProfileDocument,
} from "./profileData";

describe("profile data helpers", () => {
  it("creates defaults with the requested demo-mode setting", () => {
    expect(createDefaultProfile(true)).toMatchObject({
      xp: 0,
      hearts: 3,
      level: 1,
      settings: { demoMode: true },
    });
    expect(createDefaultProfile(false).settings.demoMode).toBe(false);
  });

  it("hat immer ein Übungsobjekt, auch wenn das Feld fehlt oder kaputt ist", () => {
    const base = { $id: "p", user_id: "u" };
    expect(createDefaultProfile(true).practice).toEqual({});
    expect(mapProfileDocument(base, createDefaultProfile(false)).practice).toEqual({});
    expect(mapProfileDocument({ ...base, practice: "kaputt" }, createDefaultProfile(false)).practice).toEqual({});
    expect(mapProfileDocument({ ...base, practice: "[1,2]" }, createDefaultProfile(false)).practice).toEqual({});
    expect(mapProfileDocument({ ...base, practice: '{"l1:-":{"at":"2027-01-01","wrong":true}}' }, createDefaultProfile(false)).practice).toEqual({
      "l1:-": { at: "2027-01-01", wrong: true },
    });
  });

  it("maps profile documents and preserves legacy completed-lesson entries", () => {
    const mapped = mapProfileDocument(
      {
        $id: "profile-1",
        $createdAt: "2026-01-01T00:00:00.000Z",
        user_id: "user-1",
        completed_lessons: ["lesson-1"],
      },
      createDefaultProfile(false)
    );

    expect(mapped).toMatchObject({
      id: "profile-1",
      userId: "user-1",
      hearts: 3,
      level: 1,
      completedLessons: [
        {
          lessonId: "lesson-1",
          completedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
  });

  it("ignores is_admin in a stored profile document", () => {
    const mapped = mapProfileDocument(
      {
        $id: "profile-admin",
        $createdAt: "2026-01-01T00:00:00.000Z",
        user_id: "user-admin",
        is_admin: true,
        completed_lessons: [],
      },
      createDefaultProfile(false)
    );

    expect(mapped).not.toHaveProperty("isAdmin");
    expect(mapped.userId).toBe("user-admin");
  });

  it("parses JSON-string attributes written by the app", () => {
    const mapped = mapProfileDocument(
      {
        $id: "profile-json",
        $createdAt: "2026-01-01T00:00:00.000Z",
        user_id: "user-json",
        completed_lessons: JSON.stringify([{ lessonId: "lesson-7", completedAt: "2026-01-02T00:00:00.000Z" }]),
        settings: JSON.stringify({ sound: false, notifications: false, language: "en", demoMode: false }),
      },
      createDefaultProfile(false)
    );

    expect(mapped.completedLessons).toEqual([
      { lessonId: "lesson-7", completedAt: "2026-01-02T00:00:00.000Z" },
    ]);
    expect(mapped.settings).toEqual({
      sound: false,
      notifications: false,
      language: "en",
      demoMode: false,
    });
  });

  it("falls back to empty defaults for legacy non-array completed_lessons values", () => {
    for (const legacy of ["0", "not-json", "3"]) {
      const mapped = mapProfileDocument(
        {
          $id: "profile-legacy",
          $createdAt: "2026-01-01T00:00:00.000Z",
          user_id: "user-legacy",
          completed_lessons: legacy,
        },
        createDefaultProfile(false)
      );
      expect(mapped.completedLessons).toEqual([]);
    }
  });

  it("preserves stored zero values instead of coercing them to defaults", () => {
    const mapped = mapProfileDocument(
      {
        $id: "profile-zero",
        $createdAt: "2026-01-01T00:00:00.000Z",
        user_id: "user-zero",
        xp: 0,
        streak: 0,
        hearts: 0,
        level: 0,
        streak_freeze: 0,
        daily_goal: 0,
        completed_lessons: [],
          settings: { sound: true, notifications: true, language: "de", demoMode: false },
      },
      createDefaultProfile(false)
    );

    expect(mapped.xp).toBe(0);
    expect(mapped.streak).toBe(0);
    expect(mapped.hearts).toBe(0);
    expect(mapped.level).toBe(0);
    expect(mapped.streakFreeze).toBe(0);
    expect(mapped.dailyGoal).toBe(0);
  });
});
