import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { deleteAccount } from "../../services/profileApi";
import Settings from "./Settings";

vi.mock("../../services/profileApi", () => ({ deleteAccount: vi.fn() }));

const baseProps = {
  profile: { userId: "Testnutzer", settings: { sound: true, demoMode: true } },
  user: null,
  updateSettings: vi.fn().mockResolvedValue({}),
  resetProgress: vi.fn().mockResolvedValue({}),
  onLogin: vi.fn(),
  onLogout: vi.fn(),
};

describe("Settings – Appwrite-Verbindung (#174)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("zeigt keinen Knopf mehr zum Umschalten des Modus", () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "");
    render(<Settings {...baseProps} />);

    expect(screen.queryByRole("button", { name: "Zum Appwrite-Modus wechseln" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Zum Demo-Modus wechseln" })).not.toBeInTheDocument();
  });

  it("zeigt Demo-Modus als aktiv, wenn VITE_APPWRITE_PROJECT_ID leer ist", () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "");
    render(<Settings {...baseProps} />);

    expect(screen.getByText(/Demo-Modus ist aktiv/)).toBeInTheDocument();
  });

  it("zeigt Demo-Modus als inaktiv, wenn VITE_APPWRITE_PROJECT_ID gesetzt ist", () => {
    vi.stubEnv("VITE_APPWRITE_PROJECT_ID", "test-project");
    render(<Settings {...baseProps} />);

    expect(screen.getByText(/Demo-Modus ist inaktiv/)).toBeInTheDocument();
  });
});

describe("Settings – Account löschen", () => {
  const user = { $id: "u1", name: "Ada", email: "a@b.de" };
  const confirm = (password) => {
    fireEvent.click(screen.getByRole("button", { name: "Account löschen" }));
    fireEvent.change(screen.getByLabelText("Passwort zur Bestätigung"), { target: { value: password } });
    fireEvent.submit(screen.getByRole("dialog").querySelector("form"));
  };

  beforeEach(() => vi.clearAllMocks());

  it("löscht erst nach dem Passwort und meldet danach ab", async () => {
    deleteAccount.mockResolvedValue();
    const onAccountDeleted = vi.fn();
    render(<Settings {...baseProps} user={user} onAccountDeleted={onAccountDeleted} />);
    confirm("geheim123");
    expect(await screen.findByText("Dein Account ist gelöscht")).toBeInTheDocument();
    expect(deleteAccount).toHaveBeenCalledWith("u1", "geheim123");
    expect(onAccountDeleted).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Zur Startseite" }));
    expect(onAccountDeleted).toHaveBeenCalled();
  });

  it("sagt, wenn das Passwort nicht stimmt", async () => {
    deleteAccount.mockRejectedValue(Object.assign(new Error("x"), { status: 403 }));
    render(<Settings {...baseProps} user={user} />);
    confirm("falsch");
    expect(await screen.findByRole("alert")).toHaveTextContent("Das Passwort stimmt nicht.");
  });

  it("gibt es ohne Account nicht", () => {
    render(<Settings {...baseProps} />);
    expect(screen.queryByRole("button", { name: "Account löschen" })).not.toBeInTheDocument();
  });
});
