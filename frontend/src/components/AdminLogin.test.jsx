import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import AdminLogin from "./AdminLogin";

const { login, logout, verifyAdminAccess } = vi.hoisted(() => ({
  login: vi.fn(),
  logout: vi.fn(),
  verifyAdminAccess: vi.fn(),
}));

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ login, logout }),
}));

vi.mock("../services/lessonGenerator", () => ({
  verifyAdminAccess,
}));

describe("AdminLogin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    login.mockResolvedValue({ $id: "admin-user" });
    logout.mockResolvedValue(undefined);
    verifyAdminAccess.mockResolvedValue(true);
  });

  it("authenticates with Appwrite and verifies admin access before opening the dashboard", async () => {
    const onSuccess = vi.fn();
    render(<AdminLogin onSuccess={onSuccess} onBack={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("E-Mail"), {
      target: { value: "admin@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Passwort"), {
      target: { value: "password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Admin-Anmeldung" }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith("admin@example.com", "password");
      expect(verifyAdminAccess).toHaveBeenCalledTimes(1);
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it("does not open the dashboard when Appwrite rejects admin access", async () => {
    verifyAdminAccess.mockRejectedValue(
      new Error("Appwrite user is not authorized to generate lessons")
    );
    const onSuccess = vi.fn();
    render(<AdminLogin onSuccess={onSuccess} onBack={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("E-Mail"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Passwort"), {
      target: { value: "password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Admin-Anmeldung" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Appwrite user is not authorized"
    );
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("logs the user out when verifyAdminAccess denies access (no admin session left behind)", async () => {
    verifyAdminAccess.mockResolvedValue(false);
    const onSuccess = vi.fn();
    render(<AdminLogin onSuccess={onSuccess} onBack={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("E-Mail"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Passwort"), {
      target: { value: "password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Admin-Anmeldung" }));

    await waitFor(() => {
      expect(logout).toHaveBeenCalledTimes(1);
      expect(onSuccess).not.toHaveBeenCalled();
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "keinen Admin-Zugang"
    );
  });
});
