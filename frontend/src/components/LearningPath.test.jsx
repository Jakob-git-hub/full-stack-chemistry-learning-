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
    expect(screen.getByText("Carbonylchemie")).toBeInTheDocument();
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

  describe("im langen Pfad", () => {
    const lesson = (id, topic) => ({ id, title: id, topic, category: "Organische Chemie", theory: "Text.", challenge: { type: "quiz", question: "?", options: [{ id: "a", text: "A" }] } });
    const topics = ["o-bindung", "o-nomenklatur", "o-gruppen", "o-isomerie", "o-stereo", "o-effekte", "o-radikal", "o-sn", "o-elim", "o-addition"];
    const lessons = [...BASE_LESSONS, ...topics.map((topic) => lesson(`zu ${topic}`, topic))];
    const done = (...ids) => ids.map((lessonId) => ({ lessonId }));
    const chapter = (name) => screen.getByRole("button", { name });
    const base = done("demo-1", "demo-2", "demo-3");

    it("ist nur das Kapitel offen, in dem es weitergeht", () => {
      path({ lessons, completed: base });
      expect(chapter(/^Grundlagen der Organik/)).toHaveAttribute("aria-expanded", "true");
      expect(chapter(/^Erste Moleküle.*3 von 3/)).toHaveAttribute("aria-expanded", "false");
      expect(chapter(/^Reaktionsmechanismen.*0 von 4/)).toHaveAttribute("aria-expanded", "false");
      expect(screen.getByRole("button", { name: "Lektion starten: zu o-bindung" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Lektion starten: zu o-sn" })).not.toBeInTheDocument();
      expect(screen.getByText("3 von 13 Lektionen geschafft")).toBeInTheDocument();
    });

    it("öffnet und schließt Kapitel auf Wunsch", () => {
      path({ lessons, completed: base });
      fireEvent.click(chapter(/^Reaktionsmechanismen/));
      expect(screen.getByRole("button", { name: "Lektion starten: zu o-sn" })).toBeInTheDocument();
      fireEvent.click(chapter(/^Grundlagen der Organik/));
      expect(screen.queryByRole("button", { name: "Lektion starten: zu o-bindung" })).not.toBeInTheDocument();
    });

    it("öffnet auch das Kapitel, aus dem man gerade kommt", () => {
      path({ lessons, completed: base, arrivedId: "zu o-sn" });
      expect(chapter(/^Reaktionsmechanismen/)).toHaveAttribute("aria-expanded", "true");
    });

    it("sagt, wo die nächste Lektion liegt und was man danach kann", () => {
      path({ lessons, completed: [...base, ...done("zu o-bindung")] });
      expect(screen.getByText("Grundlagen der Organik · Lektion 2 von 6")).toBeInTheDocument();
      expect(screen.getByText("Aus einem Namen die Struktur zeichnen")).toBeInTheDocument();
    });

    const search = () => screen.getByRole("searchbox", { name: "Lektion suchen" });

    it("zeigt bei der Suche nur die passenden Lektionen mit ihrem Kapitel", () => {
      path({ lessons, completed: base });
      fireEvent.change(search(), { target: { value: "Methanol" } });
      expect(screen.getAllByRole("button", { name: /^Lektion (starten|wiederholen):/ })).toHaveLength(1);
      expect(screen.getByRole("button", { name: "Lektion wiederholen: Methanol aufbauen" })).toBeInTheDocument();
      expect(screen.getByText(/^Erste Moleküle/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Grundlagen der Organik/ })).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("1 Treffer für „Methanol“.");
    });

    it("sagt bei keinem Treffer, was man tun kann", () => {
      path({ lessons, completed: base });
      fireEvent.change(search(), { target: { value: "Xylophon" } });
      expect(screen.getByText("Zu „Xylophon“ gibt es keine Lektion. Such nach einem Namen, einer Formel oder einem Thema.")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("Keine Lektion passt zu „Xylophon“.");
    });

    it("bringt nach dem Leeren die Kapitel zurück, ein offenes bleibt offen", () => {
      path({ lessons, completed: base });
      fireEvent.click(chapter(/^Reaktionsmechanismen/));
      fireEvent.change(search(), { target: { value: "Methanol" } });
      expect(screen.queryByRole("button", { name: /^Reaktionsmechanismen/ })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Suche leeren" }));
      expect(search()).toHaveValue("");
      expect(search()).toHaveFocus();
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      expect(chapter(/^Reaktionsmechanismen/)).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("button", { name: "Lektion starten: zu o-sn" })).toBeInTheDocument();
    });

    it("leert die Suche mit Escape und behält den Fokus im Feld", () => {
      path({ lessons, completed: base });
      search().focus();
      fireEvent.change(search(), { target: { value: "Methanol" } });
      fireEvent.keyDown(search(), { key: "Escape" });
      expect(search()).toHaveValue("");
      expect(search()).toHaveFocus();
      expect(chapter(/^Grundlagen der Organik/)).toHaveAttribute("aria-expanded", "true");
    });

    it("startet einen Treffer wie einen Eintrag im Kapitel", () => {
      const onStart = vi.fn();
      path({ lessons, onStart });
      fireEvent.change(search(), { target: { value: "Methanol" } });
      fireEvent.click(screen.getByRole("button", { name: "Lektion starten: Methanol aufbauen" }));
      expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ id: "demo-2" }));
    });
  });

  it("hat im kurzen Pfad kein Suchfeld", () => {
    path({});
    expect(screen.queryByRole("searchbox", { name: "Lektion suchen" })).not.toBeInTheDocument();
  });

  it("zeigt Gästen, welche Kapitel mit Account dazukommen", () => {
    path({ onRegister: vi.fn(), onLogin: vi.fn() });
    expect(screen.getByText(/kommen 7 Kapitel dazu/)).toBeInTheDocument();
    expect(screen.getByText("Carbonylchemie")).toBeInTheDocument();
  });
});
