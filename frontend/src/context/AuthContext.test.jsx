import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AuthProvider, useAuth } from "./AuthContext";
import { client, tracking } from "../services/appwrite";

// ---------------------------------------------------------------------------
// Test-Helfer: konsumiert den AuthContext und gibt die Auth-Funktionen frei
// ---------------------------------------------------------------------------
function AuthConsumer() {
  const { user, loading, error } = useAuth();
  const auth = useAuth();
  return (
    <div>
      <span data-testid="user">{user ? user.name || user.email : "none"}</span>
      <span data-testid="loading">{loading ? "true" : "false"}</span>
      <span data-testid="error">{error || "-"}</span>
      <button
        data-testid="btn-register"
        onClick={() => {
          auth.register("a@b.de", "pw", "A").catch(() => {});
        }}
      >
        Register
      </button>
      <button
        data-testid="btn-login"
        onClick={() => {
          auth.login("a@b.de", "pw").catch(() => {});
        }}
      >
        Login
      </button>
      <button
        data-testid="btn-logout"
        onClick={() => {
          auth.logout?.().catch?.(() => {});
        }}
      >
        Logout
      </button>
      <button
        data-testid="btn-checksession"
        onClick={() => {
          auth.checkSession?.().catch?.(() => {});
        }}
      >
        CheckSession
      </button>
    </div>
  );
}

function Wrapper({ children }) {
  return <AuthProvider>{children}</AuthProvider>;
}

// ---------------------------------------------------------------------------
// Mocks (einmalig hoisted)
// ---------------------------------------------------------------------------
const {
  mockCreateDocument,
  mockAccountCreate,
  mockAccountCreateEmailPasswordSession,
  mockAccountGet,
  mockAccountDeleteSession,
  mockTracking,
} = vi.hoisted(() => ({
  mockCreateDocument: vi.fn(),
  mockAccountCreate: vi.fn(),
  mockAccountCreateEmailPasswordSession: vi.fn(),
  mockAccountGet: vi.fn(),
  mockAccountDeleteSession: vi.fn(),
  mockTracking: { track: vi.fn() },
}));

vi.mock("appwrite", () => ({
  Account: vi.fn(() => ({
    create: mockAccountCreate,
    createEmailPasswordSession: mockAccountCreateEmailPasswordSession,
    get: mockAccountGet,
    deleteSession: mockAccountDeleteSession,
    createRecovery: vi.fn(),
    updateRecovery: vi.fn(),
    createVerification: vi.fn(),
  })),
  ID: { unique: vi.fn(() => "id-unique") },
  Query: { equal: vi.fn() },
  Permission: {
    read: vi.fn((role) => `read(${role})`),
    update: vi.fn((role) => `update(${role})`),
    delete: vi.fn((role) => `delete(${role})`),
  },
  Role: { user: vi.fn((id) => `user:${id}`) },
}));

vi.mock("../services/appwrite", () => ({
  client: { config: { project: "test-project" } },
  tracking: mockTracking,
  databases: {
    createDocument: mockCreateDocument,
  },
  APPWRITE_CONFIG: {
    DATABASE_ID: "chemvibe",
    PROFILES_COLLECTION_ID: "user_profiles",
  },
}));

