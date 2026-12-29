import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import LevelProgress from "./LevelProgress";

const progress = () => Number(screen.getByRole("progressbar").getAttribute("aria-valuenow"));

describe("LevelProgress", () => {
  it("zeigt Level, fehlende XP und Fortschritt", () => {
    render(<LevelProgress level={2} xp={150} />);
    expect(screen.getByRole("heading", { name: "Level 2" })).toBeInTheDocument();
    expect(screen.getByText(/50 XP bis Level 3/)).toBeInTheDocument();
    expect(progress()).toBe(50);
  });

  it("steht bei Level 1 ohne XP auf null", () => {
    render(<LevelProgress level={1} xp={0} />);
    expect(screen.getByText(/100 XP bis Level 2/)).toBeInTheDocument();
    expect(progress()).toBe(0);
  });

  it("ist voll, wenn die XP für das nächste Level schon reichen", () => {
    render(<LevelProgress level={2} xp={200} />);
    expect(screen.getByText(/0 XP bis Level 3/)).toBeInTheDocument();
    expect(progress()).toBe(100);
  });
});
