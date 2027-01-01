import { cleanup, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";
import { ExerciseBoard } from "../../src";
import { renderWithStrata } from "../../src/testing";
import rounds from "../../stories/fixtures/number-boards-rounds.json";

const press = async (name: string) => userEvent.click(screen.getByRole("button", { name }));
const type = async (name: string, text: string) => userEvent.type(screen.getByRole("textbox", { name }), text);
// Through the dispatcher, as an app draws them.
const show = (stimulus: { kind: string }) => {
  const onSubmit = vi.fn();
  renderWithStrata(<ExerciseBoard stimulus={stimulus} onSubmit={onSubmit} />);
  return async () => {
    await press("Check");
    return onSubmit.mock.lastCall?.[0];
  };
};
const check = () => screen.getByRole("button", { name: "Check" });

describe("number boards", () => {
  it("orders numbers by tapping, and takes one back", async () => {
    const send = show(rounds.number_order.stimulus);
    expect(check()).toBeDisabled();
    await press("37");
    await press("Place 1, 37, take back");
    for (const v of rounds.number_order.answer.values) await press(String(v));
    expect(await send()).toEqual(rounds.number_order.answer);
  });

  it("writes digits under place headings", async () => {
    const send = show(rounds.place_value.stimulus);
    for (const [n, row] of [
      ["647", [6, 4, 7]],
      ["271", [2, 7, 1]],
    ] as const) {
      for (const [i, place] of ["Hundreds", "Tens", "Ones"].entries()) await type(`${n}, ${place}`, String(row[i]));
    }
    expect(await send()).toEqual(rounds.place_value.answer);
  });

  it("lets a leading box stay blank", async () => {
    const send = show({
      kind: "place_value",
      width: 2,
      headings: [10, 1],
      prompts: ["7"],
      blank_leading_zero: true,
    } as never);
    await type("7, Ones", "7");
    expect(await send()).toEqual({ rows: [[null, 7]] });
  });

  it("writes Roman numerals with its letter keys", async () => {
    const send = show(rounds.to_roman.stimulus);
    const [first, second] = screen.getAllByRole("textbox");
    await press("V");
    await press("I");
    await userEvent.type(second!, "vi?");
    expect(first).toHaveValue("VI");
    expect(await send()).toEqual({ values: ["VI", "VI"] });
  });

  it("reads Roman numerals as whole numbers", async () => {
    const send = show(rounds.from_roman.stimulus);
    await type("XX as a number", "20");
    await type("VII as a number", "7");
    expect(await send()).toEqual(rounds.from_roman.answer);
  });

  it("converts amounts, sending what was typed", async () => {
    const send = show(rounds.conversion.stimulus);
    await type("405 km in m", "405000");
    expect(check()).toBeDisabled();
    await type("667 km in m", "667000");
    expect(await send()).toEqual(rounds.conversion.answer);
  });

  it("draws the solid or the squares it asks about", async () => {
    const send = show(rounds.solid.stimulus);
    expect(screen.getByRole("img", { name: "A tall cuboid" })).toBeInTheDocument();
    await type("Number of edges", "12");
    expect(await send()).toEqual({ value: 12 });
  });

  it("draws one square for each cell of a grid figure", () => {
    show(rounds.grid.stimulus);
    const cells = rounds.grid.stimulus.rows.join("").split("1").length - 1;
    expect(screen.getByRole("img", { name: "A figure of unit squares" }).querySelectorAll("[data-cell]")).toHaveLength(
      cells,
    );
  });

  it.each([
    ["cube", "vertices", "corner", 8],
    ["thin-cuboid", "edges", "edge", 12],
    ["triangular-prism", "vertices", "corner", 6],
    ["triangular-prism", "edges", "edge", 9],
    ["square-based-pyramid", "vertices", "corner", 5],
    ["square-based-pyramid", "edges", "edge", 8],
  ])("counts a %s's %s as they are pressed", async (shape, property, name, n) => {
    const send = show({ kind: "shape_properties", shape, property, rows: [] } as { kind: string });
    const parts = screen.getAllByRole("button", { name });
    expect(parts).toHaveLength(n);
    for (const part of parts) await userEvent.click(part);
    expect(screen.getByRole("textbox", { name: `Number of ${property}` })).toHaveValue(String(n));
    await userEvent.click(parts[0]!);
    expect(await send()).toEqual({ value: n - 1 });
  });

  it.each([
    ["area", "square", 3],
    ["perimeter", "side", 8],
  ])("counts a figure's %s on the drawing", (property, name, n) => {
    show({ kind: "shape_properties", shape: "unit-grid", property, rows: ["10", "11"] } as { kind: string });
    expect(screen.getAllByRole("button", { name })).toHaveLength(n);
  });

  it("takes a typed number over the marks, and has no parts to press for faces", async () => {
    show({ kind: "shape_properties", shape: "cube", property: "vertices", rows: [] } as { kind: string });
    const [first] = screen.getAllByRole("button", { name: "corner" });
    first!.focus();
    await userEvent.keyboard("{Enter}");
    expect(first).toHaveAttribute("aria-pressed", "true");
    await type("Number of vertices", "4");
    expect(first).toHaveAttribute("aria-pressed", "false");
    cleanup();
    show({ kind: "shape_properties", shape: "cube", property: "faces", rows: [] } as { kind: string });
    expect(screen.queryByRole("button", { name: "face" })).toBeNull();
  });

  it("has no answer once the last mark is taken off, and counts a held key once", () => {
    show({ kind: "shape_properties", shape: "cube", property: "edges", rows: [] } as { kind: string });
    const [edge] = screen.getAllByRole("button", { name: "edge" });
    fireEvent.keyDown(edge!, { key: " " });
    fireEvent.keyDown(edge!, { key: " ", repeat: true });
    expect(screen.getByRole("textbox")).toHaveValue("1");
    fireEvent.click(edge!);
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
  });
});
