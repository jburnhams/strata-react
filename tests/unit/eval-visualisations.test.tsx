import { describe, expect, it, vi } from "vite-plus/test";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  BoxOverlay,
  ConfusionMatrix,
  ForestPlot,
  MetricDistribution,
  PipelineDiagram,
  ScatterFrontier,
  SliceMatrix,
  SpecimenDeck,
  deterministicJitter,
  ecdfPoints,
  niceScale,
  paretoFrontier,
  summarizeDistribution,
  useBoxes,
} from "../../src";
import { renderWithStrata } from "../../src/testing";

describe("eval-charts math helpers", () => {
  it("computes clean niceScale bounds containing all values", () => {
    const s = niceScale(-1.4, 2.7, 5);
    expect(s.min).toBeLessThanOrEqual(-1.4);
    expect(s.max).toBeGreaterThanOrEqual(2.7);
    expect(s.ticks.length).toBeGreaterThanOrEqual(3);
  });

  it("identifies non-dominated Pareto frontier points for mixed directions", () => {
    const pts = [
      { id: "a", x: 1.0, y: 0.9 }, // fast & high quality -> frontier
      { id: "b", x: 2.0, y: 0.85 }, // slower & worse -> dominated by a
      { id: "c", x: 3.0, y: 0.96 }, // slower & highest quality -> frontier
      { id: "d", x: 0.5, y: 0.8 }, // fastest & lower quality -> frontier
    ];
    const res = paretoFrontier(pts, "lower", "higher");
    expect([...res.ids].sort()).toEqual(["a", "c", "d"]);
    expect(res.ordered.map((p) => p.id)).toEqual(["d", "a", "c"]);
  });

  it("summarizes distributions and builds ECDF steps", () => {
    const summary = summarizeDistribution([10, 2, 8, 4, 6]);
    expect(summary).toEqual({ n: 5, min: 2, p25: 4, median: 6, p75: 8, max: 10, mean: 6 });

    const ecdf = ecdfPoints([1, 2, 2, 4]);
    expect(ecdf).toEqual([
      { x: 1, y: 0.25 },
      { x: 2, y: 0.75 },
      { x: 4, y: 1.0 },
    ]);
  });

  it("produces deterministic jitter in [-1, 1]", () => {
    const a = deterministicJitter("cand:item-1");
    const b = deterministicJitter("cand:item-1");
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(-1);
    expect(a).toBeLessThanOrEqual(1);
  });
});

