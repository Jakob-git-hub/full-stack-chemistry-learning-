import { describe, expect, it } from "vitest";
import {
  createDefaultProfile,
  createProfileDocument,
  mapProfileDocument,
} from "./profileData";

describe("profile data helpers", () => {
  it("creates defaults with the requested demo-mode setting", () => {
    expect(createDefaultProfile(true)).toMatchObject({
      xp: 0,
      hearts: 3,
      level: 1,
      isAdmin: false,
      settings: { demoMode: true },
    });
    expect(createDefaultProfile(false).settings.demoMode).toBe(false);
    expect(createDefaultProfile(false).isAdmin).toBe(false);
  });

  it("creates the Appwrite document from shared defaults", () => {
    expect(createProfileDocument("user-1")).toEqual({
      user_id: "user-1",
      xp: 0,
      streak: 0,
      hearts: 3,
      level: 1,
      completed_lessons: "[]",
      streak_freeze: 0,
      daily_goal: 50,
      is_admin: false,
      settings: JSON.stringify({
        sound: true,
        notifications: true,
        language: "de",
        demoMode: false,
      }),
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
      isAdmin: false,
      completedLessons: [
        {
          lessonId: "lesson-1",
          completedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
  });

  it("maps is_admin from a stored profile document", () => {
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

    expect(mapped.isAdmin).toBe(true);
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
        is_admin: false,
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
