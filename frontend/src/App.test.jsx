import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import App from "./App";

// Mock appwrite module
vi.mock("./services/appwrite", () => ({
  fetchPublishedLessons: vi.fn(),
  APPWRITE_CONFIG: {
    DATABASE_ID: "chemvibe",
    COLLECTION_ID: "lessons",
  },
  client: {
    config: { project: "" },
  },
}));

import { fetchPublishedLessons } from "./services/appwrite";

describe("App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the skill tree view by default", async () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    expect(await screen.findByText(/Methan aufbauen/i)).toBeInTheDocument();
  });

  it("shows loading state initially", () => {
    fetchPublishedLessons.mockResolvedValue([]);
    render(<App />);
    expect(screen.getByText(/Prüfe Anmeldung/i)).toBeInTheDocument();
  });
});