describe("ForestPlot", () => {
  it("renders paired effects, guards, verdicts, and supports row selection", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderWithStrata(
      <ForestPlot
        label="Paired DER improvement vs pyannote"
        formatValue={(v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} pts`}
        minEffect={2.0}
        minEffectLabel="Min effect (+2.0 pts)"
        onSelect={onSelect}
        rows={[
          {
            id: "pyannote",
            label: "pyannote-community-1",
            estimate: 0,
            n: 60,
            baseline: true,
            verdict: { label: "Baseline", tone: "neutral" },
          },
          {
            id: "nemotron",
            label: "nemotron-3",
            estimate: 4.6,
            low: 3.4,
            high: 5.9,
            n: 60,
            guards: [{ label: "Latency", passed: true }],
            verdict: { label: "Adopt", tone: "success" },
          },
        ]}
      />,
    );

    expect(screen.getAllByText("Paired DER improvement vs pyannote").length).toBeGreaterThan(0);
    expect(screen.getByRole("table", { name: "Paired DER improvement vs pyannote" })).toBeInTheDocument();
    expect(screen.getAllByText("+4.6 pts").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Adopt").length).toBeGreaterThan(0);
    expect(screen.getByText("Latency")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /nemotron-3/i }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "nemotron" }));
  });
});

describe("ScatterFrontier", () => {
  it("computes frontier, supports axis switching and point selection", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderWithStrata(
      <ScatterFrontier
        label="Vectorisation quality vs complexity"
        xAxis={[
          { id: "kb", label: "SVG size (KB)", direction: "lower", format: (v) => `${v} KB` },
          { id: "nodes", label: "Nodes", direction: "lower", format: (v) => `${v}` },
        ]}
        yAxis={{ id: "f1", label: "Ink F1", direction: "higher", format: (v) => `${Math.round(v * 100)}%` }}
        onSelect={onSelect}
        points={[
          { id: "potrace", label: "Potrace", group: "Tracer", values: { kb: 12, nodes: 320, f1: 0.82 }, n: 30 },
          { id: "vtracer", label: "VTracer", group: "Tracer", values: { kb: 28, nodes: 610, f1: 0.79 }, n: 30 },
          { id: "hybrid", label: "Potrace + VLM", group: "Hybrid", values: { kb: 18, nodes: 410, f1: 0.91 }, n: 30 },
        ]}
      />,
    );

    const hybridBtn = screen.getByRole("button", { name: /Potrace \+ VLM.*Pareto frontier/i });
    await user.click(hybridBtn);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "hybrid" }));

    const xSelect = screen.getByLabelText("X axis metric");
    await user.selectOptions(xSelect, "nodes");
    expect(screen.getAllByText(/Nodes/).length).toBeGreaterThan(0);
  });
});

describe("MetricDistribution", () => {
  it("renders strip summary, missing counts, accessible item selection, and toggles to ECDF", async () => {
    const user = userEvent.setup();
    const onItemSelect = vi.fn();
    renderWithStrata(
      <MetricDistribution
        label="Per-item DER distribution"
        metricLabel="DER (%)"
        formatValue={(v) => `${v.toFixed(1)}%`}
        onItemSelect={onItemSelect}
        series={[
          {
            id: "base",
            label: "pyannote",
            baseline: true,
            items: [
              { id: "1", label: "Clip 1", value: 8.0 },
              { id: "2", label: "Clip 2", value: 11.0 },
              { id: "3", label: "Clip 3", value: 14.0 },
            ],
          },
          {
            id: "nemo",
            label: "nemotron-3",
            missing: 2,
            items: [
              { id: "1", label: "Clip 1", value: 4.0 },
              { id: "2", label: "Clip 2", value: 6.0 },
              { id: "3", label: "Clip 3", value: 8.5 },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByText("2 miss")).toBeInTheDocument();

    // Observation dots are accessible React Aria buttons when onItemSelect is provided.
    const dotBtn = screen.getByRole("button", { name: "nemotron-3, Clip 2: 6.0%" });
    dotBtn.focus();
    await user.keyboard("{Enter}");
    expect(onItemSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: "nemo" }),
      expect.objectContaining({ id: "2", value: 6.0 }),
    );

    await user.click(screen.getByRole("button", { name: "ECDF" }));
    expect(screen.getByRole("img", { name: "Per-item DER distribution ECDF" })).toBeInTheDocument();
  });
});

describe("SliceMatrix", () => {
  it("flags low-N slices and fires cell selection", async () => {
    const user = userEvent.setup();
    const onCellSelect = vi.fn();
    renderWithStrata(
      <SliceMatrix
        label="DER by channel"
        direction="lower"
        formatValue={(v) => `${v.toFixed(1)}%`}
        formatDelta={(d) => `${d >= 0 ? "+" : ""}${d.toFixed(1)}`}
        lowNThreshold={5}
        onCellSelect={onCellSelect}
        columns={[
          { id: "clean", label: "Clean", n: 30 },
          { id: "tiny", label: "Edge", n: 3 },
        ]}
        rows={[
          { id: "base", label: "pyannote", baseline: true, cells: { clean: { value: 11.4 }, tiny: { value: 15.0 } } },
          {
            id: "nemo",
            label: "nemotron-3",
            cells: { clean: { value: 5.5, delta: -5.9 }, tiny: { value: 7.0, delta: -8.0 } },
          },
        ]}
      />,
    );

    expect(screen.getAllByText("low N").length).toBeGreaterThan(0);
    const table = screen.getByRole("table");
    const cellBtn = within(table).getByRole("button", { name: /5\.5%/ });
    await user.click(cellBtn);
    expect(onCellSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: "nemo" }),
      expect.objectContaining({ id: "clean" }),
      expect.objectContaining({ value: 5.5 }),
    );
  });
});

describe("ConfusionMatrix", () => {
  it("renders counts, percentages, summary stats and handles clicks", async () => {
    const user = userEvent.setup();
    const onCellSelect = vi.fn();
    renderWithStrata(
      <ConfusionMatrix
        label="Image kind confusion"
        rowLabels={["Engraving", "Woodcut"]}
        counts={[
          [18, 2],
          [1, 19],
        ]}
        summary={[{ label: "Accuracy", value: "92.5%" }]}
        onCellSelect={onCellSelect}
      />,
    );

    expect(screen.getByText("N=40")).toBeInTheDocument();
    expect(screen.getByText("92.5%")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Reference Engraving, Predicted Woodcut: 2/i }));
    expect(onCellSelect).toHaveBeenCalledWith({
      row: 0,
      col: 1,
      rowLabel: "Engraving",
      colLabel: "Woodcut",
      count: 2,
    });
  });

  it("formats rare nonzero shares as <1% via format.share rather than 0%", () => {
    renderWithStrata(
      <ConfusionMatrix
        label="Rare error matrix"
        rowLabels={["OK", "Error"]}
        counts={[
          [999, 1],
          [0, 10],
        ]}
      />,
    );

    expect(screen.getByText("<1%")).toBeInTheDocument();
  });
});

describe("PipelineDiagram", () => {
  it("renders sequential and parallel stages with separate wall and summed times", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderWithStrata(
      <PipelineDiagram
        label="OCR correction pipeline"
        onSelect={onSelect}
        summary={[
          { label: "Wall time", value: "4.2 s" },
          { label: "Summed stage time", value: "4.9 s" },
        ]}
        steps={[
          {
            id: "ocr",
            label: "Tesseract",
            subtitle: "tesseract-eng (psm 3)",
            metrics: [{ label: "Time", value: "0.8 s" }],
            edgeLabel: "boxes + text",
          },
          {
            id: "lanes",
            groupLabel: "Parallel branches",
            parallel: [
              { id: "fix", label: "Qwen 3.5 VL", subtitle: "qwen3.5-9b-vl", status: { label: "OK", tone: "success" } },
            ],
          },
        ]}
      />,
    );

    expect(screen.getByText("Wall time:")).toBeInTheDocument();
    expect(screen.getByText("4.2 s")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Qwen 3\.5 VL/i }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "fix" }));
  });
});

describe("ScatterFrontier quadrants, SpecimenDeck, and BoxOverlay landmarks", () => {
  it("renders quadrant labels in ScatterFrontier", () => {
    renderWithStrata(
      <ScatterFrontier
        label="Evidence quadrant"
        showFrontier={false}
        xAxis={{ id: "x", label: "Efficiency", direction: "higher", format: (v) => `${v}` }}
        yAxis={{ id: "y", label: "Gain", direction: "higher", format: (v) => `${v}` }}
        quadrants={{
          xSplit: 50,
          ySplit: 50,
          highlight: "topRight",
          labels: { topRight: "LEADERS", topLeft: "CLOUD" },
        }}
        points={[{ id: "a", label: "Model A", values: { x: 80, y: 80 } }]}
      />,
    );
    expect(screen.getByText("LEADERS")).toBeInTheDocument();
    expect(screen.getByText("CLOUD")).toBeInTheDocument();
  });

  it("navigates SpecimenDeck via tabs and next/previous buttons and pauses auto-advance on focus", async () => {
    const user = userEvent.setup();
    renderWithStrata(
      <SpecimenDeck
        label="A/B specimens"
        autoAdvanceMs={5000}
        defaultPlaying
        slides={[
          { id: "s1", label: "Slide 1", content: <button type="button">Inner action</button> },
          { id: "s2", label: "Slide 2", content: <div>Content Two</div> },
        ]}
      />,
    );
    const pauseBtn = screen.getByRole("button", { name: "Pause slideshow" });
    expect(pauseBtn).toHaveAttribute("aria-pressed", "true");

    // Focusing an interactive element inside the slide pauses auto-advance.
    fireEvent.focus(screen.getByRole("button", { name: "Inner action" }));
    expect(screen.getByRole("button", { name: "Play slideshow" })).toHaveAttribute("aria-pressed", "false");

    await user.click(screen.getByRole("button", { name: "Next slide" }));
    expect(screen.getByText("Content Two")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Slide 1" }));
    expect(screen.getByRole("button", { name: "Inner action" })).toBeInTheDocument();
  });

  it("keys SpecimenDeck panels by slide id so uncontrolled state does not leak across slides", async () => {
    const user = userEvent.setup();
    renderWithStrata(
      <SpecimenDeck
        label="Stateful slides"
        slides={[
          { id: "a", label: "A", content: <input aria-label="note" defaultValue="alpha" /> },
          { id: "b", label: "B", content: <input aria-label="note" defaultValue="beta" /> },
        ]}
      />,
    );
    const inputA = screen.getByLabelText("note") as HTMLInputElement;
    await user.type(inputA, "-edited");
    expect(inputA.value).toBe("alpha-edited");

    await user.click(screen.getByRole("button", { name: "B" }));
    expect((screen.getByLabelText("note") as HTMLInputElement).value).toBe("beta");
  });

  it("renders optional landmark points inside BoxOverlay", () => {
    function Demo() {
      const state = useBoxes();
      return (
        <BoxOverlay
          label="Detected faces"
          of={{ w: 100, h: 100 }}
          state={state}
          boxes={[
            {
              id: "f1",
              label: "Face 1",
              x: 20,
              y: 20,
              w: 40,
              h: 50,
              tone: "info",
              points: [
                { x: 32, y: 36 },
                { x: 48, y: 36 },
              ],
            },
          ]}
        />
      );
    }
    const { container } = renderWithStrata(<Demo />);
    expect(container.querySelectorAll("circle").length).toBe(2);
  });
});
