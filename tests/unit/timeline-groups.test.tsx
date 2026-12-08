import * as React from "react";
import { describe, expect, it } from "vite-plus/test";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Timeline,
  noGroupOverlap,
  noOverlap,
  type TimelineChange,
  type TimelineItem,
  type TimelineProps,
} from "../../src";
import { renderWithStrata } from "../../src/testing";

// Groups on a Timeline (strata-react #493, from strata-reels' project timeline): a chapter or scene added to an edit arrives as its shots, grouped.
const lanes = [{ id: "v", label: "Video" }];
const base: TimelineItem[] = [
  { id: "s1", lane: "v", start: 0, length: 10, label: "Beach 1", group: "g1" },
  { id: "s2", lane: "v", start: 10, length: 5, label: "Beach 2", group: "g1" },
  { id: "s3", lane: "v", start: 40, length: 8, label: "Dinner", group: "g2" },
  { id: "s4", lane: "v", start: 60, length: 5, label: "Lone shot" },
];
const groups = [
  { id: "g1", label: "Beach" },
  { id: "g2", label: "Dinner" },
];

function Harness(
  props: Partial<TimelineProps> & {
    onMove?: (g: string, by: number) => void;
    onChange?: (id: string, c: TimelineChange) => void;
  },
) {
  const { onMove, onChange, ...rest } = props;
  const [items, setItems] = React.useState(base);
  const [selected, setSelected] = React.useState<string[]>([]);
  return (
    <Timeline
      label="Edit"
      lanes={lanes}
      items={items}
      groups={groups}
      to={120}
      zoom={10}
      selectedIds={new Set(selected)}
      onSelect={setSelected}
      validate={noOverlap(items)}
      validateGroupMove={noGroupOverlap(items)}
      onItemChange={(id, c) => {
        onChange?.(id, c);
        setItems((all) => all.map((i) => (i.id === id ? { ...i, ...c } : i)));
      }}
      onGroupMove={(g, by) => {
        onMove?.(g, by);
        setItems((all) => all.map((i) => (i.group === g ? { ...i, start: i.start + by } : i)));
      }}
      onDelete={(ids) => setItems((all) => all.filter((i) => !ids.includes(i.id)))}
      {...rest}
    />
  );
}

const shot = (name: RegExp) => screen.getByRole("button", { name });

