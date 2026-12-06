import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import Hero from "./Hero";

describe("Hero", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls onViewLearningPath when 'Lernpfad ansehen' is clicked", async () => {
    const onViewLearningPath = vi.fn();
    render(<Hero onStartLesson={vi.fn()} onViewLearningPath={onViewLearningPath} />);
    await screen.findByRole("button", { name: /Lernpfad ansehen/ });
    fireEvent.click(screen.getByRole("button", { name: /Lernpfad ansehen/ }));
    expect(onViewLearningPath).toHaveBeenCalledTimes(1);
  });

  it("does not crash or start a lesson when no onViewLearningPath is provided", async () => {
    const onStartLesson = vi.fn();
    render(<Hero onStartLesson={onStartLesson} />);
    await screen.findByRole("button", { name: /Lernpfad ansehen/ });
    fireEvent.click(screen.getByRole("button", { name: /Lernpfad ansehen/ }));
    expect(onStartLesson).not.toHaveBeenCalled();
  });

  it("calls onStartLesson when 'Erste Lektion starten' is clicked", async () => {
    const onStartLesson = vi.fn();
    render(<Hero onStartLesson={onStartLesson} />);
    await screen.findByRole("button", { name: /Erste Lektion starten/ });
    fireEvent.click(screen.getByRole("button", { name: /Erste Lektion starten/ }));
    expect(onStartLesson).toHaveBeenCalledTimes(1);
  });
});
