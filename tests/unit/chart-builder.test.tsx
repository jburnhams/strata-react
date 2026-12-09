import { describe, expect, it } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChartBuilder, bump, type ChartKind } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A chart the learner builds a count at a time: tally, pictogram, blocks or table.

const pets = [
  { id: "cat", label: "Cat" },
  { id: "dog", label: "Dog" },
];

function Building({
  kind,
  start = {},
  max,
  locked,
}: {
  kind?: ChartKind;
  start?: Record<string, number>;
  max?: number;
  locked?: boolean;
}) {
  const [counts, setCounts] = React.useState(start);
  return (
    <ChartBuilder
      label="Our pets"
      categories={pets}
      counts={counts}
      onChange={setCounts}
      kind={kind}
      max={max}
      locked={locked}
    />
  );
}

describe("bump", () => {
  it("adds and takes one off between zero and the most, without changing its input", () => {
    const start = { cat: 2 };
    expect(bump(start, "cat", 1)).toEqual({ cat: 3 });
    expect(bump(start, "dog", 1)).toEqual({ cat: 2, dog: 1 });
    expect(bump({ cat: 0 }, "cat", -1)).toEqual({ cat: 0 });
    expect(bump({ cat: 5 }, "cat", 1, 5)).toEqual({ cat: 5 });
    expect(start).toEqual({ cat: 2 });
  });
});

describe("ChartBuilder", () => {
  it("adds one to a category with its own named button, and shows it as tally marks by default", async () => {
    renderWithStrata(<Building />);
    await userEvent.click(screen.getByRole("button", { name: "Add one Cat" }));
    await userEvent.click(screen.getByRole("button", { name: "Add one Cat" }));
    expect(screen.getByRole("img", { name: "Cat, 2 in tally marks" })).toBeInTheDocument();
  });

  it("takes one off, and cannot go below none", async () => {
    renderWithStrata(<Building start={{ cat: 1 }} />);
    await userEvent.click(screen.getByRole("button", { name: "Take one Cat off" }));
    expect(screen.getByRole("button", { name: "Take one Cat off" })).toBeDisabled();
    expect(screen.getByRole("img", { name: "Cat, 0 in tally marks" })).toBeInTheDocument();
  });

  it("stops at the most", async () => {
    renderWithStrata(<Building start={{ cat: 2 }} max={3} />);
    await userEvent.click(screen.getByRole("button", { name: "Add one Cat" }));
    expect(screen.getByRole("button", { name: "Add one Cat" })).toBeDisabled();
  });

  it("draws a picture, a block or a numeral per count", async () => {
    const pict = renderWithStrata(<Building kind="pictogram" start={{ cat: 3 }} />);
    expect(pict.container.querySelector('[data-row="cat"] [data-drawn]')?.children).toHaveLength(3);
    pict.unmount();
    const blocks = renderWithStrata(<Building kind="blocks" start={{ dog: 4 }} />);
    expect(blocks.container.querySelector('[data-row="dog"] [data-drawn]')?.children).toHaveLength(4);
    blocks.unmount();
    const table = renderWithStrata(<Building kind="table" start={{ cat: 7 }} />);
    expect(table.container.querySelector('[data-row="cat"]')?.textContent).toContain("7");
  });

  it("draws the app's own picture", () => {
    const { container } = renderWithStrata(
      <ChartBuilder
        label="Pets"
        categories={pets}
        counts={{ cat: 2 }}
        onChange={() => {}}
        kind="pictogram"
        renderPicture={(c) => <i>{c.id}</i>}
      />,
    );
    expect(container.querySelectorAll("i")).toHaveLength(2);
  });

  it("stops every button when the round is locked", () => {
    renderWithStrata(<Building locked start={{ cat: 1 }} />);
    expect(screen.getByRole("button", { name: "Add one Cat" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Take one Cat off" })).toBeDisabled();
  });

  it("refuses a chart it cannot draw", () => {
    expect(() => renderWithStrata(<Building max={0} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Building start={{ cat: 30 }} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<Building start={{ cat: 1.5 }} />)).toThrow(RangeError);
    expect(() => renderWithStrata(<ChartBuilder label="x" categories={[]} counts={{}} onChange={() => {}} />)).toThrow(
      RangeError,
    );
  });
});

describe("review fixes", () => {
  it("treats an id that is an inherited property name as zero", () => {
    expect(bump({}, "constructor", 1)).toEqual({ constructor: 1 });
  });
});
