import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import App from "../../App";
import legalPath from "../../utils/legalPath";

vi.mock("../../services/appwrite", () => ({
  fetchPublishedLessons: vi.fn().mockResolvedValue([]),
  tracking: null,
  isDemoMode: () => true,
  APPWRITE_CONFIG: { DATABASE_ID: "chemvibe", COLLECTION_ID: "lessons" },
  client: { config: { project: "" } },
}));

describe("Impressum und Datenschutz", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.resetModules();
    window.history.replaceState(null, "", "/");
  });

  it("ordnet nur die eigenen Adressen zu", () => {
    expect(legalPath("/impressum")).toBe("impressum");
    expect(legalPath("/Datenschutz/")).toBe("datenschutz");
    expect(legalPath("/")).toBeNull();
    expect(legalPath("/reset-password")).toBeNull();
  });

  it.each([
    ["/impressum", "Impressum"],
    ["/datenschutz", "Datenschutzerklärung"],
  ])("zeigt %s ohne Anmeldung", async (path, heading) => {
    window.history.replaceState(null, "", path);
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
  });

  it("verlinkt beide Seiten am Ende der Startseite", async () => {
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Rechtliches" });
    expect(within(nav).getByRole("link", { name: "Impressum" })).toHaveAttribute("href", "/impressum");
    expect(within(nav).getByRole("link", { name: "Datenschutz" })).toHaveAttribute("href", "/datenschutz");
  });

  it("markiert fehlende Angaben und zeigt vorhandene", async () => {
    vi.resetModules();
    vi.stubEnv("VITE_LEGAL_NAME", "Erika Mustermann");
    vi.stubEnv("VITE_LEGAL_ADDRESS", "Musterweg 1 | 12345 Musterstadt");
    vi.stubEnv("VITE_LEGAL_EMAIL", "");
    const { default: Imprint } = await import("./Imprint");
    render(<Imprint />);
    expect(screen.getByText("Erika Mustermann")).toBeInTheDocument();
    expect(screen.getByText("12345 Musterstadt")).toBeInTheDocument();
    expect(screen.getByText("[Fehlt noch: E-Mail-Adresse]")).toBeInTheDocument();
    expect(screen.queryByText(/Telefon/)).not.toBeInTheDocument();
  });
});
