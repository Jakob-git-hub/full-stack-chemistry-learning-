import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import App from "./App";

const quiz = vi.hoisted(() => ({
  id: "quiz-1",
  title: "Alkane",
  category: "Organische Chemie",
  theory: "Text",
  challenge: {
    type: "quiz",
    question: "Welches Alkan hat ein C?",
    options: [{ id: "a", text: "Methan" }, { id: "b", text: "Wasser" }],
    correct_option_id: "a",
  },
}));
const session = vi.hoisted(() => ({ user: null, profile: null, guestCompleted: [], answerDaily: null, recordPractice: null }));

vi.mock("./services/appwrite", () => ({
  fetchPublishedLessons: async () => [quiz],
  tracking: null,
  APPWRITE_CONFIG: {},
  client: { config: { project: "echt" } },
}));
vi.mock("./context/AuthContext", () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({ user: session.user, loading: false, logout: vi.fn() }),
}));
vi.mock("./context/UserProfileContext", () => ({
  UserProfileProvider: ({ children }) => children,
  useUserProfile: () => ({ ...session, guestCompleted: session.user ? [] : session.guestCompleted, loading: false }),
}));

const completedLessons = [{ lessonId: "quiz-1", completedAt: "2026-12-30T10:00:00.000Z" }];

describe("Üben mit Account", () => {
  beforeEach(() => {
    session.user = { $id: "u1", name: "A", labels: [] };
    session.profile = { hearts: 3, completedLessons, practice: {} };
    session.answerDaily = vi.fn().mockResolvedValue(undefined);
    session.recordPractice = vi.fn().mockResolvedValue(undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  const answerDaily = async (name) => {
    render(<App />);
    fireEvent.click(await screen.findByRole("radio", { name }));
    fireEvent.click(screen.getByRole("button", { name: "Antwort prüfen" }));
  };

  it.each([["Methan", true], ["Wasser", false]])("merkt sich die Tagesaufgabe als Übung: %s", async (name, correct) => {
    await answerDaily(name);
    await waitFor(() => expect(session.recordPractice).toHaveBeenCalledWith([{ lessonId: "quiz-1", section: null, correct }]));
    expect(session.answerDaily).toHaveBeenCalledOnce();
  });

  it("zeigt bei der Tagesaufgabe keinen Fehler, wenn nur das Merken scheitert", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    session.recordPractice = vi.fn().mockRejectedValue(new Error("offline"));
    await answerDaily("Wasser");
    await waitFor(() => expect(console.warn).toHaveBeenCalledWith("Übung konnte nicht gespeichert werden:", "offline"));
    expect(screen.queryByRole("button", { name: "Erneut versuchen" })).not.toBeInTheDocument();
  });

  it("zeigt Gästen keine Karte", async () => {
    session.user = null;
    session.profile = null;
    session.guestCompleted = completedLessons;
    render(<App />);
    await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" });
    expect(screen.queryByRole("button", { name: "Runde starten" })).not.toBeInTheDocument();
  });
});
