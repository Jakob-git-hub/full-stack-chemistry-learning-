import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import Curriculum from "./Curriculum";
import { CURRICULUM } from "../../data/curriculum";

const lessonFor = (topic, status) => ({
  id: `lesson-${topic}`,
  title: `Lektion zu ${topic}`,
  topic,
  status,
});

describe("Curriculum", () => {
  it("zeigt ohne Lektionen null von allen Themen und schlägt das erste Thema vor", () => {
    render(<Curriculum lessons={[]} onCreate={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Lehrplan" })).toBeInTheDocument();
    expect(screen.getByText(`0 von ${CURRICULUM.length} Themen veröffentlicht`)).toBeInTheDocument();
    expect(screen.getByText("Nächstes Thema")).toBeInTheDocument();
    expect(screen.getByText(CURRICULUM[0].title, { selector: "p" })).toBeInTheDocument();
  });

  it("ruft onCreate mit dem vorgeschlagenen Thema auf", () => {
    const onCreate = vi.fn();
    render(<Curriculum lessons={[]} onCreate={onCreate} />);

    fireEvent.click(screen.getByRole("button", { name: "Lektion erstellen" }));

    expect(onCreate).toHaveBeenCalledWith(CURRICULUM[0]);
  });

  it("zeigt den Status eines Themas mit Entwurf", () => {
    const topic = CURRICULUM[0];
    render(<Curriculum lessons={[lessonFor(topic.id, "draft")]} onCreate={vi.fn()} />);

    expect(screen.getByText(`Niveau ${topic.level} · Entwurf`)).toBeInTheDocument();
    expect(screen.getByText("0 von " + CURRICULUM.length + " Themen veröffentlicht, 1 als Entwurf")).toBeInTheDocument();
  });

  it("meldet, wenn alle Themen eine Lektion haben, und schlägt kein Thema vor", () => {
    const lessons = CURRICULUM.map((topic) => lessonFor(topic.id, "published"));
    render(<Curriculum lessons={lessons} onCreate={vi.fn()} />);

    expect(screen.getByText("Alle Themen haben eine Lektion.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lektion erstellen" })).not.toBeInTheDocument();
    expect(screen.queryByText("Nächstes Thema")).not.toBeInTheDocument();
  });

  it("bietet bei einem veröffentlichten Thema „Weitere Lektion“ an", () => {
    const topic = CURRICULUM[0];
    render(<Curriculum lessons={[lessonFor(topic.id, "published")]} onCreate={vi.fn()} />);

    const row = screen.getByText(topic.title, { selector: "li *" }).closest("li");
    expect(within(row).getByText(`Niveau ${topic.level} · veröffentlicht`)).toBeInTheDocument();
    expect(within(row).getByText("Weitere Lektion")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: `Weitere Lektion: ${topic.title}` })).toBeInTheDocument();
  });

  it("ruft onCreate mit einem Thema aus der Bereichsliste auf", () => {
    const onCreate = vi.fn();
    render(<Curriculum lessons={[]} onCreate={onCreate} />);

    const topic = CURRICULUM[2];
    fireEvent.click(screen.getByRole("button", { name: `Erstellen: ${topic.title}` }));

    expect(onCreate).toHaveBeenCalledWith(topic);
  });
});
