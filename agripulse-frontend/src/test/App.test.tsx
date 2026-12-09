import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";

beforeAll(() => {
  // jsdom lacks these browser APIs used by the theme preferences and charts.
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

describe("App", () => {
  it("shows the public landing page to signed-out visitors", () => {
    window.history.pushState({}, "", "/");
    render(<App />);

    expect(
      screen.getAllByRole("link", { name: /sign in/i }).length,
    ).toBeGreaterThan(0);
  });

  it("validates the login form before calling the API", async () => {
    window.history.pushState({}, "", "/login");
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/welcome back/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(screen.getByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
  });
});
