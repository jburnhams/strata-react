import * as React from "react";
import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SpeakerTimeline, UNCLEAR, type SpeakerTimelineProps, type SpeakerTurn } from "../../src";
import { renderWithStrata } from "../../src/testing";

const start: SpeakerTurn[] = [
  { id: "a", start: 1, end: 4, speaker: "S1" },
  { id: "b", start: 5, end: 9, speaker: "S2" },
];
const model: SpeakerTurn[] = [{ id: "m1", start: 10, end: 12, speaker: "S3" }];

function Harness(props: Partial<SpeakerTimelineProps> & { steps?: string[]; at?: number; initial?: SpeakerTurn[] }) {
  const { steps = [], at = 2, initial = start, ...rest } = props;
  const [turns, setTurns] = React.useState(initial);
  const [position, setPosition] = React.useState(at);
  return (
    <>
      <SpeakerTimeline
        label="Who speaks"
        turns={turns}
        onChange={(e) => {
          steps.push(e.step);
          setTurns(e.turns);
        }}
        references={[{ id: "nemo", label: "A", turns: model }]}
        to={20}
        zoom={20}
        position={position}
        onPositionChange={setPosition}
        formatTime={(t) => `${t}s`}
        {...rest}
      />
      <output aria-label="turns">{turns.map((t) => `${t.speaker} ${t.start}-${t.end}`).join("; ")}</output>
    </>
  );
}

const shown = () => screen.getByLabelText("turns").textContent;

describe("SpeakerTimeline", () => {
  it("draws a lane per voice, the unclear lane and each answer read-only below", () => {
    renderWithStrata(<Harness />);
    for (const name of ["S1", "S2", "Unclear", "A"]) expect(screen.getByRole("group", { name })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /A: S3/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rename S1" })).toBeInTheDocument();
  });

  it("splits the turn under the playhead with s, and names the step", async () => {
    const user = userEvent.setup();
    const steps: string[] = [];
    renderWithStrata(<Harness steps={steps} />);
    screen.getByRole("button", { name: /^S1, / }).focus();
    await user.keyboard("s");
    expect(steps).toEqual(["Split S1 at 2s"]);
    expect(shown()).toBe("S1 1-2; S1 2-4; S2 5-9");
  });

  it("gives the chosen turn to a voice by its number, to a new voice, and marks one unclear", async () => {
    const user = userEvent.setup();
    const steps: string[] = [];
    renderWithStrata(<Harness steps={steps} />);
    screen.getByRole("button", { name: /^S2, / }).focus();
    await user.keyboard("{Enter}1");
    expect(shown()).toBe("S1 1-4; S1 5-9");
    await user.keyboard("n"); // the turn keeps the focus in its new lane
    expect(shown()).toBe("S1 1-4; Voice 2 5-9");
    await user.keyboard("u");
    expect(shown()).toBe(`S1 1-4; ${UNCLEAR} 5-9`);
    expect(steps).toEqual(["Gave turn to S1", "Gave turn to Voice 2", "Marked turn unclear"]);
  });

  it("moves an edge to the playhead and joins with the next turn of the voice", async () => {
    const user = userEvent.setup();
    const steps: string[] = [];
    renderWithStrata(<Harness steps={steps} at={3} />);
    screen.getByRole("button", { name: /^S1, / }).focus();
    await user.keyboard("{Enter}]]");
    expect(shown()).toBe("S1 1-3; S2 5-9");
    await user.keyboard("[[");
    expect(steps).toEqual(["S1's turn ends at 3s"]); // a start at the end would leave nothing: refused
  });

  it("refuses to move another answer's turn, and copies it in with c", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Harness />);
    const ref = screen.getByRole("button", { name: /A: S3/ });
    ref.focus();
    await user.keyboard("{Enter}{Control>}{ArrowRight}{/Control}");
    expect(screen.getByText(/Another answer is read-only/)).toBeInTheDocument();
    await user.keyboard("c");
    expect(shown()).toBe("S1 1-4; S2 5-9; S3 10-12");
  });

  it("gives a turn to another voice when it is moved to that voice's lane", async () => {
    const user = userEvent.setup();
    const steps: string[] = [];
    renderWithStrata(<Harness steps={steps} />);
    screen.getByRole("button", { name: /^S1, / }).focus();
    await user.keyboard("{Enter}{Control>}{ArrowDown}{/Control}");
    expect(shown()).toBe("S2 1-4; S2 5-9");
    expect(steps).toEqual(["Gave turn to S2"]);
  });

  it("removes the chosen turns with Delete and renames a voice from its lane", async () => {
    const user = userEvent.setup();
    const steps: string[] = [];
    renderWithStrata(<Harness steps={steps} />);
    await user.click(screen.getByRole("button", { name: "Rename S2" }));
    const input = screen.getByRole("textbox", { name: "Name" });
    await user.clear(input);
    await user.type(input, "Mum{Enter}");
    expect(shown()).toBe("S1 1-4; Mum 5-9");
    screen.getByRole("button", { name: /^S1, / }).focus();
    await user.keyboard("{Enter}{Delete}");
    expect(shown()).toBe("Mum 5-9");
    expect(steps).toEqual(["Renamed S2 to Mum", "Removed a turn"]);
  });

  it("keeps the focus on the turn the person is on when several go to another voice", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Harness selectedIds={new Set(["a", "b"])} />);
    screen.getByRole("button", { name: /^S2, / }).focus();
    await user.keyboard("n");
    expect(shown()).toBe("Voice 3 1-4; Voice 3 5-9");
    expect(document.activeElement?.getAttribute("data-item")).toBe("t:b");
    await user.keyboard("u"); // the next key still reaches the chosen turns
    expect(shown()).toBe(`${UNCLEAR} 1-4; ${UNCLEAR} 5-9`);
  });

  it("treats the app's own ids and names as its own, whatever they start with", async () => {
    const user = userEvent.setup();
    const steps: string[] = [];
    const initial = [{ id: "ref:x", start: 1, end: 4, speaker: "ref:Tom" }];
    renderWithStrata(<Harness steps={steps} initial={initial} />);
    expect(screen.getByRole("group", { name: "ref:Tom" })).toBeInTheDocument();
    screen.getByRole("button", { name: /^ref:Tom, / }).focus();
    await user.keyboard("{Enter}{Control>}{ArrowRight}{/Control}");
    expect(screen.queryByText(/Another answer is read-only/)).toBeNull();
    expect(steps).toEqual(["Moved ref:Tom's turn to 1.1s"]);
    await user.keyboard("{Delete}");
    expect(shown()).toBe("");
  });
});
