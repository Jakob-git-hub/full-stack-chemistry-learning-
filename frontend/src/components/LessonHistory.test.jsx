import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import LessonHistory from "./LessonHistory";

const context = {};
vi.mock("../context/UserProfileContext", () => ({ useUserProfile: () => context }));

const lesson = (id, title, category = "Organic Chemistry") => ({
  id, title, category, challenge: { type: "molecule_builder", target_smiles: "C" },
});
const done = (lessonId, day, extra = {}) => ({
  lessonId, completedAt: `2024-01-${day}T10:00:00Z`, score: 100, xpEarned: 30, heartsRemaining: 2, timeSpentSeconds: 95, ...extra,
});
const LESSONS = [lesson("a", "Methan aufbauen"), lesson("b", "Wasser aufbauen", "Inorganic Chemistry")];
const names = () => screen.getAllByRole("heading", { level: 2 }).map((node) => node.textContent);

describe("LessonHistory", () => {
  beforeEach(() => {
    context.profile = { xp: 60, completedLessons: [done("a", "03"), done("b", "05")] };
  });

  it("listet Lektionen mit Datum, Zeit, Herzen und XP, die neueste zuerst", () => {
    render(<LessonHistory allLessons={LESSONS} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("2 Lektionen geschafft");
    expect(screen.getByText("60 XP in 3 Minuten")).toBeInTheDocument();
    expect(names()).toEqual(["Wasser", "Methan"]);
    expect(screen.getByText(/5\. Jan\. 2024/)).toBeInTheDocument();
    expect(screen.getAllByText("1:35 Min.")).toHaveLength(2);
  });

  it("verliert beim Wiederholen keine XP", () => {
    context.profile = { xp: 30, completedLessons: [done("a", "03", { xpEarned: 0 })] };
    render(<LessonHistory allLessons={LESSONS} />);
    expect(screen.getByText("30 XP in 2 Minuten")).toBeInTheDocument();
    expect(screen.queryByText(/· 0 XP/)).not.toBeInTheDocument();
  });

  it("filtert nach Bereich", () => {
    render(<LessonHistory allLessons={LESSONS} />);
    fireEvent.click(screen.getByRole("button", { name: "Anorganische Chemie" }));
    expect(names()).toEqual(["Wasser"]);
    fireEvent.click(screen.getByRole("button", { name: "Alle" }));
    expect(names()).toHaveLength(2);
  });

  it("wiederholt eine Lektion", () => {
    const onRetry = vi.fn();
    render(<LessonHistory allLessons={LESSONS} onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Wiederholen: Methan aufbauen" }));
    expect(onRetry).toHaveBeenCalledWith(LESSONS[0]);
  });

  it("behält Lektionen, die es im Lernpfad nicht mehr gibt", () => {
    context.profile = { completedLessons: [done("weg", "02", { title: "Ozon aufbauen", category: "Analytical" })] };
    render(<LessonHistory allLessons={LESSONS} />);
    expect(names()).toEqual(["Ozon"]);
    expect(screen.queryByRole("button", { name: /Wiederholen/ })).not.toBeInTheDocument();
  });

  it("zeigt bei vielen Einträgen erst die neuesten", () => {
    const many = Array.from({ length: 15 }, (_, i) => lesson(`m${i}`, `Molekül ${i}`));
    context.profile = { completedLessons: many.map(({ id }, i) => done(id, String(i + 10))) };
    render(<LessonHistory allLessons={many} />);
    expect(names()).toHaveLength(12);
    fireEvent.click(screen.getByRole("button", { name: "Alle 15 zeigen" }));
    expect(names()).toHaveLength(15);
  });

  it("führt ohne Einträge zur ersten Lektion", () => {
    const onRetry = vi.fn();
    context.profile = { completedLessons: [] };
    render(<LessonHistory allLessons={LESSONS} onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Erste Lektion starten" }));
    expect(onRetry).toHaveBeenCalledWith(LESSONS[0]);
  });
});
