import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import App from "./App";

const session = vi.hoisted(() => ({ user: null, profile: {} }));

vi.mock("./services/appwrite", () => ({
  fetchPublishedLessons: vi.fn().mockResolvedValue([]),
  tracking: null,
  APPWRITE_CONFIG: {},
  client: { config: { project: "" } },
}));
vi.mock("./context/AuthContext", () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({ user: session.user, loading: false, logout: vi.fn() }),
}));
vi.mock("./context/UserProfileContext", () => ({
  UserProfileProvider: ({ children }) => children,
  useUserProfile: () => ({ profile: session.profile, loading: false }),
}));
vi.mock("./components/AdminDashboard", () => ({ default: () => <p>Admin-Dashboard</p> }));

describe("Admin-Bereich", () => {
  beforeEach(() => {
    session.profile = { hearts: 3, completedLessons: [] };
  });

  it("öffnet sich für Accounts mit dem Label „admin“", async () => {
    session.user = { $id: "u1", name: "A", labels: ["admin"] };
    render(<App />);
    expect(await screen.findByText("Admin-Dashboard")).toBeInTheDocument();
  });

  it("bleibt ohne Label zu, auch wenn das Profil etwas anderes behauptet", async () => {
    session.user = { $id: "u2", name: "B", labels: [] };
    session.profile = { ...session.profile, isAdmin: true };
    render(<App />);
    await screen.findByRole("button", { name: "Lektion starten: Methan aufbauen" });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(screen.queryByText("Admin-Dashboard")).not.toBeInTheDocument();
  });
});
