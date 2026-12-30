import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BASE_LESSONS } from "../data/baseLessons";
import LearningPath from "./LearningPath";

const path = (props) => render(<LearningPath lessons={BASE_LESSONS} onStart={vi.fn()} {...props} />);

describe("LearningPath", () => {
  it("sagt Gästen, dass es mit Account weitergeht", () => {
    const onRegister = vi.fn();
    path({ onRegister, onLogin: vi.fn() });
    expect(screen.getByRole("heading", { name: "Hier geht es weiter" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Account erstellen" }));
    expect(onRegister).toHaveBeenCalled();
  });

  it("führt Gäste nach der letzten offenen Lektion zum Account", () => {
    path({ completed: BASE_LESSONS.map(({ id }) => ({ lessonId: id })), onRegister: vi.fn(), onLogin: vi.fn() });
    expect(screen.getByRole("heading", { name: "Der Anfang sitzt" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Account erstellen" })).toHaveLength(1);
  });

  it("wirbt nicht für einen Account, wenn schon einer da ist", () => {
    path({});
    expect(screen.queryByText(/kostenlosen Account/)).not.toBeInTheDocument();
  });

  it("nennt den Schritt, bei dem es weitergeht", () => {
    path({ draft: { lessonId: "demo-2", sectionIndex: 1, atoms: [], bonds: [] } });
    expect(screen.getByText("Du bist bei Schritt 2 von 2.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Weiterlernen" })).toBeInTheDocument();
  });
});
