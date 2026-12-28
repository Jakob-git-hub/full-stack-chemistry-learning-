import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import LessonInProgress from "./LessonInProgress";

// MoleculeBuilder mocken (verwendet SVG und wäre im Test schwer zu rendern)
vi.mock("./MoleculeBuilder", () => ({
  default: function MoleculeBuilderMock({ challenge, onComplete }) {
    return (
      <div data-testid="molecule-builder">
        <span>{challenge?.question}</span>
        <button data-testid="challenge-complete" onClick={() => onComplete?.(30)}>
          Challenge abschließen
        </button>
      </div>
    );
  },
}));

vi.mock("../context/UserProfileContext", () => ({
  useUserProfile: () => ({
    profile: { xp: 0, streak: 0, hearts: 3, level: 1 },
    loseHeart: vi.fn().mockResolvedValue(2),
  }),
}));

const defaultProps = {
  lesson: {
    id: "lesson-1",
    title: "Methan",
    category: "Organic Chemistry",
    theory: "Methan (CH₄) ist das einfachste Alkane.\n\n💡 Wusstest du schon? Methan ist ein Treibhausgas.",
    challenge: { question: "Baue Methan", target_smiles: "C" },
  },
  onComplete: vi.fn(),
  onBack: vi.fn(),
};

const tutorial = (question, content) => ({
  type: "tutorial",
  question,
  steps: [{ title: "Schritt", content }],
});

const combinedLesson = {
  id: "combined-1",
  title: "Kombiniert",
  category: "Organic Chemistry",
  lesson_type: "combined",
  sections: [
    { id: "t1", title: "Einführung", type: "theory", content: "Theorie Text" },
    { id: "c1", title: "Aufgabe 1", type: "challenge", challenge: tutorial("Frage Eins", "Inhalt Eins") },
    { id: "c2", title: "Aufgabe 2", type: "challenge", challenge: tutorial("Frage Zwei", "Inhalt Zwei") },
  ],
};

