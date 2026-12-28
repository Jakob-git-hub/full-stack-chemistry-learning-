import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import LearningTreeEditor from "./LearningTreeEditor";
import {
  fetchLessonsAdmin,
  fetchLessonAdmin,
  reorderLessons,
  updateLesson,
} from "../services/lessonGenerator";

vi.mock("../services/lessonGenerator", () => ({
  fetchLessonsAdmin: vi.fn(),
  fetchLessonAdmin: vi.fn(),
  deleteLesson: vi.fn(),
  updateLesson: vi.fn(),
  reorderLessons: vi.fn(),
}));

const lessons = [
  {
    id: "a1",
    title: "Alkane einführen",
    category: "Organic Chemistry",
    status: "draft",
    order: 0,
    difficulty: "easy",
  },
  {
    id: "b1",
    title: "Säure-Base-Titration",
    category: "Analytical",
    status: "published",
    order: 1,
  },
  {
    id: "a2",
    title: "Ester verstehen",
    category: "Organic Chemistry",
    status: "draft",
    order: 2,
    difficulty: "medium",
  },
];

const rowFor = (title) => screen.getByText(title).closest(".items-start");

const categoryHeader = (label) =>
  screen.getByText(label, { selector: "span.font-semibold" });

describe("LearningTreeEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchLessonsAdmin.mockResolvedValue(lessons.map((l) => ({ ...l })));
    updateLesson.mockResolvedValue({});
    reorderLessons.mockResolvedValue({});
  });

  it("moves a lesson only with its neighbour in the same category", async () => {
    render(<LearningTreeEditor />);

    await screen.findByText("Ester verstehen");
    expect(within(rowFor("Alkane einführen")).getByTitle("Nach oben")).toBeDisabled();
    expect(within(rowFor("Ester verstehen")).getByTitle("Nach unten")).toBeDisabled();

    fireEvent.click(within(rowFor("Ester verstehen")).getByTitle("Nach oben"));

    expect(reorderLessons).toHaveBeenCalledTimes(1);
    expect(reorderLessons).toHaveBeenCalledWith([
      { id: "a2", order: 0 },
      { id: "a1", order: 2 },
    ]);
    expect(await screen.findByText("Ester verstehen")).toBeInTheDocument();
  });

  it("renumbers the category when positions are missing or duplicated", async () => {
    fetchLessonsAdmin.mockResolvedValue([
      { id: "n2", title: "Neu 2", category: "Analytical", order: null, created_at: "2026-02-02" },
      { id: "n1", title: "Neu 1", category: "Analytical", order: null, created_at: "2026-02-01" },
      { id: "d1", title: "Alt 1", category: "Analytical", order: 0, created_at: "2026-01-01" },
      { id: "d2", title: "Alt 2", category: "Analytical", order: 0, created_at: "2026-01-02" },
    ]);
    render(<LearningTreeEditor />);
    await screen.findByText("Neu 1");

    const titles = () => screen.getAllByText(/^(Alt|Neu) \d$/).map((el) => el.textContent);
    expect(titles()).toEqual(["Alt 1", "Alt 2", "Neu 1", "Neu 2"]);

    fireEvent.click(within(rowFor("Neu 2")).getByTitle("Nach oben"));

    expect(reorderLessons).toHaveBeenCalledWith([
      { id: "d2", order: 1 },
      { id: "n2", order: 2 },
      { id: "n1", order: 3 },
    ]);
    await waitFor(() => expect(titles()).toEqual(["Alt 1", "Alt 2", "Neu 2", "Neu 1"]));
  });

  it("does not offer to move a lesson beyond the first or last one in its category", async () => {
    render(<LearningTreeEditor />);

    await screen.findByText("Säure-Base-Titration");
    expect(within(rowFor("Säure-Base-Titration")).getByTitle("Nach oben")).toBeDisabled();
    expect(within(rowFor("Säure-Base-Titration")).getByTitle("Nach unten")).toBeDisabled();
  });

  it("edits the title only in the dialog and saves it with the dialog button", async () => {
    fetchLessonAdmin.mockResolvedValue({
      $id: "a1",
      title: "Alkane einführen",
      category: "Organic Chemistry",
      topic: "",
      theory: "",
      status: "draft",
      order: 0,
      challenge: { difficulty: "easy" },
    });
    render(<LearningTreeEditor />);

    await screen.findByText("Alkane einführen");
    fireEvent.click(within(rowFor("Alkane einführen")).getByRole("button", { name: "Bearbeiten" }));

    const titleInput = await screen.findByDisplayValue("Alkane einführen");
    fireEvent.change(titleInput, { target: { value: "Alkane kompakt" } });
    fireEvent.blur(titleInput);

    expect(updateLesson).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("Alkane kompakt")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Speichern" }));

    expect(updateLesson).toHaveBeenCalledWith(
      "a1",
      expect.objectContaining({ title: "Alkane kompakt" })
    );
  });

  it("saves a category only when it is non-empty and changed", async () => {
    render(<LearningTreeEditor />);

    await screen.findByText("Ester verstehen");

    fireEvent.click(categoryHeader("Organische Chemie"));
    fireEvent.blur(screen.getByDisplayValue("Organic Chemistry"));
    expect(updateLesson).not.toHaveBeenCalled();

    fireEvent.click(categoryHeader("Organische Chemie"));
    const emptyInput = screen.getByDisplayValue("Organic Chemistry");
    fireEvent.change(emptyInput, { target: { value: "   " } });
    fireEvent.blur(emptyInput);
    expect(updateLesson).not.toHaveBeenCalled();

    fireEvent.click(categoryHeader("Organische Chemie"));
    const changedInput = screen.getByDisplayValue("Organic Chemistry");
    fireEvent.change(changedInput, { target: { value: "Ester" } });
    fireEvent.blur(changedInput);

    expect(updateLesson).toHaveBeenCalledWith("a1", { category: "Ester" });
    expect(updateLesson).toHaveBeenCalledWith("a2", { category: "Ester" });
    expect(updateLesson).toHaveBeenCalledTimes(2);
  });

  it("shows a save error as a banner while the list stays usable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    reorderLessons.mockRejectedValue(new Error("Netzwerkfehler"));
    render(<LearningTreeEditor />);

    await screen.findByText("Ester verstehen");
    fireEvent.click(within(rowFor("Ester verstehen")).getByTitle("Nach oben"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Reihenfolge konnte nicht gespeichert werden."
    );
    expect(screen.getByText("Alkane einführen")).toBeInTheDocument();
    expect(screen.getByText("Säure-Base-Titration")).toBeInTheDocument();
    expect(screen.getByText("Ester verstehen")).toBeInTheDocument();
  });

  it("offers a retry when the first load fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchLessonsAdmin
      .mockRejectedValueOnce(new Error("Netzwerkfehler"))
      .mockResolvedValueOnce(lessons.map((l) => ({ ...l })));
    render(<LearningTreeEditor />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Lernbaum konnte nicht geladen werden."
    );
    fireEvent.click(screen.getByRole("button", { name: "Erneut versuchen" }));

    expect(await screen.findByText("Ester verstehen")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(fetchLessonsAdmin).toHaveBeenCalledTimes(2);
  });
});
