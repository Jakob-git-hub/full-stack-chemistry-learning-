import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import AuthForm from "./AuthForm";

// ---------------------------------------------------------------------------
// Mock des AuthContexts
// ---------------------------------------------------------------------------
const mockLogin = vi.fn();
const mockRegister = vi.fn();

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(() => ({
    login: mockLogin,
    register: mockRegister,
    error: null,
  })),
}));

function renderForm({ mode = "login", onSuccess } = {}) {
  return render(<AuthForm mode={mode} onSuccess={onSuccess} />);
}

describe("AuthForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLogin.mockResolvedValue({});
    mockRegister.mockResolvedValue({});
  });

  it("rendert das Login-Formular standardmäßig", () => {
    renderForm();
    expect(screen.getByText(/Willkommen zurück/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Name/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/E-Mail/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Passwort\s*$/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Passwort bestätigen/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Anmelden/i })).toBeInTheDocument();
  });

  it("rendert das Register-Formular mit Namen und Passwort-Bestätigung", () => {
    renderForm({ mode: "register" });
    expect(screen.getByRole("heading", { name: /Account erstellen/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Passwort bestätigen/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Account erstellen/i })).toBeInTheDocument();
  });

  it("wechselt den Modus über den Link unten", () => {
    const onSuccess = vi.fn();
    renderForm({ mode: "login", onSuccess });
    fireEvent.click(screen.getByRole("button", { name: /Registrieren/i }));
    expect(onSuccess).toHaveBeenCalledWith("switch");
    // Den tatsächlichen Modus-Wechsel übernimmt die Parent-Komponente via onSuccess("switch");
    // AuthForm selbst rendert im Login-Modus weiter (kein internes Name-Feld).
  });

  it("Register: blockiert bei nicht übereinstimmenden Passwörtern", async () => {
    renderForm({ mode: "register" });
    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: "Alice" } });
    fireEvent.change(screen.getByLabelText(/E-Mail/i), { target: { value: "a@b.de" } });
    fireEvent.change(screen.getByLabelText(/^Passwort\s*$/i), { target: { value: "geheim123" } });
    fireEvent.change(screen.getByLabelText(/Passwort bestätigen/i), { target: { value: "anders" } });
    fireEvent.click(screen.getByRole("button", { name: /Account erstellen/i }));
    expect(screen.getByText(/Passwörter stimmen nicht überein/i)).toBeInTheDocument();
    expect(mockRegister).not.toHaveBeenCalled();
  });

  it("Register: blockiert bei Passwort kürzer als 8 Zeichen", async () => {
    renderForm({ mode: "register" });
    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: "Alice" } });
    fireEvent.change(screen.getByLabelText(/E-Mail/i), { target: { value: "a@b.de" } });
    fireEvent.change(screen.getByLabelText(/^Passwort\s*$/i), { target: { value: "sieben7" } });
    fireEvent.change(screen.getByLabelText(/Passwort bestätigen/i), { target: { value: "sieben7" } });
    fireEvent.click(screen.getByRole("button", { name: /Account erstellen/i }));
    expect(screen.getByText(/Passwort muss mindestens 8 Zeichen haben/i)).toBeInTheDocument();
    expect(mockRegister).not.toHaveBeenCalled();
  });

  it("Register: erlaubt genau 8 Zeichen", async () => {
    renderForm({ mode: "register" });
    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: "Alice" } });
    fireEvent.change(screen.getByLabelText(/E-Mail/i), { target: { value: "a@b.de" } });
    fireEvent.change(screen.getByLabelText(/^Passwort\s*$/i), { target: { value: "acht1234" } });
    fireEvent.change(screen.getByLabelText(/Passwort bestätigen/i), { target: { value: "acht1234" } });
    fireEvent.click(screen.getByRole("button", { name: /Account erstellen/i }));
    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith("a@b.de", "acht1234", "Alice");
    });
  });

  it("Login: lässt ein Passwort mit 6 Zeichen zu (bestehende Konten)", async () => {
    const onSuccess = vi.fn();
    renderForm({ mode: "login", onSuccess });
    fireEvent.change(screen.getByLabelText(/E-Mail/i), { target: { value: "a@b.de" } });
    fireEvent.change(screen.getByLabelText(/^Passwort\s*$/i), { target: { value: "kurz66" } });
    fireEvent.click(screen.getByRole("button", { name: /Anmelden/i }));
    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith("a@b.de", "kurz66");
    });
    expect(screen.queryByText(/mindestens 8 Zeichen/i)).not.toBeInTheDocument();
  });

  it("Register: blockiert bei fehlendem Namen", async () => {
    renderForm({ mode: "register" });
    fireEvent.change(screen.getByLabelText(/E-Mail/i), { target: { value: "a@b.de" } });
    fireEvent.change(screen.getByLabelText(/^Passwort\s*$/i), { target: { value: "geheim123" } });
    fireEvent.change(screen.getByLabelText(/Passwort bestätigen/i), { target: { value: "geheim123" } });
    // fireEvent.submit umgeht die native HTML5-Validierung (required auf dem leeren
    // Name-Feld), sodass die JS-seitige Validierung in handleSubmit läuft.
    fireEvent.submit(document.querySelector("form"));
    expect(screen.getByText(/Name ist erforderlich/i)).toBeInTheDocument();
    expect(mockRegister).not.toHaveBeenCalled();
  });

  it("Register: Erfolg ruft register und onSuccess auf", async () => {
    renderForm({ mode: "register" });
    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: "Alice" } });
    fireEvent.change(screen.getByLabelText(/E-Mail/i), { target: { value: "a@b.de" } });
    fireEvent.change(screen.getByLabelText(/^Passwort\s*$/i), { target: { value: "geheim123" } });
    fireEvent.change(screen.getByLabelText(/Passwort bestätigen/i), { target: { value: "geheim123" } });
    fireEvent.click(screen.getByRole("button", { name: /Account erstellen/i }));
    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith("a@b.de", "geheim123", "Alice");
    });
  });

  it("Login: Erfolg ruft login und onSuccess auf", async () => {
    const onSuccess = vi.fn();
    renderForm({ mode: "login", onSuccess });
    fireEvent.change(screen.getByLabelText(/E-Mail/i), { target: { value: "a@b.de" } });
    fireEvent.change(screen.getByLabelText(/^Passwort\s*$/i), { target: { value: "geheim123" } });
    fireEvent.click(screen.getByRole("button", { name: /Anmelden/i }));
    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith("a@b.de", "geheim123");
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it("Login: Fehler wird als formError angezeigt", async () => {
    mockLogin.mockRejectedValue(new Error("Ungültige Zugangsdaten"));
    renderForm({ mode: "login" });
    fireEvent.change(screen.getByLabelText(/E-Mail/i), { target: { value: "a@b.de" } });
    fireEvent.change(screen.getByLabelText(/^Passwort\s*$/i), { target: { value: "geheim123" } });
    fireEvent.click(screen.getByRole("button", { name: /Anmelden/i }));
    await waitFor(() => {
      expect(screen.getByText(/Ungültige Zugangsdaten/i)).toBeInTheDocument();
    });
    expect(mockLogin).toHaveBeenCalled();
  });

  it("zeigt den isLoading-Status während des Submit", async () => {
    let resolveLogin;
    mockLogin.mockImplementation(() => new Promise((r) => (resolveLogin = r)));
    renderForm({ mode: "login" });
    fireEvent.change(screen.getByLabelText(/E-Mail/i), { target: { value: "a@b.de" } });
    fireEvent.change(screen.getByLabelText(/^Passwort\s*$/i), { target: { value: "geheim123" } });
    fireEvent.click(screen.getByRole("button", { name: /Anmelden/i }));
    // Button sollte disabled sein während geladen wird
    expect(screen.getByRole("button", { name: /Melde an/i })).toBeDisabled();
    resolveLogin({});
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Anmelden/i })).not.toBeDisabled();
    });
  });

  it("nimmt die E-Mail mit zu „Passwort vergessen?“", () => {
    const onForgot = vi.fn();
    render(<AuthForm mode="login" onForgot={onForgot} />);
    fireEvent.change(screen.getByLabelText(/E-Mail/i), { target: { value: "a@b.de" } });
    fireEvent.click(screen.getByRole("button", { name: "Passwort vergessen?" }));
    expect(onForgot).toHaveBeenCalledWith("a@b.de");
  });
});