describe("AuthContext (Appwrite konfiguriert)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.config.project = "test-project";
    mockCreateDocument.mockResolvedValue({ $id: "profile-1" });
    mockAccountCreate.mockResolvedValue({ $id: "user-1", name: "Alice", email: "a@b.de" });
    mockAccountCreateEmailPasswordSession.mockResolvedValue({});
    mockAccountGet.mockResolvedValue({ $id: "user-1", name: "Alice", email: "a@b.de" });
    mockAccountDeleteSession.mockResolvedValue({});
  });

  afterEach(() => {
    vi.clearAllMocks();
    client.config.project = "test-project";
  });

  it("registriert einen Nutzer, loggt ihn ein und überlässt das Profil dem Backend", async () => {
    render(
      <Wrapper>
        <AuthConsumer />
      </Wrapper>
    );
    fireEvent.click(screen.getByTestId("btn-register"));
    await waitFor(() => {
      expect(screen.getByTestId("user").textContent).toBe("Alice");
    });
    expect(mockAccountCreate).toHaveBeenCalledWith("id-unique", "a@b.de", "pw", "A");
    expect(mockAccountCreateEmailPasswordSession).toHaveBeenCalledWith({
      email: "a@b.de",
      password: "pw",
    });
    expect(mockCreateDocument).not.toHaveBeenCalled();
    expect(tracking.track).toHaveBeenCalledWith("signup_completed", {
      props: { method: "email" },
    });
  });

  it("loggt ein und setzt den User", async () => {
    render(
      <Wrapper>
        <AuthConsumer />
      </Wrapper>
    );
    fireEvent.click(screen.getByTestId("btn-login"));
    await waitFor(() => {
      expect(screen.getByTestId("user").textContent).toBe("Alice");
    });
    expect(mockAccountCreateEmailPasswordSession).toHaveBeenCalledWith({
      email: "a@b.de",
      password: "pw",
    });
    expect(mockAccountGet).toHaveBeenCalled();
  });

  it("beendet eine aktive Session und wiederholt den Login, wenn Appwrite den Wechsel ablehnt", async () => {
    mockAccountCreateEmailPasswordSession
      .mockRejectedValueOnce(
        new Error("Creation of a session is prohibited when a session is active.")
      )
      .mockResolvedValueOnce({});
    render(
      <Wrapper>
        <AuthConsumer />
      </Wrapper>
    );
    fireEvent.click(screen.getByTestId("btn-login"));
    await waitFor(() => {
      expect(screen.getByTestId("user").textContent).toBe("Alice");
    });
    expect(mockAccountDeleteSession).toHaveBeenCalledWith("current");
    expect(mockAccountCreateEmailPasswordSession).toHaveBeenCalledTimes(2);
  });

  it("wirft den Fehler unverändert, wenn er kein Session-Konflikt ist", async () => {
    mockAccountCreateEmailPasswordSession.mockRejectedValue(
      new Error("Invalid credentials")
    );
    render(
      <Wrapper>
        <AuthConsumer />
      </Wrapper>
    );
    fireEvent.click(screen.getByTestId("btn-login"));
    await waitFor(() => {
      expect(screen.getByTestId("error").textContent).toBe("Invalid credentials");
    });
    expect(mockAccountDeleteSession).not.toHaveBeenCalled();
    expect(mockAccountCreateEmailPasswordSession).toHaveBeenCalledTimes(1);
  });

  it("loggt aus und setzt den User auf null", async () => {
    render(
      <Wrapper>
        <AuthConsumer />
      </Wrapper>
    );
    fireEvent.click(screen.getByTestId("btn-login"));
    await waitFor(() => {
      expect(screen.getByTestId("user").textContent).toBe("Alice");
    });
    fireEvent.click(screen.getByTestId("btn-logout"));
    await waitFor(() => {
      expect(screen.getByTestId("user").textContent).toBe("none");
    });
    expect(mockAccountDeleteSession).toHaveBeenCalledWith("current");
  });

  it("setzt error bei Registrierungsfehler", async () => {
    mockAccountCreate.mockRejectedValue(new Error("Email existiert bereits"));
    render(
      <Wrapper>
        <AuthConsumer />
      </Wrapper>
    );
    fireEvent.click(screen.getByTestId("btn-register"));
    await waitFor(() => {
      expect(screen.getByTestId("error").textContent).toBe("Email existiert bereits");
    });
  });

  it("hält niemanden für abgemeldet, nur weil das Netz fehlt", async () => {
    mockAccountGet.mockRejectedValue(new TypeError("Failed to fetch"));
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const Status = () => <span data-testid="unreachable">{String(useAuth().unreachable)}</span>;
    render(<Wrapper><AuthConsumer /><Status /></Wrapper>);
    await waitFor(() => expect(screen.getByTestId("unreachable")).toHaveTextContent("true"));
    mockAccountGet.mockResolvedValue({ $id: "user-1", name: "Alice" });
    fireEvent.click(screen.getByTestId("btn-checksession"));
    await waitFor(() => expect(screen.getByTestId("user")).toHaveTextContent("Alice"));
    expect(screen.getByTestId("unreachable")).toHaveTextContent("false");
    vi.restoreAllMocks();
  });

  it("bleibt angemeldet, wenn das Abmelden den Server nicht erreicht", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Wrapper><AuthConsumer /></Wrapper>);
    await waitFor(() => expect(screen.getByTestId("user")).toHaveTextContent("Alice"));
    mockAccountDeleteSession.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    fireEvent.click(screen.getByTestId("btn-logout"));
    await waitFor(() => expect(log).toHaveBeenCalled());
    expect(screen.getByTestId("user")).toHaveTextContent("Alice");
    mockAccountDeleteSession.mockRejectedValueOnce(Object.assign(new Error("missing scope"), { code: 401 }));
    fireEvent.click(screen.getByTestId("btn-logout"));
    await waitFor(() => expect(screen.getByTestId("user")).toHaveTextContent("none"));
    log.mockRestore();
  });

  it("beendet eine Registrierung, die beim ersten Mal halb durchkam", async () => {
    mockAccountGet.mockRejectedValueOnce(Object.assign(new Error("guest"), { code: 401 }));
    mockAccountCreate.mockRejectedValue(Object.assign(new Error("exists"), { type: "user_already_exists", code: 409 }));
    render(<Wrapper><AuthConsumer /></Wrapper>);
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));
    fireEvent.click(screen.getByTestId("btn-register"));
    await waitFor(() => expect(screen.getByTestId("user")).toHaveTextContent("Alice"));

    // Gehört die Adresse jemand anderem, bleibt es bei der Meldung dazu.
    mockAccountCreateEmailPasswordSession.mockRejectedValue(Object.assign(new Error("wrong"), { type: "user_invalid_credentials", code: 401 }));
    fireEvent.click(screen.getByTestId("btn-register"));
    await waitFor(() => expect(screen.getByTestId("error")).toHaveTextContent("exists"));
  });

  it("prüft die Session und setzt loading auf false", async () => {
    render(
      <Wrapper>
        <AuthConsumer />
      </Wrapper>
    );
    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(mockAccountGet).toHaveBeenCalledTimes(1);
  });
});

