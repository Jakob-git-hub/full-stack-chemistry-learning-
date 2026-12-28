import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MoleculeBuilder from "./MoleculeBuilder";

const nativePointerEvent = window.PointerEvent;

beforeEach(() => {
  window.PointerEvent ??= window.MouseEvent;
});

afterEach(() => {
  window.PointerEvent = nativePointerEvent;
  vi.useRealTimers();
});

const challenge = {
  question: "Baue ein Kohlenstoffatom.",
  palette_atoms: [{ type: "carbon", symbol: "C", name: "Kohlenstoff" }],
};

describe("MoleculeBuilder mobile interactions", () => {
  it("starts with a clean canvas for a new lesson attempt", () => {
    const { container, rerender } = render(
      <MoleculeBuilder key="attempt-1" challenge={challenge} />
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Kohlenstoff hinzufügen" })
    );
    expect(container.querySelectorAll("g[transform]")).toHaveLength(1);

    rerender(
      <MoleculeBuilder key="attempt-2" challenge={challenge} />
    );

    expect(container.querySelectorAll("g[transform]")).toHaveLength(0);
  });

  it("uses a responsive canvas and touch-friendly atom controls", () => {
    const { container } = render(<MoleculeBuilder challenge={challenge} />);
    const canvas = container.querySelector("svg");

    expect(canvas).toHaveAttribute("viewBox", "0 0 700 500");
    expect(canvas).toHaveClass("w-full", "touch-none");
    expect(
      screen.getByRole("button", { name: "Kohlenstoff hinzufügen" })
    ).toBeInTheDocument();
  });

  it("drags atoms using scaled pointer coordinates", () => {
    const { container } = render(<MoleculeBuilder challenge={challenge} />);
    const canvas = container.querySelector("svg");
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 350,
      bottom: 250,
      width: 350,
      height: 250,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    fireEvent.click(screen.getByRole("button", { name: "Kohlenstoff hinzufügen" }));
    const atom = canvas.querySelector("g[transform]");
    expect(atom).not.toBeNull();
    fireEvent.pointerDown(atom, { pointerId: 1, clientX: 175, clientY: 125 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 200, clientY: 150 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });

    expect(atom).toHaveAttribute("transform", "translate(400,320)");
  });

  it("guides the user through selecting two atoms to create a bond", () => {
    const { container } = render(<MoleculeBuilder challenge={challenge} />);
    const canvas = container.querySelector("svg");
    const paletteButton = screen.getByRole("button", {
      name: "Kohlenstoff hinzufügen",
    });

    fireEvent.click(paletteButton);
    fireEvent.click(paletteButton);
    const [firstAtom, secondAtom] = canvas.querySelectorAll("g[transform]");
    const bondModeButton = screen.getByRole("button", { name: /Atome verbinden/ });

    fireEvent.click(bondModeButton);
    expect(bondModeButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Wähle zuerst ein Atom aus.")).toBeInTheDocument();

    fireEvent.pointerDown(firstAtom, { pointerId: 1 });
    expect(screen.getByText("Wähle jetzt das zweite Atom.")).toBeInTheDocument();

    fireEvent.pointerDown(secondAtom, { pointerId: 2 });
    expect(canvas.querySelectorAll("line")).toHaveLength(1);
    expect(bondModeButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Wähle zuerst ein Atom aus.")).toBeInTheDocument();
  });

  it("preserves newly added and connected atoms while loading preplaced atoms", () => {
    const challengeWithPreplacedAtom = {
      ...challenge,
      preplaced_atoms: [{ type: "carbon", x: 200, y: 200 }],
    };
    const { container } = render(
      <MoleculeBuilder challenge={challengeWithPreplacedAtom} />
    );
    const canvas = container.querySelector("svg");
    const paletteButton = screen.getByRole("button", {
      name: "Kohlenstoff hinzufügen",
    });

    fireEvent.click(paletteButton);
    fireEvent.click(paletteButton);
    expect(canvas.querySelectorAll("g[transform]")).toHaveLength(3);

    fireEvent.click(screen.getByRole("button", { name: /Atome verbinden/ }));
    const atomsBefore = canvas.querySelectorAll("g[transform]");
    fireEvent.pointerDown(atomsBefore[0], { pointerId: 1 });
    fireEvent.pointerDown(atomsBefore[1], { pointerId: 2 });
    expect(canvas.querySelectorAll("line")).toHaveLength(1);
    expect(canvas.querySelectorAll("g[transform]")).toHaveLength(3);
  });

  it("creates and validates a double bond", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const doubleBondChallenge = {
      ...challenge,
      target_smiles: "C=C",
      target_atoms: [{ type: "carbon" }, { type: "carbon" }],
      target_bonds: 2,
    };
    const { container } = render(
      <MoleculeBuilder challenge={doubleBondChallenge} onComplete={onComplete} />
    );
    const canvas = container.querySelector("svg");
    const paletteButton = screen.getByRole("button", {
      name: "Kohlenstoff hinzufügen",
    });

    fireEvent.click(paletteButton);
    fireEvent.click(paletteButton);
    const [firstAtom, secondAtom] = canvas.querySelectorAll("g[transform]");
    fireEvent.click(screen.getByRole("button", { name: /Atome verbinden/ }));

    fireEvent.pointerDown(firstAtom, { pointerId: 1 });
    fireEvent.pointerDown(secondAtom, { pointerId: 2 });
    expect(canvas.querySelectorAll("line")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Doppelbindung" }));
    fireEvent.pointerDown(firstAtom, { pointerId: 3 });
    fireEvent.pointerDown(secondAtom, { pointerId: 4 });
    expect(canvas.querySelectorAll("line")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: /Überprüfen/ }));
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByText(/Richtig!/)).toBeInTheDocument();
    expect(onComplete).toHaveBeenCalledWith(30);
  });

  it("lehnt ein übervalentes Molekül ab (Kohlenstoff mit 5 Einfachbindungen)", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const overvalentChallenge = {
      question: "Baue die Zielstruktur.",
      palette_atoms: [
        { type: "carbon", symbol: "C", name: "Kohlenstoff" },
        { type: "hydrogen", symbol: "H", name: "Wasserstoff" },
      ],
      target_atoms: [
        { type: "carbon" },
        { type: "hydrogen" },
        { type: "hydrogen" },
        { type: "hydrogen" },
        { type: "hydrogen" },
        { type: "hydrogen" },
      ],
      target_bonds: 5,
    };
    const { container } = render(
      <MoleculeBuilder challenge={overvalentChallenge} onComplete={onComplete} />
    );
    const canvas = container.querySelector("svg");

    fireEvent.click(screen.getByRole("button", { name: "Kohlenstoff hinzufügen" }));
    for (let i = 0; i < 5; i++) {
      fireEvent.click(screen.getByRole("button", { name: "Wasserstoff hinzufügen" }));
    }
    const atoms = canvas.querySelectorAll("g[transform]");
    const carbon = atoms[0];

    fireEvent.click(screen.getByRole("button", { name: /Atome verbinden/ }));
    for (let i = 1; i <= 5; i++) {
      fireEvent.pointerDown(carbon, { pointerId: i * 2 - 1 });
      fireEvent.pointerDown(atoms[i], { pointerId: i * 2 });
    }

    fireEvent.click(screen.getByRole("button", { name: /Überprüfen/ }));
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByText(/Noch nicht ganz richtig/)).toBeInTheDocument();
  });

  it("akzeptiert die korrekte Ziel-SMILES (CCO = Ethanol)", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const ccoChallenge = {
      ...challenge,
      palette_atoms: [
        { type: "carbon", symbol: "C", name: "Kohlenstoff" },
        { type: "oxygen", symbol: "O", name: "Sauerstoff" },
      ],
      target_smiles: "CCO",
      target_atoms: [
        { type: "carbon" },
        { type: "carbon" },
        { type: "oxygen" },
      ],
      target_bonds: 2,
    };
    const { container } = render(
      <MoleculeBuilder challenge={ccoChallenge} onComplete={onComplete} />
    );
    const canvas = container.querySelector("svg");

    fireEvent.click(screen.getByRole("button", { name: "Kohlenstoff hinzufügen" }));
    fireEvent.click(screen.getByRole("button", { name: "Kohlenstoff hinzufügen" }));
    fireEvent.click(screen.getByRole("button", { name: "Sauerstoff hinzufügen" }));
    const [firstAtom, secondAtom, oxygen] = canvas.querySelectorAll("g[transform]");

    fireEvent.click(screen.getByRole("button", { name: /Atome verbinden/ }));
    fireEvent.pointerDown(firstAtom, { pointerId: 1 });
    fireEvent.pointerDown(secondAtom, { pointerId: 2 });
    fireEvent.pointerDown(secondAtom, { pointerId: 3 });
    fireEvent.pointerDown(oxygen, { pointerId: 4 });

    fireEvent.click(screen.getByRole("button", { name: /Überprüfen/ }));
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByText(/Richtig!/)).toBeInTheDocument();
    expect(onComplete).toHaveBeenCalledWith(30);
  });

  it("lehnt konstitutionelle Isomere ab (COC statt CCO)", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const ccoChallenge = {
      ...challenge,
      palette_atoms: [
        { type: "carbon", symbol: "C", name: "Kohlenstoff" },
        { type: "oxygen", symbol: "O", name: "Sauerstoff" },
      ],
      target_smiles: "CCO",
      target_atoms: [
        { type: "carbon" },
        { type: "carbon" },
        { type: "oxygen" },
      ],
      target_bonds: 2,
    };
    const { container } = render(
      <MoleculeBuilder challenge={ccoChallenge} onComplete={onComplete} />
    );
    const canvas = container.querySelector("svg");

    // Baut COC (Dimethylether): C-O-C statt C-C-O
    fireEvent.click(screen.getByRole("button", { name: "Kohlenstoff hinzufügen" }));
    fireEvent.click(screen.getByRole("button", { name: "Sauerstoff hinzufügen" }));
    fireEvent.click(screen.getByRole("button", { name: "Kohlenstoff hinzufügen" }));
    const [firstCarbon, oxygen, secondCarbon] = canvas.querySelectorAll("g[transform]");

    fireEvent.click(screen.getByRole("button", { name: /Atome verbinden/ }));
    fireEvent.pointerDown(firstCarbon, { pointerId: 1 });
    fireEvent.pointerDown(oxygen, { pointerId: 2 });
    fireEvent.pointerDown(oxygen, { pointerId: 3 });
    fireEvent.pointerDown(secondCarbon, { pointerId: 4 });

    fireEvent.click(screen.getByRole("button", { name: /Überprüfen/ }));
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByText(/Noch nicht ganz richtig/)).toBeInTheDocument();
  });

  it("validiert einen Ring-Verschluss (Cyclohexan C1CCCCC1)", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const cyclohexaneChallenge = {
      question: "Baue Cyclohexan.",
      palette_atoms: [{ type: "carbon", symbol: "C", name: "Kohlenstoff" }],
      target_smiles: "C1CCCCC1",
      target_atoms: [
        { type: "carbon" },
        { type: "carbon" },
        { type: "carbon" },
        { type: "carbon" },
        { type: "carbon" },
        { type: "carbon" },
      ],
      target_bonds: 6,
    };
    const { container } = render(
      <MoleculeBuilder challenge={cyclohexaneChallenge} onComplete={onComplete} />
    );
    const canvas = container.querySelector("svg");
    const paletteButton = screen.getByRole("button", {
      name: "Kohlenstoff hinzufügen",
    });

    // 6 Atome hinzufügen
    for (let i = 0; i < 6; i++) {
      fireEvent.click(paletteButton);
    }
    const atoms = canvas.querySelectorAll("g[transform]");
    expect(atoms).toHaveLength(6);

    fireEvent.click(screen.getByRole("button", { name: /Atome verbinden/ }));

    // Kette verbinden: 0-1-2-3-4-5
    for (let i = 0; i < 5; i++) {
      fireEvent.pointerDown(atoms[i], { pointerId: i * 2 + 1 });
      fireEvent.pointerDown(atoms[i + 1], { pointerId: i * 2 + 2 });
    }
    // Ring schließen: 5-0
    fireEvent.pointerDown(atoms[5], { pointerId: 11 });
    fireEvent.pointerDown(atoms[0], { pointerId: 12 });

    expect(canvas.querySelectorAll("line")).toHaveLength(6);

    fireEvent.click(screen.getByRole("button", { name: /Überprüfen/ }));
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByText(/Richtig!/)).toBeInTheDocument();
    expect(onComplete).toHaveBeenCalledWith(30);
  });

  it("akzeptiert Methan mit expliziten Wasserstoffen in target_atoms und target_smiles C", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const methaneChallenge = {
      question: "Baue Methan.",
      palette_atoms: [
        { type: "carbon", symbol: "C", name: "Kohlenstoff" },
        { type: "hydrogen", symbol: "H", name: "Wasserstoff" },
      ],
      target_smiles: "C",
      target_atoms: [
        { type: "carbon" },
        { type: "hydrogen" },
        { type: "hydrogen" },
        { type: "hydrogen" },
        { type: "hydrogen" },
      ],
      target_bonds: 4,
    };
    const { container } = render(
      <MoleculeBuilder challenge={methaneChallenge} onComplete={onComplete} />
    );
    const canvas = container.querySelector("svg");

    fireEvent.click(screen.getByRole("button", { name: "Kohlenstoff hinzufügen" }));
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByRole("button", { name: "Wasserstoff hinzufügen" }));
    }
    const atoms = canvas.querySelectorAll("g[transform]");
    const carbon = atoms[0];

    fireEvent.click(screen.getByRole("button", { name: /Atome verbinden/ }));
    for (let i = 1; i <= 4; i++) {
      fireEvent.pointerDown(carbon, { pointerId: i * 2 - 1 });
      fireEvent.pointerDown(atoms[i], { pointerId: i * 2 });
    }

    fireEvent.click(screen.getByRole("button", { name: /Überprüfen/ }));
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByText(/Richtig!/)).toBeInTheDocument();
    expect(onComplete).toHaveBeenCalledWith(30);
  });
});

