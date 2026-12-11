import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { ReadAlong } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A run read a part at a time, the gap left lit (Flashtap's Missing number).

const parts = ["4", "5", "?", "7"].map((text, i) => ({ key: `p${i}`, text }));
const part = (key: string) => document.querySelector(`[data-part="${key}"]`) as HTMLElement;

describe("ReadAlong", () => {
  it("draws the run as a group named as it is said, its parts hidden from a reader", () => {
    renderWithStrata(<ReadAlong parts={parts} label="4, 5, missing, 7" />);
    const run = screen.getByRole("group", { name: "4, 5, missing, 7" });
    expect(run).toHaveTextContent("45?7");
    expect(part("p0").closest("[aria-hidden]")).not.toBeNull();
  });

  it("lights the part being said, and the target only once nothing is being said", () => {
    const { rerender } = renderWithStrata(<ReadAlong parts={parts} label="run" reading="p1" target="p2" />);
    expect(part("p1")).toHaveAttribute("data-reading");
    expect(part("p2")).not.toHaveAttribute("data-target");
    rerender(<ReadAlong parts={parts} label="run" target="p2" />);
    expect(part("p1")).not.toHaveAttribute("data-reading");
    expect(part("p2")).toHaveAttribute("data-target");
    expect(part("p2")).toHaveClass("beckon-loop");
  });

  it("is a button to hear it again when it has onPress", async () => {
    let pressed = 0;
    renderWithStrata(<ReadAlong parts={parts} label="4, 5, missing, 7" onPress={() => (pressed += 1)} />);
    await userEvent.click(screen.getByRole("button", { name: "4, 5, missing, 7" }));
    expect(pressed).toBe(1);
  });
});

// Issue #528: a gap that is a sound icon, words hidden for listening, and a part tapped as a choice.
describe("ReadAlong gap, hideText and tapping a part", () => {
  const sentence = [
    { key: "w0", text: "The" },
    { key: "w1", text: "duck" },
    { key: "w2", text: "ran" },
  ];

  it("draws a gap as a box with a sound icon, never a blank, and pulses it as the target", () => {
    renderWithStrata(
      <ReadAlong
        parts={[sentence[0]!, { key: "gap", text: null, gap: true }, sentence[2]!]}
        target="gap"
        label="The, missing, ran"
      />,
    );
    const gap = part("gap");
    expect(gap.querySelector("svg")).not.toBeNull();
    expect(gap).toHaveTextContent("");
    expect(gap).toHaveAttribute("data-target");
    expect(gap).toHaveClass("beckon-loop");
  });

  it("shows the word in the gap once it has its text, and lights it as the sentence is said whole", () => {
    renderWithStrata(
      <ReadAlong
        parts={[sentence[0]!, { key: "gap", text: "duck", gap: true }, sentence[2]!]}
        reading="gap"
        label="The duck ran"
      />,
    );
    expect(part("gap")).toHaveTextContent("duck");
    expect(part("gap")).toHaveAttribute("data-reading");
  });

  it("draws bars in place of the words when the text is hidden, and a gap its icon", () => {
    renderWithStrata(
      <ReadAlong parts={[sentence[0]!, { key: "gap", text: null, gap: true }]} hideText label="sentence" />,
    );
    expect(part("w0")).toHaveTextContent("");
    expect(part("w0").querySelector("span")).not.toBeNull();
    expect(part("gap").querySelector("svg")).not.toBeNull();
    expect(screen.getByRole("group", { name: "sentence" })).toBeInTheDocument();
  });

  it("makes each part a named button with ChoiceGrid's states, wrong neutral, closing on the right one", async () => {
    const chosen: string[] = [];
    function Round() {
      const [tried, setTried] = React.useState<string[]>([]);
      return (
        <ReadAlong
          label="Tap the longest word"
          parts={sentence}
          onChoosePart={(k) => {
            chosen.push(k);
            setTried((t) => [...t, k]);
          }}
          partState={(k) => (!tried.includes(k) ? "open" : k === "w1" ? "right" : "wrong")}
          marks={{ wrong: "Not this one", right: "Right", answer: "This one" }}
        />
      );
    }
    renderWithStrata(<Round />);
    await userEvent.click(screen.getByRole("button", { name: "ran" }));
    expect(screen.getByRole("button", { name: "ran, not this one" })).toBeDisabled();
    expect(screen.getByText("Not this one")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "duck" }));
    expect(screen.getByRole("button", { name: "duck, right" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "The" })).toBeDisabled(); // the round is over
    expect(chosen).toEqual(["w2", "w1"]);
  });

  it("names a part by its label when its text is not a word", () => {
    renderWithStrata(
      <ReadAlong
        label="x"
        parts={[{ key: "g", text: null, gap: true, label: "the missing word" }]}
        onChoosePart={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: "the missing word" })).toBeInTheDocument();
  });
});