describe("Timeline groups", () => {
  it("names the group in each member's accessible name and draws one bar per group per lane", () => {
    const { container } = renderWithStrata(<Harness />);
    expect(shot(/Beach 1/)).toHaveAccessibleName(/group Beach/);
    expect(shot(/Lone shot/).getAttribute("aria-label")).not.toMatch(/group/);
    expect(container.querySelectorAll("[data-group]")).toHaveLength(2);
    expect(container.querySelector<HTMLElement>('[data-group="g1"]')?.style.width).toBe("150px"); // 0 to 15 s at 10 px/s
  });

  it("selects the whole group from one member, and only that member with Alt", () => {
    renderWithStrata(<Harness />);
    fireEvent.pointerDown(shot(/Beach 1/), { button: 0, clientX: 5, clientY: 10 });
    fireEvent.pointerUp(shot(/Beach 1/), { button: 0, clientX: 5, clientY: 10 });
    expect(shot(/Beach 1/)).toHaveAttribute("aria-pressed", "true");
    expect(shot(/Beach 2/)).toHaveAttribute("aria-pressed", "true");
    expect(shot(/Dinner/)).toHaveAttribute("aria-pressed", "false");
    fireEvent.pointerDown(shot(/Dinner/), { button: 0, clientX: 405, clientY: 10, altKey: true });
    fireEvent.pointerUp(shot(/Dinner/), { button: 0, clientX: 405, clientY: 10, altKey: true });
    expect(shot(/Dinner/)).toHaveAttribute("aria-pressed", "true");
  });

  it("toggles a group off by pressing a member with Shift when all of it is selected", async () => {
    renderWithStrata(<Harness />);
    const user = userEvent.setup();
    shot(/Beach 1/).focus();
    await user.keyboard("{Enter}");
    expect(shot(/Beach 2/)).toHaveAttribute("aria-pressed", "true");
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(shot(/Beach 1/)).toHaveAttribute("aria-pressed", "false");
    expect(shot(/Beach 2/)).toHaveAttribute("aria-pressed", "false");
  });

  it("moves the whole group by dragging a member, reported once, members keeping their spacing", () => {
    const moves: [string, number][] = [];
    const changes: unknown[] = [];
    renderWithStrata(<Harness onMove={(g, by) => moves.push([g, by])} onChange={(...a) => changes.push(a)} />);
    const a = shot(/Beach 1/);
    fireEvent.pointerDown(a, { button: 0, clientX: 50, clientY: 10 });
    fireEvent.pointerMove(a, { clientX: 100, clientY: 10 }); // +5 s
    expect(moves).toEqual([]);
    fireEvent.pointerUp(a, { button: 0, clientX: 100, clientY: 10 });
    expect(moves).toHaveLength(1);
    expect(moves[0][0]).toBe("g1");
    expect(moves[0][1]).toBeCloseTo(5, 1);
    expect(changes).toEqual([]);
    expect(shot(/Beach 2/).style.left).toBe("150px"); // 10 s + 5 s
  });

  it("moves just the member when Alt is held, through onItemChange", () => {
    const moves: unknown[] = [];
    const changes: [string, TimelineChange][] = [];
    renderWithStrata(<Harness onMove={(...a) => moves.push(a)} onChange={(id, c) => changes.push([id, c])} />);
    const b = shot(/Beach 2/);
    fireEvent.pointerDown(b, { button: 0, clientX: 120, clientY: 10, altKey: true });
    fireEvent.pointerMove(b, { clientX: 160, clientY: 10, altKey: true });
    fireEvent.pointerUp(b, { button: 0, clientX: 160, clientY: 10, altKey: true });
    expect(moves).toEqual([]);
    expect(changes[0][0]).toBe("s2");
  });

  it("refuses a group drag over another item with the member's reason, and reports nothing", () => {
    const moves: unknown[] = [];
    renderWithStrata(<Harness onMove={(...a) => moves.push(a)} />);
    const a = shot(/Beach 1/);
    fireEvent.pointerDown(a, { button: 0, clientX: 50, clientY: 10 });
    fireEvent.pointerMove(a, { clientX: 450, clientY: 10 }); // +40 s: Beach 1 would land on Dinner
    expect(screen.getByText("Beach 1 would overlap Dinner.")).toBeInTheDocument();
    fireEvent.pointerUp(a, { button: 0, clientX: 450, clientY: 10 });
    expect(moves).toEqual([]);
  });

  it("keeps the group on the axis", () => {
    const moves: [string, number][] = [];
    renderWithStrata(<Harness onMove={(g, by) => moves.push([g, by])} />);
    const a = shot(/Beach 1/);
    fireEvent.pointerDown(a, { button: 0, clientX: 50, clientY: 10 });
    fireEvent.pointerMove(a, { clientX: -500, clientY: 10 }); // far left of 0
    fireEvent.pointerUp(a, { button: 0, clientX: -500, clientY: 10 });
    expect(moves.length === 0 || moves[0][1] >= 0).toBe(true);
    expect(shot(/Beach 1/).style.left).toBe("0px");
  });

  it("nudges the whole group with Ctrl+Right and says so, and refuses a nudge into its neighbour", async () => {
    const moves: [string, number][] = [];
    renderWithStrata(<Harness onMove={(g, by) => moves.push([g, by])} />);
    const user = userEvent.setup();
    shot(/Beach 1/).focus();
    await user.keyboard("{Control>}{ArrowRight}{/Control}");
    expect(moves).toEqual([["g1", 1]]);
    expect(screen.getByRole("status")).toHaveTextContent("Beach moved to 0:01.");
    await user.keyboard("{Control>}{Shift>}{ArrowRight}{/Shift}{/Control}"); // +10 s: 11 to 26
    await user.keyboard("{Control>}{Shift>}{ArrowRight}{/Shift}{/Control}"); // 21 to 36
    await user.keyboard("{Control>}{Shift>}{ArrowRight}{/Shift}{/Control}"); // would reach Dinner at 40
    expect(screen.getByRole("status")).toHaveTextContent("would overlap Dinner");
    expect(moves).toHaveLength(3);
  });

  it("deletes the whole selected group", async () => {
    renderWithStrata(<Harness />);
    const user = userEvent.setup();
    shot(/Beach 1/).focus();
    await user.keyboard("{Enter}{Delete}");
    expect(screen.queryByRole("button", { name: /Beach/ })).toBeNull();
    expect(shot(/Dinner/)).toBeInTheDocument();
  });

  it("gives renderItem the group, and moves a grouped item alone when the app takes no group moves", () => {
    const changes: [string, TimelineChange][] = [];
    renderWithStrata(
      <Harness
        onGroupMove={undefined}
        onChange={(id, c) => changes.push([id, c])}
        renderItem={(item, { group }) => <span>{`${item.label}|${group?.label ?? "-"}`}</span>}
      />,
    );
    expect(screen.getByText("Beach 1|Beach")).toBeInTheDocument();
    expect(screen.getByText("Lone shot|-")).toBeInTheDocument();
    const b = shot(/Beach 2/);
    fireEvent.pointerDown(b, { button: 0, clientX: 120, clientY: 10 });
    fireEvent.pointerMove(b, { clientX: 140, clientY: 10 });
    fireEvent.pointerUp(b, { button: 0, clientX: 140, clientY: 10 });
    expect(changes[0][0]).toBe("s2");
  });
});

describe("noGroupOverlap", () => {
  it("allows a move that keeps members apart from outsiders and names the member and the item in the way", () => {
    const rule = noGroupOverlap(base);
    expect(rule("g1", 5)).toBeNull();
    expect(rule("g1", 30)).toBe("Beach 2 would overlap Dinner.");
    expect(rule("g2", 15)).toBe("Dinner would overlap Lone shot.");
  });
});

describe("Timeline groups, edge cases", () => {
  it("treats an empty-string group id as a group", () => {
    renderWithStrata(
      <Timeline
        label="Edit"
        lanes={lanes}
        items={[
          { id: "a", lane: "v", start: 0, length: 5, label: "One", group: "" },
          { id: "b", lane: "v", start: 5, length: 5, label: "Two", group: "" },
        ]}
        groups={[{ id: "", label: "Scene" }]}
        to={60}
        zoom={10}
      />,
    );
    expect(shot(/One/)).toHaveAccessibleName(/group Scene/);
  });

  it("ends a pointer drag when a key is pressed, applying nothing", async () => {
    const moves: unknown[] = [];
    renderWithStrata(<Harness onMove={(...a) => moves.push(a)} />);
    const a = shot(/Beach 1/);
    fireEvent.pointerDown(a, { button: 0, clientX: 50, clientY: 10 });
    fireEvent.pointerMove(a, { clientX: 100, clientY: 10 });
    fireEvent.keyDown(a, { key: "Shift" });
    fireEvent.pointerUp(a, { button: 0, clientX: 100, clientY: 10 });
    expect(moves).toEqual([]);
  });
});