describe("MoleculeBuilder Rückmeldung, Löschen, Dreifachbindung und Halogene", () => {
  it("zeigt die Begründung neben der Überschrift, ohne sie zu wiederholen", () => {
    vi.useFakeTimers();
    render(<MoleculeBuilder challenge={{ question: "Ohne Ziel." }} />);

    fireEvent.click(screen.getByRole("button", { name: /Überprüfen/ }));
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByText("Keine Zielstruktur definiert.")).toBeInTheDocument();
    expect(screen.getByText("Noch nicht ganz richtig. Versuche es erneut.")).toBeInTheDocument();
    expect(screen.getAllByText(/Noch nicht ganz richtig/)).toHaveLength(1);
  });

  it("zeigt die Schwierigkeit als deutsches Label", () => {
    render(<MoleculeBuilder challenge={{ ...challenge, difficulty: "hard" }} />);

    expect(screen.getByText("Schwer")).toBeInTheDocument();
    expect(screen.queryByText("hard")).not.toBeInTheDocument();
  });

  it("löscht ein Atom über den Löschpunkt, ohne den Zeiger am Atom einzufangen", () => {
    const { container } = render(<MoleculeBuilder challenge={challenge} />);
    const canvas = container.querySelector("svg");
    const captureSpy = vi.fn();
    Element.prototype.setPointerCapture = captureSpy;

    try {
      fireEvent.click(screen.getByRole("button", { name: "Kohlenstoff hinzufügen" }));
      const atom = canvas.querySelector("g[transform]");
      const deleteDot = atom.querySelectorAll("circle")[1];

      fireEvent.pointerDown(deleteDot, { pointerId: 1 });
      expect(captureSpy).not.toHaveBeenCalled();

      fireEvent.click(deleteDot);
      expect(canvas.querySelectorAll("g[transform]")).toHaveLength(0);
    } finally {
      delete Element.prototype.setPointerCapture;
    }
  });

  it("zeichnet eine Dreifachbindung als drei Linien und akzeptiert C#C", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const alkyneChallenge = {
      ...challenge,
      target_smiles: "C#C",
      target_atoms: [{ type: "carbon" }, { type: "carbon" }],
      target_bonds: 3,
    };
    const { container } = render(
      <MoleculeBuilder challenge={alkyneChallenge} onComplete={onComplete} />
    );
    const canvas = container.querySelector("svg");
    const paletteButton = screen.getByRole("button", { name: "Kohlenstoff hinzufügen" });

    fireEvent.click(paletteButton);
    fireEvent.click(paletteButton);
    const [firstAtom, secondAtom] = canvas.querySelectorAll("g[transform]");

    fireEvent.click(screen.getByRole("button", { name: /Atome verbinden/ }));
    fireEvent.click(screen.getByRole("button", { name: "Dreifachbindung" }));
    fireEvent.pointerDown(firstAtom, { pointerId: 1 });
    fireEvent.pointerDown(secondAtom, { pointerId: 2 });
    expect(canvas.querySelectorAll("line")).toHaveLength(3);

    fireEvent.click(screen.getByRole("button", { name: /Überprüfen/ }));
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByText(/Richtig!/)).toBeInTheDocument();
    expect(onComplete).toHaveBeenCalledWith(30);
  });

  describe("Halogen-Ziel CCl", () => {
    const chloromethaneChallenge = {
      question: "Baue Chlormethan.",
      palette_atoms: [
        { type: "carbon", symbol: "C", name: "Kohlenstoff" },
        { type: "halogen", symbol: "Cl", name: "Chlor" },
        { type: "halogen", symbol: "Br", name: "Brom" },
      ],
      target_smiles: "CCl",
      target_atoms: [{ type: "carbon" }, { type: "halogen" }],
      target_bonds: 1,
    };

    function buildAndCheck(halogenName) {
      const onComplete = vi.fn();
      const { container } = render(
        <MoleculeBuilder challenge={chloromethaneChallenge} onComplete={onComplete} />
      );
      const canvas = container.querySelector("svg");

      fireEvent.click(screen.getByRole("button", { name: "Kohlenstoff hinzufügen" }));
      fireEvent.click(screen.getByRole("button", { name: `${halogenName} hinzufügen` }));
      const [carbon, halogen] = canvas.querySelectorAll("g[transform]");
      fireEvent.click(screen.getByRole("button", { name: /Atome verbinden/ }));
      fireEvent.pointerDown(carbon, { pointerId: 1 });
      fireEvent.pointerDown(halogen, { pointerId: 2 });
      fireEvent.click(screen.getByRole("button", { name: /Überprüfen/ }));
      act(() => {
        vi.advanceTimersByTime(300);
      });
      return onComplete;
    }

    it("akzeptiert das richtige Halogen (Chlor)", () => {
      vi.useFakeTimers();
      const onComplete = buildAndCheck("Chlor");

      expect(screen.getByText(/Richtig!/)).toBeInTheDocument();
      expect(onComplete).toHaveBeenCalledWith(30);
    });

    it("lehnt ein anderes Halogen (Brom) an derselben Stelle ab", () => {
      vi.useFakeTimers();
      const onComplete = buildAndCheck("Brom");

      expect(onComplete).not.toHaveBeenCalled();
      expect(
        screen.getByText("Die Struktur stimmt nicht mit der Ziel-SMILES überein.")
      ).toBeInTheDocument();
    });
  });
});
