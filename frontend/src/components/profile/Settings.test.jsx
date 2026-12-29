import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import Settings from "./Settings";

const baseProps = {
  profile: { userId: "Testnutzer", settings: { sound: true, demoMode: true } },
  user: null,
  updateSettings: vi.fn().mockResolvedValue({}),
  updateProfile: vi.fn().mockResolvedValue({}),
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
