import { Suspense } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import lazyView from "../utils/lazyView";
import ErrorBoundary from "./ErrorBoundary";

const online = (value) => vi.spyOn(navigator, "onLine", "get").mockReturnValue(value);

describe("ErrorBoundary", () => {
  beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it("lädt einen fehlenden Programmteil nach, sobald das Netz zurück ist", async () => {
    online(false);
    const load = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch dynamically imported module: /a.js"))
      .mockResolvedValue({ default: () => <p>Da bin ich</p> });
    const View = lazyView(load);
    render(<ErrorBoundary><Suspense fallback="…"><View /></Suspense></ErrorBoundary>);
    expect(await screen.findByText("Das ließ sich nicht laden")).toBeInTheDocument();
    act(() => window.dispatchEvent(new Event("online")));
    expect(await screen.findByText("Da bin ich")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("bietet nach einem Absturz den Lernpfad an und erholt sich in einer anderen Ansicht", () => {
    const Broken = () => {
      throw new Error("kaputt");
    };
    const { rerender } = render(<ErrorBoundary resetKey="a"><Broken /></ErrorBoundary>);
    expect(screen.getByRole("button", { name: "Zum Lernpfad" })).toBeInTheDocument();
    rerender(<ErrorBoundary resetKey="b"><p>Weiter</p></ErrorBoundary>);
    expect(screen.getByText("Weiter")).toBeInTheDocument();
    fireEvent(window, new Event("online"));
  });
});
