import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SceneScrubber, type ScrubberStop } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A slider along a story's scenes (issue #535): the value is a stop's id.

const stops: ScrubberStop[] = [
  { id: "a", label: "The hat is on the peg" },
  { id: "b", label: "The frog is out", say: "frog out" },
  { id: "c", label: "The frog is home" },
];

function Round(props: Partial<React.ComponentProps<typeof SceneScrubber>>) {
  const [value, setValue] = React.useState<string | null>("a");
  return <SceneScrubber label="Scenes" stops={stops} value={value} onChange={setValue} {...props} />;
}

describe("SceneScrubber", () => {
  it("moves with the arrow keys and Home and End, saying each stop reached", async () => {
    const onSay = vi.fn();
    renderWithStrata(<Round onSay={onSay} renderScene={(s) => <p>{`Scene: ${s.label}`}</p>} />);
    expect(screen.getByText("Scene: The hat is on the peg")).toBeInTheDocument();
    const thumb = screen.getByRole("slider");
    expect(thumb).toHaveAttribute("aria-valuetext", "The hat is on the peg");
    thumb.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onSay).toHaveBeenLastCalledWith("frog out");
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuetext", "The frog is out");
    expect(screen.getByText("Scene: The frog is out")).toBeInTheDocument();
    await userEvent.keyboard("{End}");
    expect(screen.getByText("Scene: The frog is home")).toBeInTheDocument();
    await userEvent.keyboard("{Home}");
    expect(screen.getByText("Scene: The hat is on the peg")).toBeInTheDocument();
  });

  it("moves to a stop that is tapped", async () => {
    renderWithStrata(<Round renderScene={(s) => <p>{`Scene: ${s.label}`}</p>} />);
    await userEvent.click(screen.getByRole("button", { name: "The frog is home" }));
    expect(screen.getByText("Scene: The frog is home")).toBeInTheDocument();
  });

  it("flags the stop an event happened at, in mark mode", async () => {
    const onMark = vi.fn();
    renderWithStrata(<Round mode="mark" onMark={onMark} flagLabel="Flag this scene" flag="b" />);
    expect(screen.getByRole("button", { name: "The frog is out, flagged" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Flag this scene" }));
    expect(onMark).toHaveBeenCalledWith("a");
    expect(() => renderWithStrata(<Round mode="mark" />)).toThrow(RangeError);
  });

  it("is only the stops to tap in pick mode, with none chosen at first", async () => {
    const onChange = vi.fn();
    renderWithStrata(<SceneScrubber label="Which scene" stops={stops} value={null} onChange={onChange} mode="pick" />);
    expect(screen.queryByRole("slider")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "The frog is out" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("hides the labels for a listening round, and at six stops, but keeps the names", () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, label: `Scene ${i + 1}` }));
    const { container, unmount } = renderWithStrata(<Round showLabels={false} />);
    expect(container.querySelector(".type-caption")).toBeNull();
    expect(screen.getByRole("button", { name: "The frog is out" })).toBeInTheDocument();
    unmount();
    const r = renderWithStrata(<SceneScrubber label="Scenes" stops={six} value="s0" onChange={() => {}} />);
    expect(r.container.querySelector(".type-caption")).toBeNull();
    expect(screen.getByRole("button", { name: "Scene 6" })).toBeInTheDocument();
  });

  it("takes null only in pick mode", () => {
    expect(() => renderWithStrata(<SceneScrubber label="S" stops={stops} value={null} onChange={() => {}} />)).toThrow(
      RangeError,
    );
  });

  it("takes three to six stops and a stop it knows", () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({ id: `s${i}`, label: `Scene ${i}` }));
    expect(() => renderWithStrata(<SceneScrubber label="S" stops={seven} value="s0" onChange={() => {}} />)).toThrow(
      RangeError,
    );
    expect(() =>
      renderWithStrata(<SceneScrubber label="S" stops={stops.slice(0, 2)} value="a" onChange={() => {}} />),
    ).toThrow(RangeError);
    expect(() => renderWithStrata(<SceneScrubber label="S" stops={stops} value="zzz" onChange={() => {}} />)).toThrow(
      RangeError,
    );
  });
});
