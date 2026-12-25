import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Link, Outlet, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { AppShell, clearReportedError, DataView, ErrorNotice, RouteError } from "../../src";

function Broken(): React.ReactNode {
  throw new TypeError("Cannot read properties of null (reading 'verdict')");
}

const shell = [
  {
    element: (
      <AppShell product="Etch" nav={[]}>
        <Outlet />
      </AppShell>
    ),
    children: [
      {
        path: "/",
        element: (
          <>
            <h1>Review</h1>
            <DataView state={{ status: "ready", data: 1 }} isEmpty={() => false} skeleton={null} empty={null}>
              {() => <Broken />}
            </DataView>
            <DataView state={{ status: "ready", data: 1 }} isEmpty={() => false} skeleton={null} empty={null}>
              {() => (null as unknown as { verdict: string }).verdict}
            </DataView>
            <Link to="/broken">Next</Link>
          </>
        ),
      },
      { path: "/broken", element: <Broken /> },
    ],
  },
];
const open = (path: string) =>
  render(<RouterProvider router={createMemoryRouter(shell, { initialEntries: [path] })} />);

describe("error containment", () => {
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
  afterEach(() => {
    act(() => clearReportedError());
    vi.restoreAllMocks();
  });

  it("keeps the page when one section throws, and shows the details", async () => {
    const user = userEvent.setup();
    open("/");
    expect(screen.getByRole("heading", { name: "Review" })).toBeInTheDocument();
    expect(screen.getAllByText("This part could not be shown.")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Details" }));
    expect(await screen.findByRole("dialog", { name: "Error details" })).toHaveTextContent("reading 'verdict'");
  });

  it("keeps the shell when the page throws", async () => {
    const user = userEvent.setup();
    open("/broken");
    expect(screen.getByRole("link", { name: "Etch" })).toBeInTheDocument();
    expect(screen.getByText("This part could not be shown.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Something on this page failed")).not.toBeInTheDocument();
  });

  it("hears errors no boundary can, but not aborted requests", () => {
    render(<ErrorNotice />);
    const reject = (reason: unknown) =>
      act(() => void window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason })));
    reject(new DOMException("left", "AbortError"));
    act(() => void window.dispatchEvent(new ErrorEvent("error", { message: "Script error." })));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    reject("the save failed");
    expect(screen.getByRole("alert")).toHaveTextContent("Something on this page failed");
  });

  it("stands in for React Router's error page", () => {
    render(
      <RouterProvider
        router={createMemoryRouter([{ path: "/", element: <Broken />, errorElement: <RouteError /> }])}
      />,
    );
    expect(screen.getByText("This part could not be shown.")).toBeInTheDocument();
  });
});
