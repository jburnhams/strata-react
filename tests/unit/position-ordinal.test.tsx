import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PositionOrdinalBoard } from "../../src/components/position-ordinal";
import { position } from "../../stories/fixtures/picture-questions";
import { renderWithStrata } from "../../src/testing";

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const last = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0];
const show = (key: string) => {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  renderWithStrata(<PositionOrdinalBoard stimulus={position[key]!} onChange={onChange} onSubmit={onSubmit} />);
  return { onChange, onSubmit };
};

describe("PositionOrdinalBoard", () => {
  afterEach(() => vi.useRealTimers());

  it("renders every variant with Check disabled", () => {
    for (const key of Object.keys(position)) {
      const view = renderWithStrata(<PositionOrdinalBoard stimulus={position[key]!} onSubmit={vi.fn()} />);
      expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
      view.unmount();
    }
  });

  it("chooses one thing for nth, or nobody, with events", () => {
    const { onChange, onSubmit } = show("nth");
    const [a, b] = position.nth!.items;
    click(a!.name);
    click(b!.name);
    expect(last(onChange).answer).toEqual({ ids: [b!.id] });
    click("Nobody");
    expect(last(onChange).answer).toEqual({ ids: [] });
    click("Check");
    expect(last(onSubmit).events.map((e: { type: string }) => e.type)).toEqual([
      "select",
      "select",
      "select",
      "submit",
    ]);
  });

  it("chooses several for between", () => {
    const { onChange } = show("beside");
    const [a, b] = position.beside!.items;
    click(a!.name);
    click(b!.name);
    click(a!.name);
    expect(last(onChange).answer).toEqual({ ids: [b!.id] });
  });

  it("places cards, swaps on a full slot and undoes", () => {
    const { onChange } = show("order");
    const [a, b] = position.order!.items;
    click(a!.name);
    click("Place 1: empty");
    click(b!.name);
    click(`Place 1: ${a!.name}`);
    expect(last(onChange).answer.order.slice(0, 2)).toEqual([b!.id, ""]);
    expect(last(onChange).events.at(-1)).toMatchObject({ type: "swap", item: b!.id, slot: 0 });
    click("Undo");
    expect(last(onChange).answer.order[0]).toBe(a!.id);
    click(`Place 1: ${a!.name}`);
    expect(last(onChange).answer.order[0]).toBe("");
  });

  it("gives a side, a region and a number", () => {
    const side = show("side");
    click("left");
    expect(last(side.onChange).answer).toEqual({ side: "left" });
    const region = show("region");
    click("top left");
    expect(last(region.onChange).answer).toEqual({ side: "top-left" });
    const n = show("ordinal_of");
    click("Number 2");
    expect(last(n.onChange).answer).toEqual({ n: 2 });
  });

  it("colours by position, one colour per thing", () => {
    const { onChange } = show("colours");
    click("ball 2");
    click("blue");
    click("ball 2, red");
    expect(last(onChange).answer).toEqual({ colours: { red: [], blue: ["b1"] } });
  });

  it("hides the pictures after the time and records it", () => {
    vi.useFakeTimers();
    const { onChange } = show("memory");
    expect(screen.queryByText("?")).toBeNull();
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getAllByText("?")).toHaveLength(3);
    expect(last(onChange).events.at(-1).type).toBe("reveal_end");
  });
});
