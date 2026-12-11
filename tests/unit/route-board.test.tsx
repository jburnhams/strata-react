import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouteBoard, directionWord, routeResult, type RoutePlace } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A token taken along a route between named places (issue #536): the visits are the app's.

const places: RoutePlace[] = [
  { id: "home", label: "home", x: 0.1, y: 0.5 },
  { id: "bridge", label: "the bridge", x: 0.5, y: 0.5 },
  { id: "pond", label: "the pond", x: 0.9, y: 0.5 },
  { id: "hill", label: "the hill", x: 0.5, y: 0.1 },
];
const paths: [string, string][] = [
  ["home", "bridge"],
  ["bridge", "pond"],
  ["bridge", "hill"],
];

function Round(props: Partial<React.ComponentProps<typeof RouteBoard>>) {
  const [visited, setVisited] = React.useState<string[]>([]);
  return (
    <RouteBoard
      label="Take the duck to the pond"
      places={places}
      paths={paths}
      token={{ label: "the duck", picture: "🦆" }}
      start="home"
      visited={visited}
      onVisit={(p) => setVisited((v) => [...v, p])}
      marks={{ held: "Picked up", at: "here" }}
      {...props}
    />
  );
}

describe("RouteBoard", () => {
  it("names each place with its direction from the token, and where the token is", () => {
    renderWithStrata(<Round />);
    expect(screen.getByRole("button", { name: "home, here" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "the bridge, right" })).toBeInTheDocument();
    expect(directionWord({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.1 })).toBe("up");
  });

  it("takes the token to a place by a tap, or by picking it up first", async () => {
    const onSay = vi.fn();
    renderWithStrata(<Round onSay={onSay} />);
    await userEvent.click(screen.getByRole("button", { name: "the bridge, right" }));
    expect(screen.getByRole("button", { name: "the bridge, here" })).toBeInTheDocument();
    expect(onSay).toHaveBeenCalledWith("the bridge");
    await userEvent.click(screen.getByRole("button", { name: "the duck" }));
    expect(screen.getByText("Picked up")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "the pond, right" }));
    expect(screen.getByRole("button", { name: "the pond, here" })).toBeInTheDocument();
  });

  it("walks with the arrow keys to the nearest connected place that way", async () => {
    renderWithStrata(<Round strict />);
    screen.getByRole("button", { name: "the duck" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "the bridge, here" })).toBeInTheDocument();
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByRole("button", { name: "the hill, here" })).toBeInTheDocument();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("button", { name: "the hill, here" })).toBeInTheDocument();
  });

  it("refuses a hop that is not connected when strict, and allows it otherwise", () => {
    const { unmount } = renderWithStrata(<Round strict />);
    expect(screen.getByRole("button", { name: "the pond, right" })).toBeDisabled();
    unmount();
    renderWithStrata(<Round />);
    expect(screen.getByRole("button", { name: "the pond, right" })).toBeEnabled();
  });

  it("judges the route in order or in any order, naming the first wrong stop", () => {
    expect(routeResult(["bridge", "pond"], ["bridge", "pond"])).toEqual({ result: "right" });
    expect(routeResult(["bridge"], ["bridge", "pond"])).toEqual({ result: "incomplete" });
    expect(routeResult(["hill", "pond"], ["bridge", "pond"])).toEqual({ result: "out-of-order", wrongAt: 0 });
    expect(routeResult(["pond", "bridge"], ["bridge", "pond"], true)).toEqual({ result: "right" });
    expect(routeResult(["pond", "hill"], ["bridge", "pond"], true)).toEqual({ result: "out-of-order", wrongAt: 1 });
  });

  it("reports the route from the Check, and draws the trail when asked", async () => {
    const onCheck = vi.fn();
    const { container } = renderWithStrata(
      <Round showTrail check={{ label: "Check", expected: ["bridge"], onCheck }} />,
    );
    expect(container.querySelector("[data-trail]")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "the bridge, right" }));
    expect(container.querySelector("[data-trail]")).not.toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Check/ }));
    expect(onCheck).toHaveBeenCalledWith({ result: "right" });
  });
});