describe("LessonInProgress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rendert die während-Lektion-Ansicht mit Theorie und Challenge", () => {
    render(<LessonInProgress {...defaultProps} />);
    expect(screen.getByText("Methan")).toBeInTheDocument();
    expect(screen.getByText("Organische Chemie")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Nächste ▶"));
    expect(screen.getByText(/Molekül-Baukasten/i)).toBeInTheDocument();
    expect(screen.getByTestId("molecule-builder")).toBeInTheDocument();
  });

  it("zeigt den Fortschrittsbalken an", () => {
    render(<LessonInProgress {...defaultProps} />);
    expect(screen.getByText("Lektion Fortschritt")).toBeInTheDocument();
    expect(screen.getByText("0%")).toBeInTheDocument();
  });

  it("zeigt Fortschritt und Abschnitt nur einmal an", () => {
    render(<LessonInProgress {...defaultProps} />);
    expect(screen.getAllByText("Abschnitt 1 von 2")).toHaveLength(1);
    expect(screen.queryByText("Abschnitt", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText("1 / 2")).not.toBeInTheDocument();
  });

  it("zeigt die Herzen-Anzeige an", () => {
    render(<LessonInProgress {...defaultProps} />);
    expect(screen.getByText(/3 \/ 3/)).toBeInTheDocument();
  });

  it("ruft onBack auf", () => {
    render(<LessonInProgress {...defaultProps} />);
    fireEvent.click(screen.getByTitle("Zurück zum Lernpfad"));
    expect(defaultProps.onBack).toHaveBeenCalled();
  });

  it("rendert den 'Wusstest du?'-Callout", () => {
    render(<LessonInProgress {...defaultProps} />);
    expect(screen.getByText(/Wusstest du schon/i)).toBeInTheDocument();
    expect(screen.getByText(/Treibhausgas/i)).toBeInTheDocument();
  });

  it("ruft onComplete mit XP auf, wenn Challenge abgeschlossen wird", async () => {
    render(<LessonInProgress {...defaultProps} />);
    fireEvent.click(screen.getByText("Nächste ▶"));
    fireEvent.click(screen.getByTestId("challenge-complete"));
    await new Promise((r) => setTimeout(r, 0));
    expect(defaultProps.onComplete).toHaveBeenCalledWith(30, undefined, undefined);
  });

  it("zeigt den Wusstest-du-Hinweis ohne Rest der Überschrift", () => {
    const lesson = {
      ...defaultProps.lesson,
      theory: "Text.\n\n💡 Wusstest du schon? Methan ist ein Treibhausgas.",
    };
    render(<LessonInProgress {...defaultProps} lesson={lesson} />);
    expect(screen.getByText("Methan ist ein Treibhausgas.")).toBeInTheDocument();
  });

  it("markiert einen Theorie-Abschnitt beim Weitergehen als erledigt", () => {
    render(<LessonInProgress {...defaultProps} />);
    expect(screen.getByText("0%")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Nächste ▶"));
    expect(screen.getByText("50%")).toBeInTheDocument();
  });

  it("zeigt bei kombinierten Lektionen die eigene Aktivität jedes Abschnitts", () => {
    const onComplete = vi.fn();
    render(<LessonInProgress lesson={combinedLesson} onComplete={onComplete} onBack={vi.fn()} />);

    fireEvent.click(screen.getByText("Nächste ▶"));
    expect(screen.getByText("Frage Eins")).toBeInTheDocument();
    expect(screen.getByText("Inhalt Eins")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Tutorial abschließen" }));
    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Nächste ▶"));
    expect(screen.queryByText("Frage Eins")).not.toBeInTheDocument();
    expect(screen.getByText("Frage Zwei")).toBeInTheDocument();
    expect(screen.getByText("Inhalt Zwei")).toBeInTheDocument();
  });

  it("ruft onComplete erst auf, wenn alle Aufgaben-Abschnitte erledigt sind", () => {
    const onComplete = vi.fn();
    render(<LessonInProgress lesson={combinedLesson} onComplete={onComplete} onBack={vi.fn()} />);

    fireEvent.click(screen.getByText("Nächste ▶"));
    fireEvent.click(screen.getByRole("button", { name: "Tutorial abschließen" }));
    fireEvent.click(screen.getByText("Nächste ▶"));
    fireEvent.click(screen.getByRole("button", { name: "Tutorial abschließen" }));
    expect(onComplete).toHaveBeenCalledWith(30, undefined, undefined);
  });

  it("verlangt übersprungene Aufgaben und zeigt Theorie nach der letzten Aufgabe", () => {
    const onComplete = vi.fn();
    const lesson = {
      id: "skip",
      title: "Mit Schluss",
      category: "X",
      // Gleiche IDs, wie sie bei generierten Lektionen vorkommen können
      sections: [
        { id: "s", type: "challenge", challenge: tutorial("Frage Eins", "Inhalt Eins") },
        { id: "s", type: "theory", content: "Zusammenfassung" },
      ],
    };
    render(<LessonInProgress lesson={lesson} onComplete={onComplete} onBack={vi.fn()} />);

    fireEvent.click(screen.getByText("Nächste ▶"));
    expect(screen.queryByRole("button", { name: "Lektion abschließen" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("offenen Aufgaben");

    fireEvent.click(screen.getByText("◀ Vorherige"));
    fireEvent.click(screen.getByRole("button", { name: "Tutorial abschließen" }));
    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Nächste ▶"));
    expect(screen.getByText("Zusammenfassung")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lektion abschließen" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("lässt eine Lektion mit Theorie als letztem Abschnitt abschließen", () => {
    const onComplete = vi.fn();
    render(
      <LessonInProgress
        lesson={{ id: "t", title: "Nur Theorie", category: "X", theory: "Nur Text." }}
        onComplete={onComplete}
        onBack={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Lektion abschließen" }));
    expect(onComplete).toHaveBeenCalledWith(30);
  });

  it("setzt bei jedem Quiz-Abschnitt einen frischen Zustand", () => {
    const quiz = (id) => ({
      id,
      type: "challenge",
      challenge: {
        type: "quiz",
        question: `Frage ${id}`,
        options: [
          { id: "a", text: "Antwort A" },
          { id: "b", text: "Antwort B" },
        ],
        correct_option_id: "a",
      },
    });
    render(
      <LessonInProgress
        lesson={{ id: "q", title: "Quiz", category: "X", sections: [quiz("q1"), quiz("q2")] }}
        onComplete={vi.fn()}
        onBack={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("radio", { name: "Antwort A" }));
    fireEvent.click(screen.getByRole("button", { name: "Antwort prüfen" }));
    fireEvent.click(screen.getByText("Nächste ▶"));
    expect(screen.getByText("Frage q2")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Antwort A" })).not.toBeDisabled();
  });

  it("zeigt für nicht darstellbare Aufgabentypen eine Meldung und lässt weitergehen", () => {
    const onComplete = vi.fn();
    const lesson = {
      id: "u",
      title: "Unbekannt",
      category: "X",
      sections: [
        { id: "u1", type: "challenge", challenge: { type: "reaction_arrow", question: "Pfeil" } },
        { id: "c2", type: "challenge", challenge: tutorial("Frage Zwei", "Inhalt Zwei") },
      ],
    };
    render(<LessonInProgress lesson={lesson} onComplete={onComplete} onBack={vi.fn()} />);

    expect(screen.getByText(/kann in der App noch nicht angezeigt werden/)).toBeInTheDocument();
    expect(screen.queryByTestId("molecule-builder")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Nächste ▶"));
    fireEvent.click(screen.getByRole("button", { name: "Tutorial abschließen" }));
    expect(onComplete).toHaveBeenCalledWith(30, undefined, undefined);
  });

  it("lässt eine Lektion abschließen, wenn der letzte Abschnitt nicht darstellbar ist", () => {
    const onComplete = vi.fn();
    const lesson = {
      id: "u2",
      title: "Unbekannt",
      category: "X",
      sections: [
        { id: "t", type: "theory", content: "Text" },
        { id: "u", type: "challenge", challenge: { type: "retrosynthesis", question: "Ziel" } },
      ],
    };
    render(<LessonInProgress lesson={lesson} onComplete={onComplete} onBack={vi.fn()} />);
    fireEvent.click(screen.getByText("Nächste ▶"));
    expect(screen.getByText(/kann in der App noch nicht angezeigt werden/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lektion abschließen" }));
    expect(onComplete).toHaveBeenCalledWith(30);
  });

  it("akzeptiert sections und challenge als JSON-String", () => {
    const lesson = {
      id: "s",
      title: "Als String",
      category: "X",
      sections: JSON.stringify([
        { id: "c1", type: "challenge", challenge: JSON.stringify(tutorial("Aus JSON", "Inhalt")) },
      ]),
    };
    render(<LessonInProgress lesson={lesson} onComplete={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByText("Aus JSON")).toBeInTheDocument();
  });

  it("stürzt bei ungültigem JSON nicht ab und lässt die Lektion abschließen", () => {
    const onComplete = vi.fn();
    const lesson = {
      id: "bad",
      title: "Kaputt",
      category: "X",
      theory: "Theorie bleibt sichtbar.",
      sections: "{kaputt",
      challenge: "{kaputt",
    };
    render(<LessonInProgress lesson={lesson} onComplete={onComplete} onBack={vi.fn()} />);
    expect(screen.getByText("Theorie bleibt sichtbar.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lektion abschließen" }));
    expect(onComplete).toHaveBeenCalledWith(30);
  });
});
