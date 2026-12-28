import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import UserMenu from "./UserMenu";

// ---------------------------------------------------------------------------
// Mock der Kontexte
// ---------------------------------------------------------------------------
const mockLogout = vi.fn();
let mockUser = { name: "Alice", email: "a@b.de" };

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: mockUser, logout: mockLogout }),
}));

vi.mock("../context/UserProfileContext", () => ({
  useUserProfile: () => ({
    profile: { xp: 120, level: 2, streak: 3, hearts: 2 },
  }),
}));

function getToggle() {
  return screen.getByRole("button", { name: /Alice/ });
}

describe("UserMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = { name: "Alice", email: "a@b.de" };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rendert nichts ohne eingeloggten Nutzer", () => {
    mockUser = null;
    const { container } = render(<UserMenu />);
    expect(container).toBeEmptyDOMElement();
  });

  it("markiert den Button als Menü-Auslöser und ist zu Beginn geschlossen", () => {
    render(<UserMenu />);
    const toggle = getToggle();
    expect(toggle).toHaveAttribute("aria-haspopup");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Abmelden")).not.toBeInTheDocument();
  });

  it("öffnet und schließt das Dropdown über den Button", () => {
    render(<UserMenu />);
    const toggle = getToggle();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Abmelden")).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Abmelden")).not.toBeInTheDocument();
  });

  it("schließt bei Klick außerhalb", () => {
    render(<UserMenu />);
    fireEvent.click(getToggle());
    expect(screen.getByText("Abmelden")).toBeInTheDocument();

    fireEvent.mouseDown(document.body);
    expect(getToggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Abmelden")).not.toBeInTheDocument();
  });

  it("bleibt bei Klick innerhalb des Menüs offen", () => {
    render(<UserMenu />);
    fireEvent.click(getToggle());

    fireEvent.mouseDown(screen.getByText("Abmelden"));
    expect(getToggle()).toHaveAttribute("aria-expanded", "true");
  });

  it("schließt mit der Escape-Taste", () => {
    render(<UserMenu />);
    fireEvent.click(getToggle());
    expect(screen.getByText("Abmelden")).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(getToggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Abmelden")).not.toBeInTheDocument();
  });

  it("ruft onProfile auf und schließt das Menü", () => {
    const onProfile = vi.fn();
    render(<UserMenu onProfile={onProfile} />);
    fireEvent.click(getToggle());

    fireEvent.click(screen.getByRole("button", { name: /Profil/ }));
    expect(onProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Abmelden")).not.toBeInTheDocument();
  });

  it("ruft logout auf und schließt das Menü beim Abmelden", () => {
    render(<UserMenu />);
    fireEvent.click(getToggle());

    fireEvent.click(screen.getByRole("button", { name: /Abmelden/ }));
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(getToggle()).toHaveAttribute("aria-expanded", "false");
  });

  it("entfernt die Document-Listener beim Unmount", () => {
    const addSpy = vi.spyOn(document, "addEventListener");
    const removeSpy = vi.spyOn(document, "removeEventListener");

    const { unmount } = render(<UserMenu />);
    fireEvent.click(getToggle());
    unmount();

    const added = addSpy.mock.calls.filter(([type]) => type === "mousedown" || type === "keydown");
    expect(added.length).toBeGreaterThan(0);
    for (const [type, handler] of added) {
      expect(removeSpy).toHaveBeenCalledWith(type, handler);
    }
  });
});
