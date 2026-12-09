import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GridWorld, ProgramTray, addStep, gridWorldWords, programOf, tileCount, type TrayStep } from "../../src";
import { renderWithStrata } from "../../src/testing";

// The board a program runs on, and the tray the program is built in.

describe("GridWorld", () => {
  const base = { width: 4, height: 3, position: [0, 0] as const, facing: "east" as const, goal: [3, 0] as const };

  it("draws the grid and names where the robot is, which way it faces and where the goal is", () => {
    const { container } = renderWithStrata(<GridWorld {...base} />);
    expect(
      screen.getByRole("img", {
        name: "A 4 by 3 grid. The robot is at column 1, row 1, facing east. The goal is at column 4, row 1.",
      }),
    ).toBeInTheDocument();
    expect(container.querySelector("[data-robot]")?.getAttribute("transform")).toContain("rotate(90)");
    expect(container.querySelector("[data-goal]")).not.toBeNull();
  });

  it("turns the robot to face each way", () => {
    for (const [facing, deg] of [
      ["north", 0],
      ["south", 180],
      ["west", 270],
    ] as const) {
      const { container, unmount } = renderWithStrata(<GridWorld {...base} facing={facing} />);
      expect(container.querySelector("[data-robot]")?.getAttribute("transform")).toContain(`rotate(${deg})`);
      unmount();
    }
  });

  it("draws walls, pits and the trail, and a map's key and compass", () => {
    const { container } = renderWithStrata(
      <GridWorld
        {...base}
        walls={[[1, 1]]}
        pits={[[2, 2]]}
        path={[
          [0, 0],
          [1, 0],
        ]}
        legend
        compass
      />,
    );
    expect(container.querySelectorAll("[data-wall]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-pit]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-trail]")).toHaveLength(2);
    expect(screen.getByRole("list", { name: "Key" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Compass: north is up" })).toBeInTheDocument();
  });

  it("takes its own label so a predict round does not say where it ends", () => {
    renderWithStrata(<GridWorld {...base} label="Where will the robot end up?" />);
    expect(screen.getByRole("img", { name: "Where will the robot end up?" })).toBeInTheDocument();
    expect(gridWorldWords(2, 2, [1, 1], "north", [0, 0])).toContain("column 2, row 2, facing north");
  });

  it("refuses a grid or a cell it cannot draw", () => {
    expect(() => renderWithStrata(<GridWorld {...base} width={0} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<GridWorld {...base} width={13} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<GridWorld {...base} goal={[9, 0]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<GridWorld {...base} walls={[[-1, 0]]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<GridWorld {...base} walls={[[0, 0]]} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<GridWorld {...base} position={[0.5, 0]} />)).toThrow(RangeError);
  });
});

describe("tray helpers", () => {
  it("adds a step at the end, inside the open repeat, or starts an empty repeat, without changing the input", () => {
    const start: TrayStep[] = ["forward", { repeat: 2, body: ["left"] }];
    expect(addStep(start, "right")).toEqual(["forward", { repeat: 2, body: ["left"] }, "right"]);
    expect(addStep(start, "right", 1)).toEqual(["forward", { repeat: 2, body: ["left", "right"] }]);
    expect(addStep(start, "right", 0)).toEqual(["forward", { repeat: 2, body: ["left"] }, "right"]);
    expect(addStep(start, "repeat")[2]).toEqual({ repeat: 2, body: [] });
    expect(start[1]).toEqual({ repeat: 2, body: ["left"] });
  });

  it("counts tiles and writes the program strata-python runs", () => {
    const steps: TrayStep[] = ["forward", { repeat: 3, body: ["forward", "left"] }];
    expect(tileCount(steps)).toBe(4);
    expect(programOf(steps)).toEqual(["forward", ["repeat", 3, ["forward", "left"]]]);
  });
});

function Tray({
  start = [],
  onChange = () => {},
  limit,
  active,
  locked,
  palette,
}: {
  start?: TrayStep[];
  onChange?: (s: TrayStep[]) => void;
  limit?: number;
  active?: readonly [number] | readonly [number, number];
  locked?: boolean;
  palette?: ("forward" | "left" | "right" | "repeat")[];
}) {
  const [steps, setSteps] = React.useState(start);
  const [open, setOpen] = React.useState<number | undefined>();
  return (
    <ProgramTray
      label="Your program"
      steps={steps}
      onChange={(s) => {
        onChange(s);
        setSteps(s);
      }}
      open={open}
      onOpen={setOpen}
      limit={limit}
      active={active}
      locked={locked}
      palette={palette}
    />
  );
}

describe("ProgramTray", () => {
  it("adds tiles from a palette of named picture buttons, and names each step by its place", async () => {
    const onChange = vi.fn();
    renderWithStrata(<Tray onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Add forward" }));
    await userEvent.click(screen.getByRole("button", { name: "Add turn left" }));
    expect(onChange).toHaveBeenLastCalledWith(["forward", "left"]);
    expect(screen.getByRole("button", { name: "Step 2, turn left. Take it out" })).toBeInTheDocument();
    expect(screen.getByText("2 of 12")).toBeInTheDocument();
  });

  it("takes a step out when it is pressed", async () => {
    renderWithStrata(<Tray start={["forward", "right"]} />);
    await userEvent.click(screen.getByRole("button", { name: "Step 1, forward. Take it out" }));
    expect(screen.getByRole("button", { name: "Step 1, turn right. Take it out" })).toBeInTheDocument();
  });

  it("makes a repeat block that takes the next steps, with a count between 1 and 9", async () => {
    const onChange = vi.fn();
    renderWithStrata(<Tray onChange={onChange} palette={["forward", "repeat"]} />);
    await userEvent.click(screen.getByRole("button", { name: "Add a repeat" }));
    await userEvent.click(screen.getByRole("button", { name: "Add forward" }));
    expect(onChange).toHaveBeenLastCalledWith([{ repeat: 2, body: ["forward"] }]);
    expect(screen.getByRole("button", { name: "Step 1.1, forward. Take it out" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Repeat more times, now 2" }));
    expect(onChange).toHaveBeenLastCalledWith([{ repeat: 3, body: ["forward"] }]);
    await userEvent.click(screen.getByRole("button", { name: "Repeat fewer times, now 3" }));
    await userEvent.click(screen.getByRole("button", { name: "Repeat fewer times, now 2" }));
    expect(screen.getByRole("button", { name: "Repeat fewer times, now 1" })).toBeDisabled();
  });

  it("closes the open repeat so steps go on the end, and takes a step out of a block", async () => {
    const onChange = vi.fn();
    renderWithStrata(<Tray onChange={onChange} palette={["forward", "repeat"]} />);
    await userEvent.click(screen.getByRole("button", { name: "Add a repeat" }));
    await userEvent.click(screen.getByRole("button", { name: /^Step 1, repeat 2 times. New steps go in this box/ }));
    await userEvent.click(screen.getByRole("button", { name: "Add forward" }));
    expect(onChange).toHaveBeenLastCalledWith([{ repeat: 2, body: [] }, "forward"]);
    await userEvent.click(screen.getByRole("button", { name: "Take out step 1, the repeat" }));
    expect(onChange).toHaveBeenLastCalledWith(["forward"]);
  });

  it("stops adding at the limit, and shows the lit tile", async () => {
    renderWithStrata(<Tray start={["forward", "left"]} limit={2} active={[1]} />);
    expect(screen.getByRole("button", { name: "Add forward" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Step 2, turn left. Take it out" })).toHaveAttribute("data-active");
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
  });

  it("lights a step inside a repeat, and stops every edit when locked", () => {
    renderWithStrata(<Tray start={[{ repeat: 2, body: ["forward", "left"] }]} active={[0, 1]} locked />);
    expect(screen.getByRole("button", { name: "Step 1.2, turn left. Take it out" })).toHaveAttribute("data-active");
    expect(screen.getByRole("button", { name: "Add forward" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Step 1.1, forward. Take it out" })).toBeDisabled();
  });

  it("refuses a limit or a repeat it cannot draw", () => {
    expect(() => renderWithStrata(<Tray limit={0} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Tray start={[{ repeat: 10, body: [] }]} />)).toThrow(RangeError);
  });
});

describe("review fixes", () => {
  it("names walls and pits in the default description", () => {
    expect(gridWorldWords(3, 3, [0, 0], "east", [2, 2], [[1, 1]], [[2, 0]])).toContain(
      "Walls: column 2, row 2. Pits: column 3, row 1.",
    );
  });
});

describe("running announcement", () => {
  it("says which step is running in words, for a step and for one inside a repeat", () => {
    const a = renderWithStrata(<Tray start={["forward", "left"]} active={[1]} />);
    expect(screen.getByRole("status")).toHaveTextContent("Running step 2, turn left");
    a.unmount();
    const b = renderWithStrata(<Tray start={[{ repeat: 2, body: ["forward", "left"] }]} active={[0, 1]} />);
    expect(screen.getByRole("status")).toHaveTextContent("Running step 1.2, turn left");
    b.unmount();
    renderWithStrata(<Tray start={[{ repeat: 2, body: ["forward"] }]} active={[0]} />);
    expect(screen.getByRole("status")).toHaveTextContent("Running step 1, repeat 2 times");
  });
});

describe("a lit step that is gone", () => {
  it("says nothing when the inner step no longer exists", () => {
    renderWithStrata(<Tray start={[{ repeat: 2, body: [] }]} active={[0, 0]} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
