import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { ComparisonCountBoard } from "../../src/components/comparison-count";
import { comparison } from "../../stories/fixtures/picture-questions";
import { renderWithStrata } from "../../src/testing";

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const last = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)![0];
const show = (key: string) => {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  renderWithStrata(<ComparisonCountBoard stimulus={comparison[key]!} onChange={onChange} onSubmit={onSubmit} />);
  return { onChange, onSubmit };
};

it("draws a counting group five to a row, so a narrow panel still shows each thing", () => {
  const { container } = renderWithStrata(
    <ComparisonCountBoard
      stimulus={{
        ...comparison.count!,
        scene: [{ id: "a", label: "car", items: 12, magnitude: null, attributes: {} }],
        ids: ["a"],
        picture: undefined,
      }}
    />,
  );
  expect(container.querySelector("svg[viewBox='0 0 500 301']")).toBeTruthy();
});

describe("ComparisonCountBoard", () => {
  it("renders every variant with nothing chosen and Check disabled", () => {
    for (const key of Object.keys(comparison)) {
      const view = renderWithStrata(<ComparisonCountBoard stimulus={comparison[key]!} onSubmit={vi.fn()} />);
      expect(screen.getByText(comparison[key]!.prompt)).toBeInTheDocument();
      if (key !== "signs") expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
      view.unmount();
    }
  });

  it("reports a number, including zero, and submits it", () => {
    const { onSubmit } = show("count");
    click("How many 0");
    click("Check");
    expect(last(onSubmit)).toEqual({ n: 0 });
  });

  it("has keys for what is drawn and for the target, and no more", () => {
    const few = {
      ...comparison.count!,
      scene: [{ id: "a", label: "car", items: 3, magnitude: null, attributes: {} }],
      ids: ["a"],
      picture: undefined,
    };
    const keys = () => screen.getAllByRole("button", { name: /^How many \d+$/ });
    const view = renderWithStrata(<ComparisonCountBoard stimulus={few} />);
    expect(keys()).toHaveLength(6);
    view.unmount();
    renderWithStrata(<ComparisonCountBoard stimulus={{ ...few, op: "total", target: 10 }} />);
    expect(keys()).toHaveLength(21);
  });

  it("asks by how many only when the sides differ", () => {
    const { onChange } = show("compare");
    click("Same");
    expect(last(onChange)).toEqual({ side: "same", difference: 0 });
    expect(screen.queryByRole("group", { name: "How many more or fewer" })).toBeNull();
  });

  it.each([
    ["more", "How many more"],
    ["fewer", "How many fewer"],
    [null, "How many more or fewer"],
  ])("asks the difference the way the question does (%s)", (direction, label) => {
    renderWithStrata(<ComparisonCountBoard stimulus={{ ...comparison.compare!, direction }} onSubmit={vi.fn()} />);
    expect(screen.getByRole("group", { name: label })).toBeInTheDocument();
  });

  it("answers nobody or a set of items", () => {
    const { onChange } = show("relative");
    click("Nobody");
    expect(last(onChange)).toEqual({ ids: [] });
    const label = comparison.relative!.scene[0]!.label;
    click(label);
    expect(last(onChange)).toEqual({ ids: [comparison.relative!.scene[0]!.id] });
    click(label);
    expect(last(onChange)).toEqual({ ids: [] });
  });

  it("keeps a list of signs per gap", () => {
    const { onChange, onSubmit } = show("signs");
    const gaps = comparison.signs!.ids.length - 1;
    for (let g = 1; g <= gaps; g++) click(`Box ${g} <`);
    expect(last(onChange).signs).toEqual(Array.from({ length: gaps }, () => ["<"]));
    click("Check");
    expect(last(onSubmit).signs).toHaveLength(gaps);
  });

  it("joins two groups and takes the join back", () => {
    const { onChange } = show("match");
    const [a, b] = comparison.match!.scene;
    click(a!.label);
    click(b!.label);
    expect(last(onChange)).toEqual({ pairs: [[a!.id, b!.id]] });
    fireEvent.click(within(screen.getByRole("list", { name: "Joined" })).getByRole("button"));
    expect(last(onChange)).toEqual({ pairs: [] });
  });

  it("says yes or no, and stays open after a miss", () => {
    const { onChange } = show("possible");
    click("No");
    expect(last(onChange)).toEqual({ possible: false });
    renderWithStrata(<ComparisonCountBoard stimulus={comparison.possible!} verdict={{ correct: false, score: 0 }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Not yet");
    expect(screen.getAllByRole("button", { name: "Yes" }).at(-1)).toBeEnabled();
  });

  it("draws lengths as bars", () => {
    show("lengths");
    expect(screen.getByRole("img", { name: "brown" })).toBeInTheDocument();
  });
});
