import * as React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { renderWithStrata } from "../../src/testing";
import { ColourMixer, Experiment, mixOf, SinkFloat } from "../../src/index";

const items = [
  { key: "cork", label: "Cork", floats: true, draw: "🟤" },
  { key: "coin", label: "Coin", floats: false, draw: "🪙" },
];
const words = { run: "Run it", right: "You were right.", notYet: "Not quite." };

function Demo({ guess }: { guess?: string }) {
  const [p, setP] = React.useState<string | null>(guess ?? null);
  const [ran, setRan] = React.useState(false);
  return (
    <Experiment
      label="Sink or float"
      question="Will the coin float?"
      options={[
        { key: "float", label: "Float" },
        { key: "sink", label: "Sink" },
      ]}
      prediction={p}
      onPredict={setP}
      onRun={() => setRan(true)}
      ran={ran}
      outcome="sink"
      resultText="The coin sank."
      words={words}
      scene={(r) => <SinkFloat items={items} ran={r} />}
    />
  );
}

describe("Experiment", () => {
  it("needs a guess before Run it, then marks the guess", async () => {
    renderWithStrata(<Demo />);
    expect(screen.getByRole("button", { name: "Run it" })).toBeDisabled();
    expect(screen.getByRole("img")).toHaveAccessibleName(/Cork above the water/);
    await userEvent.click(screen.getByRole("button", { name: "Sink" }));
    await userEvent.click(screen.getByRole("button", { name: "Run it" }));
    expect(screen.getByRole("status")).toHaveTextContent("You were right. The coin sank.");
    expect(screen.getByRole("img")).toHaveAccessibleName(/Cork floats, Coin sinks/);
    expect(screen.getByRole("button", { name: "Float" })).toBeDisabled();
  });
  it("says not yet for a wrong guess", async () => {
    renderWithStrata(<Demo guess="float" />);
    await userEvent.click(screen.getByRole("button", { name: "Run it" }));
    expect(screen.getByRole("status")).toHaveTextContent("Not quite.");
    expect(document.querySelector('[data-item="cork"]')).toHaveAttribute("data-at", "top");
    expect(document.querySelector('[data-item="coin"]')).toHaveAttribute("data-at", "bottom");
  });
  it("refuses a run with no guess and an empty tank", () => {
    expect(() =>
      renderWithStrata(
        <Experiment
          label="x"
          question="q"
          options={[]}
          prediction={null}
          onPredict={() => {}}
          onRun={() => {}}
          ran
          words={words}
          scene={() => null}
        />,
      ),
    ).toThrow(RangeError);
    expect(() => renderWithStrata(<SinkFloat items={[]} ran={false} />)).toThrow(RangeError);
  });
});

const paints = [
  { key: "red", label: "Red", css: "#c00" },
  { key: "yellow", label: "Yellow", css: "#fc0" },
  { key: "blue", label: "Blue", css: "#00c" },
];
const mixes = [{ a: "red", b: "yellow", result: { key: "orange", label: "Orange", css: "#f80" } }];

describe("ColourMixer", () => {
  it("looks a pair up in either order", () => {
    expect(mixOf(mixes, "yellow", "red")?.label).toBe("Orange");
    expect(mixOf(mixes, "red", "blue")).toBeNull();
  });
  it("names the paints and what they make", async () => {
    const picks: string[] = [];
    const { rerender } = renderWithStrata(
      <ColourMixer label="Mix" paints={paints} mixes={mixes} first="red" second={null} onPick={(k) => picks.push(k)} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Choose two paints");
    await userEvent.click(screen.getByRole("button", { name: "Yellow" }));
    expect(picks).toEqual(["yellow"]);
    rerender(<ColourMixer label="Mix" paints={paints} mixes={mixes} first="red" second="yellow" onPick={() => {}} />);
    expect(screen.getByRole("status")).toHaveTextContent("Red and Yellow: Orange");
    rerender(<ColourMixer label="Mix" paints={paints} mixes={mixes} first="red" second="blue" onPick={() => {}} />);
    expect(screen.getByRole("status")).toHaveTextContent("Red and Blue: No new colour");
  });
});

describe("review fixes", () => {
  it("needs an outcome once it has run", () => {
    expect(() =>
      renderWithStrata(
        <Experiment
          label="x"
          question="q"
          options={[{ key: "a", label: "A" }]}
          prediction="a"
          onPredict={() => {}}
          onRun={() => {}}
          ran
          words={words}
          scene={() => null}
        />,
      ),
    ).toThrow(RangeError);
  });
});
