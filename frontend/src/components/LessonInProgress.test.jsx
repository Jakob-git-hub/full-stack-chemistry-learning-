import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import LessonInProgress from "./LessonInProgress";

// MoleculeBuilder mocken (verwendet SVG und wäre im Test schwer zu rendern)
vi.mock("./MoleculeBuilder", () => ({
  default: function MoleculeBuilderMock({ draft, onChange, onComplete, onProgress, onReadManual }) {
    return (
      <div data-testid="molecule-builder" data-draft={draft?.atoms.length ?? 0}>
        <button onClick={() => onProgress?.(0.5)}>halb fertig</button>
        <button onClick={() => onProgress?.(0.1)}>wieder weniger</button>
        <button onClick={() => onChange?.({ atoms: [{ id: "atom-0", type: "carbon", x: 1, y: 2 }], bonds: [] })}>
          Atom setzen
        </button>
        <button onClick={onReadManual}>Anleitung</button>
        <button data-testid="challenge-complete" onClick={() => onComplete?.(30)}>
          Challenge abschließen
        </button>
      </div>
    );
  },
}));

const profileMock = vi.hoisted(() => ({
  loseHeart: vi.fn().mockResolvedValue(2),
  recordPractice: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../context/UserProfileContext", () => ({
  useUserProfile: () => ({
    profile: { xp: 0, streak: 0, hearts: 3, level: 1 },
    loseHeart: profileMock.loseHeart,
    recordPractice: profileMock.recordPractice,
    addXp: vi.fn().mockResolvedValue({ newXp: 30, newLevel: 1, leveledUp: false }),
  }),
}));

const quizChallenge = {
  type: "quiz",
  question: "Welche Formel hat Wasser?",
  options: [
    { id: "wrong", text: "CO₂" },
    { id: "right", text: "H₂O" },
  ],
  correct_option_id: "right",
  explanation: "Wasser hat zwei Wasserstoffatome und ein Sauerstoffatom.",
};

const defaultProps = {
  lesson: {
    id: "lesson-1",
    title: "Methan",
    category: "Organic Chemistry",
    theory: "Methan (CH₄) ist das einfachste Alkane.\n\n💡 Wusstest du schon? Methan ist ein Treibhausgas.",
    challenge: { question: "Baue Methan", target_smiles: "C" },
  },
  onComplete: vi.fn(),
  onPause: vi.fn(),
  onResume: vi.fn(),
  onBack: vi.fn(),
};