describe("AuthContext (Demo-Modus, Appwrite nicht konfiguriert)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client.config.project = "";
  });

  afterEach(() => {
    vi.clearAllMocks();
    client.config.project = "test-project";
  });

  it("checkSession setzt den User auf null ohne Appwrite-Aufruf", async () => {
    render(
      <Wrapper>
        <AuthConsumer />
      </Wrapper>
    );
    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });
    expect(screen.getByTestId("user").textContent).toBe("none");
    expect(mockAccountGet).not.toHaveBeenCalled();
  });

  it("login wirft einen klaren Fehler im Demo-Modus", async () => {
    render(
      <Wrapper>
        <AuthConsumer />
      </Wrapper>
    );
    fireEvent.click(screen.getByTestId("btn-login"));
    await waitFor(() => {
      expect(screen.getByTestId("error").textContent).toContain(
        "Appwrite ist nicht konfiguriert"
      );
    });
    expect(mockAccountCreateEmailPasswordSession).not.toHaveBeenCalled();
  });

  it("register wirft einen klaren Fehler im Demo-Modus", async () => {
    render(
      <Wrapper>
        <AuthConsumer />
      </Wrapper>
    );
    fireEvent.click(screen.getByTestId("btn-register"));
    await waitFor(() => {
      expect(screen.getByTestId("error").textContent).toContain(
        "Appwrite ist nicht konfiguriert"
      );
    });
    expect(mockAccountCreate).not.toHaveBeenCalled();
  });
});
