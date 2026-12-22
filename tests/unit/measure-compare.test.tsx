import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { MeasureCompareBoard } from "../../src/components/measure-compare";
import { measure } from "../../stories/fixtures/picture-questions";
import { renderWithStrata } from "../../src/testing";

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const type = (name: string, value: string) =>
  fireEvent.change(screen.getByRole("spinbutton", { name }), { target: { value } });
const last = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0];
const show = (key: string) => {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  renderWithStrata(<MeasureCompareBoard stimulus={measure[key]!} onChange={onChange} onSubmit={onSubmit} />);
  return { onChange, onSubmit };
};

describe("MeasureCompareBoard", () => {
  it("renders every variant with Check disabled", () => {
    for (const key of Object.keys(measure)) {
      const view = renderWithStrata(<MeasureCompareBoard stimulus={measure[key]!} onSubmit={vi.fn()} />);
      expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
      view.unmount();
    }
  });

  it("draws arrows between pictures", () => {
    const { onChange } = show("jugs");
    click("Arrow picture 1");
    click("Arrow picture 2");
    const [a, b] = measure.jugs!.items;
    expect(last(onChange)).toEqual({ pairs: [[a!.id, b!.id]] });
    click("Remove picture 1 to picture 2");
    expect(last(onChange)).toEqual({ pairs: [] });
  });

  it("numbers and picks", () => {
    const { onSubmit } = show("rank");
    const ids = measure.rank!.items.map((i) => i.id);
    ids.forEach((_, i) => click(`picture ${i + 1} is number ${i + 1}`));
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    click("Pick picture 2");
    click("Check");
    expect(last(onSubmit)).toEqual({ rank: Object.fromEntries(ids.map((id, i) => [id, i + 1])), picked: ids[1] });
  });

  it("takes lengths, a total and a shortest way, and forgets a cleared length", () => {
    const { onChange, onSubmit } = show("paths");
    type("Side a in cm", "6.5");
    type("Side a in cm", "");
    expect(last(onChange)).toEqual({ lengths: {} });
    for (const s of ["a", "b", "c", "d"]) type(`Side ${s} in cm`, "3");
    type("Altogether in cm", "12");
    click("b then d");
    click("Check");
    expect(last(onSubmit)).toEqual({ lengths: { a: 3, b: 3, c: 3, d: 3 }, total: 12, shortest: "p2" });
  });

  it("sorts cuts and counts them", () => {
    const { onSubmit } = show("cuts");
    click("Cut at 4 cm");
    click("Cut at 2 cm");
    click("How many cuts 2");
    click("Check");
    expect(last(onSubmit)).toEqual({ at_cm: [2, 4], count: 2 });
  });

  it("moves the mark and the water by keyboard", () => {
    const locate = show("locate");
    fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowRight" });
    expect(last(locate.onChange)).toEqual({ cm: 0.5 });
    const level = show("level");
    fireEvent.keyDown(screen.getAllByRole("slider")[1]!, { key: "ArrowRight" });
    expect(last(level.onChange)).toEqual({ level: 1 });
  });

  it("takes step counts by walker", () => {
    const { onSubmit } = show("steps");
    type("Steps for cockerel", "6");
    type("Steps for duck", "12");
    click("Check");
    expect(last(onSubmit)).toEqual({ cockerel: 6, duck: 12 });
  });

  it("paints every cell before a sentence counts", () => {
    const { onChange } = show("strip");
    const { cells, colours } = measure.strip!;
    for (let i = 1; i <= cells; i++) click(`Cell ${i}, blank`);
    expect(last(onChange).cells).toEqual(Array(cells).fill(colours[0]));
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    click(measure.strip!.equations[1]!);
    expect(last(onChange).equation).toBe(1);
    expect(screen.getByRole("button", { name: "Check" })).toBeEnabled();
  });

  it("joins a thing to a tool", () => {
    const { onChange } = show("match_tool");
    const [a, b] = measure.match_tool!.tools;
    click(a!.label);
    click(b!.label);
    expect(last(onChange)).toEqual({ joins: [[a!.id, b!.id]] });
  });
});