describe("LessonInProgress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const progress = () => Number(screen.getByRole("progressbar").getAttribute("aria-valuenow"));

  it("rendert die während-Lektion-Ansicht mit Theorie und Challenge", () => {
    render(<LessonInProgress {...defaultProps} />);
    expect(screen.getByText("Methan")).toBeInTheDocument();
    expect(screen.getByText("Organische Chemie")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Losbauen" }));
    expect(screen.getByText(/Molekül-Baukasten/i)).toBeInTheDocument();
    expect(screen.getByTestId("molecule-builder")).toBeInTheDocument();
  });

  it("zeigt Fortschritt ab dem ersten Schritt und lässt ihn nur wachsen", () => {
    render(<LessonInProgress {...defaultProps} />);
    const start = progress();
    expect(start).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Losbauen" }));
    const read = progress();
    expect(read).toBeGreaterThan(start);
    fireEvent.click(screen.getByText("halb fertig"));
    const half = progress();
    expect(half).toBeGreaterThan(read);
    expect(half).toBeLessThan(100);
    fireEvent.click(screen.getByText("wieder weniger"));
    expect(progress()).toBe(half);
  });

  it("zeigt die Herzen-Anzeige an", () => {
    render(<LessonInProgress {...defaultProps} />);
    expect(screen.getByText("3 von 3 Herzen")).toBeInTheDocument();
  });

  it("ruft onBack auf", () => {
    render(<LessonInProgress {...defaultProps} />);
    fireEvent.click(screen.getByTitle("Zurück zum Lernpfad"));
    expect(defaultProps.onBack).toHaveBeenCalled();
  });

  it("schaltet Pause ein/aus", () => {
    render(<LessonInProgress {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByText(/Lektion pausiert/i)).toBeInTheDocument();
    expect(defaultProps.onPause).toHaveBeenCalled();
    fireEvent.click(screen.getByText(/Weiterlernen/));
    expect(defaultProps.onResume).toHaveBeenCalled();
  });

  it("rendert den 'Wusstest du?'-Callout", () => {
    render(<LessonInProgress {...defaultProps} />);
    expect(screen.getByText(/Wusstest du schon/i)).toBeInTheDocument();
    expect(screen.getByText(/Treibhausgas/i)).toBeInTheDocument();
  });

  it("ruft onComplete mit XP auf, wenn Challenge abgeschlossen wird", async () => {
    render(<LessonInProgress {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: "Losbauen" }));
    fireEvent.click(screen.getByTestId("challenge-complete"));
    await new Promise((r) => setTimeout(r, 0));
    expect(defaultProps.onComplete).toHaveBeenCalledWith(30, undefined, undefined);
  });

  it("merkt sich ein angefangenes Molekül und macht dort weiter", () => {
    const { unmount } = render(<LessonInProgress {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: "Losbauen" }));
    expect(screen.getByTestId("molecule-builder")).toHaveAttribute("data-draft", "0");
    fireEvent.click(screen.getByText("Atom setzen"));
    unmount();

    render(<LessonInProgress {...defaultProps} />);
    expect(screen.getByTestId("molecule-builder")).toHaveAttribute("data-draft", "1");
  });

  it("macht nach dem Verlassen beim selben Schritt weiter", () => {
    const { unmount } = render(<LessonInProgress {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: "Losbauen" }));
    unmount();

    render(<LessonInProgress {...defaultProps} />);
    expect(screen.getByTestId("molecule-builder")).toHaveAttribute("data-draft", "0");
  });

  it("öffnet die Anleitung über dem Baukasten, ohne ihn zu verlassen", () => {
    render(<LessonInProgress {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: "Losbauen" }));
    fireEvent.click(screen.getByText("Anleitung"));
    expect(within(screen.getByRole("dialog")).getByText(/Treibhausgas/)).toBeInTheDocument();
    expect(screen.getByTestId("molecule-builder")).toBeInTheDocument();
  });

  it("bietet nach einem Speicherfehler einen neuen Versuch an", () => {
    const retry = vi.fn();
    render(<LessonInProgress {...defaultProps} error={{ message: "Nicht gespeichert.", retry }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Nicht gespeichert.");
    fireEvent.click(screen.getByRole("button", { name: "Erneut speichern" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("zeigt bei langsamem Server, dass gespeichert wird", async () => {
    let saved;
    const onComplete = vi.fn(() => new Promise((resolve) => (saved = resolve)));
    render(<LessonInProgress {...defaultProps} lesson={{ id: "lesetext", title: "Lesen", theory: "Text." }} onComplete={onComplete} />);
    fireEvent.click(screen.getByRole("button", { name: "Lektion abschließen" }));
    expect(await screen.findByRole("button", { name: "Speichere …" })).toBeDisabled();
    await act(async () => saved());
    expect(screen.getByRole("button", { name: "Lektion abschließen" })).toBeEnabled();
  });

  it("sagt beim Wiederholen, dass die XP gleich bleiben", () => {
    render(<LessonInProgress {...defaultProps} alreadyDone />);
    expect(screen.getByText(/bleiben deine XP gleich/)).toBeInTheDocument();
  });

  it("merkt sich eine falsche Quizantwort mit der Stelle unter den Abschnitten", async () => {
    // Der leere Theorieabschnitt fällt weg, die Frage steht danach an Platz 1.
    const lesson = {
      id: "wasser",
      title: "Wasser",
      sections: [
        { type: "theory", content: "" },
        { type: "challenge", challenge: quizChallenge },
      ],
    };
    render(<LessonInProgress {...defaultProps} lesson={lesson} />);
    fireEvent.click(screen.getByRole("radio", { name: "CO₂" }));
    fireEvent.click(screen.getByRole("button", { name: "Antwort prüfen" }));
    await waitFor(() => expect(profileMock.recordPractice).toHaveBeenCalledWith([{ lessonId: "wasser", section: 1, correct: false }]));
    expect(profileMock.loseHeart).toHaveBeenCalledOnce();
  });

  it("merkt sich eine falsche Antwort bei einer Lektion mit nur einer Aufgabe ohne Stelle", async () => {
    render(<LessonInProgress {...defaultProps} lesson={{ id: "einzel", title: "Einzel", challenge: quizChallenge }} />);
    fireEvent.click(screen.getByRole("radio", { name: "CO₂" }));
    fireEvent.click(screen.getByRole("button", { name: "Antwort prüfen" }));
    await waitFor(() => expect(profileMock.recordPractice).toHaveBeenCalledWith([{ lessonId: "einzel", section: null, correct: false }]));
  });

  it("lässt die Lektion weiterlaufen, wenn sich eine Antwort nicht merken lässt", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    profileMock.recordPractice.mockRejectedValueOnce(new Error("offline"));
    render(<LessonInProgress {...defaultProps} lesson={{ id: "einzel", title: "Einzel", challenge: quizChallenge }} />);
    fireEvent.click(screen.getByRole("radio", { name: "CO₂" }));
    fireEvent.click(screen.getByRole("button", { name: "Antwort prüfen" }));
    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(profileMock.loseHeart).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).toBeNull();
    warn.mockRestore();
  });

  it("hat für eine leere Lektion einen Ausweg", () => {
    render(<LessonInProgress {...defaultProps} lesson={{ id: "leer", title: "Leer" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Andere Lektion wählen" }));
    expect(defaultProps.onBack).toHaveBeenCalled();
  });
});
