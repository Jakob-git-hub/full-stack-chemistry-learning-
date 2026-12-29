import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import PasswordReset from "./PasswordReset";

const requestPasswordReset = vi.fn();
const resetPassword = vi.fn();
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ requestPasswordReset, resetPassword }) }));
vi.mock("../services/appwrite", () => ({ client: { config: { project: "p" } } }));

const link = { userId: "u1", secret: "s1" };
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = (password, again = password) => {
  type("Neues Passwort", password);
  type("Passwort bestätigen", again);
  fireEvent.click(screen.getByRole("button", { name: "Passwort speichern" }));
};

describe("PasswordReset", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requestPasswordReset.mockResolvedValue();
    resetPassword.mockResolvedValue();
  });

  it("schickt den Link an die übernommene Adresse", async () => {
    render(<PasswordReset email="a@b.de" />);
    fireEvent.click(screen.getByRole("button", { name: "Link schicken" }));
    expect(await screen.findByText(/Wenn es zu a@b.de einen Account gibt/)).toBeInTheDocument();
    expect(requestPasswordReset).toHaveBeenCalledWith("a@b.de");
  });

  it("setzt das neue Passwort und führt zur Anmeldung", async () => {
    const onLogin = vi.fn();
    render(<PasswordReset link={link} onLogin={onLogin} />);
    save("geheim123");
    fireEvent.click(await screen.findByRole("button", { name: "Zur Anmeldung" }));
    expect(resetPassword).toHaveBeenCalledWith("u1", "s1", "geheim123");
    expect(onLogin).toHaveBeenCalled();
  });

  it("prüft Länge und Wiederholung, bevor es etwas schickt", () => {
    render(<PasswordReset link={link} />);
    save("geheim123", "anders123");
    expect(screen.getByRole("alert")).toHaveTextContent("Passwörter stimmen nicht überein");
    save("kurz");
    expect(screen.getByRole("alert")).toHaveTextContent("mindestens 8 Zeichen");
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it("bietet bei einem abgelaufenen Link einen neuen an", async () => {
    resetPassword.mockRejectedValue(Object.assign(new Error("x"), { type: "user_invalid_token" }));
    const onRequest = vi.fn();
    render(<PasswordReset link={link} onRequest={onRequest} />);
    save("geheim123");
    fireEvent.click(await screen.findByRole("button", { name: "Neuen Link anfordern" }));
    expect(onRequest).toHaveBeenCalled();
  });

  it("erkennt einen unvollständigen Link sofort", () => {
    render(<PasswordReset link={{ userId: "u1", secret: null }} />);
    expect(screen.getByText("Der Link gilt nicht mehr")).toBeInTheDocument();
  });
});
