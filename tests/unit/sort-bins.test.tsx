import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SortBins, sortResult, type SortBin, type SortItem } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Things sorted into bins (issue #538): the placement is the app's.

const items: SortItem[] = [
  { id: "boat", label: "boat" },
  { id: "stone", label: "stone" },
  { id: "duck", label: "duck" },
  { id: "key", label: "key" },
];
const bins: SortBin[] = [
  { id: "float", label: "Floats" },
  { id: "sink", label: "Sinks" },
];
const answer = { boat: "float", duck: "float", stone: "sink", key: "sink" };

function Round(props: Partial<React.ComponentProps<typeof SortBins>>) {
  const [placed, setPlaced] = React.useState<Record<string, string>>({});
  return (
    <SortBins
      label="Sort the things"
      items={items}
      bins={bins}
      placed={placed}
      onPlace={(i, b) =>
        setPlaced((p) => {
          const { [i]: _gone, ...rest } = p;
          return b === null ? rest : { ...rest, [i]: b };
        })
      }
      answer={answer}
      marks={{ held: "Picked up", pile: "Left to sort" }}
      {...props}
    />
  );
}

describe("SortBins", () => {
  it("puts a thing in a bin by two taps and names the bin with its count", async () => {
    renderWithStrata(<Round />);
    await userEvent.click(screen.getByRole("button", { name: "boat" }));
    await userEvent.click(screen.getByRole("button", { name: "Put in Floats" }));
    const bin = screen.getByRole("group", { name: "Floats, one thing" });
    expect(within(bin).getByRole("button", { name: "boat" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Left to sort, three things" })).toBeInTheDocument();
  });

  it("moves a thing between bins and back to the pile", async () => {
    renderWithStrata(<Round />);
    await userEvent.click(screen.getByRole("button", { name: "boat" }));
    await userEvent.click(screen.getByRole("button", { name: "Put in Floats" }));
    await userEvent.click(screen.getByRole("button", { name: "boat" }));
    await userEvent.click(screen.getByRole("button", { name: "Put in Sinks" }));
    expect(screen.getByRole("group", { name: "Sinks, one thing" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "boat" }));
    await userEvent.click(screen.getByRole("button", { name: "Put in Left to sort" }));
    expect(screen.getByRole("group", { name: "Sinks, zero things" })).toBeInTheDocument();
  });

  it("hides the count when asked", () => {
    const { container } = renderWithStrata(<Round showCount={false} />);
    expect(container.querySelector("[data-count]")).toBeNull();
  });

  it("closes a bin that is full", async () => {
    renderWithStrata(<Round bins={[{ id: "float", label: "Floats", capacity: 1 }, bins[1]!]} />);
    await userEvent.click(screen.getByRole("button", { name: "boat" }));
    await userEvent.click(screen.getByRole("button", { name: "Put in Floats" }));
    await userEvent.click(screen.getByRole("button", { name: "duck" }));
    await userEvent.click(screen.getByRole("button", { name: "Put in Floats" }));
    expect(screen.getByRole("group", { name: "Floats, one thing" })).toBeInTheDocument();
  });

  it("judges against a key and names what is wrong, never where it goes", () => {
    const r = sortResult({ items, bins, placed: { boat: "sink", stone: "sink" }, key: answer });
    expect(r).toEqual({ right: false, wrong: ["boat", "duck", "key"], unequal: [], unplaced: ["duck", "key"] });
    expect(sortResult({ items, bins, placed: answer, key: answer }).right).toBe(true);
  });

  it("judges an equal share in any assignment, leaving the remainder in the pile", () => {
    const three = items.slice(0, 3);
    expect(sortResult({ items: three, bins, placed: { boat: "float", stone: "sink" }, equalShare: true }).right).toBe(
      true,
    );
    expect(
      sortResult({ items: three, bins, placed: { boat: "float", stone: "float" }, equalShare: true }),
    ).toMatchObject({
      right: false,
      unequal: ["float", "sink"],
    });
    expect(sortResult({ items, bins, placed: { boat: "float", stone: "sink" }, equalShare: true }).right).toBe(false);
  });

  it("flags an underfilled first bin, not the bins that are right", () => {
    const three = items.slice(0, 3);
    const r = sortResult({ items: three, bins, placed: { boat: "sink", stone: "sink" }, equalShare: true });
    expect(r.unequal).toEqual(["float", "sink"]);
    const s = sortResult({
      items: items,
      bins,
      placed: { boat: "sink", stone: "sink", duck: "float", key: "float" },
      equalShare: true,
    });
    expect(s).toMatchObject({ right: true, unequal: [] });
  });

  it("reports the result and the placement from the Check, and needs two to four bins", async () => {
    const onCheck = vi.fn();
    renderWithStrata(<Round check={{ label: "Check", onCheck }} />);
    await userEvent.click(screen.getByRole("button", { name: /Check/ }));
    expect(onCheck.mock.calls[0]![0]).toMatchObject({ right: false, unplaced: ["boat", "stone", "duck", "key"] });
    expect(() => renderWithStrata(<Round bins={[bins[0]!]} />)).toThrow(RangeError);
    const five = [1, 2, 3, 4, 5].map((n) => ({ id: `b${n}`, label: `Bin ${n}` }));
    expect(() => renderWithStrata(<Round bins={five} />)).toThrow(RangeError);
  });
});
