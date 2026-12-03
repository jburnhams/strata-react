import { describe, expect, it } from "vite-plus/test";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  FlowDiagram,
  Landscape,
  SequenceDiagram,
  describeMessage,
  layoutFlow,
  parseCell,
  placeLabel,
  routeEdge,
} from "../../src";
import type { Box } from "../../src";
import { renderWithStrata } from "../../src/testing";

// SequenceDiagram (#468), FlowDiagram (#467) and Landscape (#466).

describe("SequenceDiagram", () => {
  const lanes = [
    { id: "b", label: "Browser" },
    { id: "g", label: "Gateway" },
    { id: "m", label: "Model" },
  ];
  const messages = [
    { from: "b", to: "g", label: "GET /report" },
    { from: "g", to: "m", label: "prompt", emphasis: true },
    { from: "m", to: "g", label: "tokens", kind: "reply" as const },
    { from: "g", to: "g", label: "cache the answer" },
    { from: "g", to: "b", label: "200 OK", kind: "reply" as const },
  ];

  it("generates the steps as an ordered list the drawing is described by", () => {
    renderWithStrata(<SequenceDiagram label="Report request" lanes={lanes} messages={messages} />);
    const diagram = screen.getByRole("img", { name: "Report request" });
    const steps = within(document.getElementById(diagram.getAttribute("aria-describedby")!)!).getAllByRole("listitem");
    expect(steps.map((s) => s.textContent)).toEqual([
      "Browser sends GET /report to Gateway.",
      "Gateway sends prompt to Model.",
      "Model replies tokens to Gateway.",
      "Gateway does cache the answer itself.",
      "Gateway replies 200 OK to Browser.",
    ]);
  });

  it("draws requests solid, replies dashed and the emphasised one heavy", () => {
    const { container } = renderWithStrata(<SequenceDiagram label="x" lanes={lanes} messages={messages} />);
    const line = (n: number) => container.querySelector(`[data-message="${n}"] line`)!;
    expect(line(1).getAttribute("stroke-dasharray")).toBeNull();
    expect(line(2).getAttribute("stroke-width")).toBe("2.5");
    expect(line(3).getAttribute("stroke-dasharray")).toBe("6 4");
  });

  it("makes room for a self-message label on the last lane", () => {
    const { container } = renderWithStrata(
      <SequenceDiagram
        label="x"
        lanes={lanes.slice(0, 2)}
        messages={[{ from: "g", to: "g", label: "check the cache twice" }]}
      />,
    );
    const svg = container.querySelector("svg")!;
    const text = container.querySelector("[data-message] text")!;
    expect(Number(svg.getAttribute("width"))).toBeGreaterThan(
      Number(text.getAttribute("x")) + "check the cache twice".length * 7,
    );
  });

  it("shows the steps when asked, and refuses an unknown lane or a single lane", () => {
    renderWithStrata(<SequenceDiagram label="x" lanes={lanes} messages={messages.slice(0, 1)} describe="visible" />);
    expect(screen.getByText("Browser sends GET /report to Gateway.")).toBeVisible();
    expect(describeMessage({ from: "g", to: "b", label: "ok", kind: "reply" }, lanes)).toBe(
      "Gateway replies ok to Browser.",
    );
    expect(() =>
      renderWithStrata(<SequenceDiagram label="x" lanes={lanes} messages={[{ from: "b", to: "nope", label: "?" }]} />),
    ).toThrow(/not named/);
    expect(() => renderWithStrata(<SequenceDiagram label="x" lanes={lanes.slice(0, 1)} messages={[]} />)).toThrow(
      /two lanes/,
    );
  });
});

describe("flow layout", () => {
  const box = (id: string, cx: number, cy: number): Box => ({ id, cx, cy, hw: 60, hh: 30 });

  it("goes straight when aligned and clear, and trims to the outlines", () => {
    const path = routeEdge(box("a", 100, 100), box("b", 400, 100), []);
    expect(path).toEqual([
      [160, 100],
      [340, 100],
    ]);
  });

  it("goes round a node that is in the way", () => {
    const blocker = box("x", 250, 100);
    const path = routeEdge(box("a", 100, 100), box("b", 400, 100), [blocker]);
    expect(path.length).toBeGreaterThan(2);
    for (let i = 1; i < path.length; i++) {
      const [p, q] = [path[i - 1]!, path[i]!];
      const crosses =
        Math.max(p[0], q[0]) >= 190 &&
        Math.min(p[0], q[0]) <= 310 &&
        Math.max(p[1], q[1]) >= 70 &&
        Math.min(p[1], q[1]) <= 130;
      expect(crosses).toBe(false);
    }
  });

  it("keeps a new edge off a run an earlier edge already lies along", () => {
    const [a, b] = [box("a", 100, 100), box("b", 400, 100)];
    const taken = [
      [
        [160, 100],
        [340, 100],
      ],
    ] as const;
    const path = routeEdge(a, b, [], undefined, taken);
    expect(path.length).toBeGreaterThan(2); // not the same straight line again
  });

  it("places a label off the nodes and off labels already placed", () => {
    const nodes = [box("a", 100, 100), box("b", 400, 100)];
    const path = routeEdge(nodes[0]!, nodes[1]!, []);
    const first = placeLabel(path, "yes", nodes, []);
    const second = placeLabel(path, "yes", nodes, [first]);
    expect(Math.abs(first.cx - second.cx) + Math.abs(first.cy - second.cy)).toBeGreaterThan(10);
  });

  it("keeps a label off the runs of other edges", () => {
    const nodes = [box("a", 100, 40), box("b", 100, 300)];
    const path = routeEdge(nodes[0]!, nodes[1]!, []); // a vertical run from y 70 to 270 at x 100
    const crossing = [
      [
        [0, 170],
        [300, 170],
      ],
    ] as const; // another edge crossing the middle
    const label = placeLabel(path, "error", nodes, [], crossing);
    expect(Math.abs(label.cy - 170)).toBeGreaterThan(label.h / 2);
  });

  it("loops an edge from a step back to itself", () => {
    const n = box("a", 100, 100);
    const path = routeEdge(n, n, []);
    expect(path.length).toBe(4);
    const { routed } = layoutFlow([{ id: "a", label: "A", col: 0, row: 0 }], [{ from: "a", to: "a", label: "retry" }]);
    expect(routed[0]!.path.length).toBe(4);
  });

  it("keeps a long label inside the drawing", () => {
    const { routed, width } = layoutFlow(
      [
        { id: "a", label: "A", col: 0, row: 0 },
        { id: "b", label: "B", col: 0, row: 2 },
      ],
      [{ from: "a", to: "b", label: "Continue after checking permissions" }],
    );
    const l = routed[0]!.labelBox!;
    expect(l.cx - l.w / 2).toBeGreaterThanOrEqual(0);
    expect(l.cx + l.w / 2).toBeLessThanOrEqual(width);
  });

  it("lays a diagram out with every edge routed", () => {
    const { routed } = layoutFlow(
      [
        { id: "a", label: "A", col: 0, row: 0 },
        { id: "b", label: "B", col: 1, row: 0, kind: "decision" },
        { id: "c", label: "C", col: 2, row: 0 },
      ],
      [
        { from: "a", to: "b" },
        { from: "b", to: "c", label: "yes" },
        { from: "c", to: "a", label: "retry", kind: "exception" },
      ],
    );
    expect(routed).toHaveLength(3);
    expect(routed[2]!.path.length).toBeGreaterThan(2); // the back edge loops round
    expect(() => layoutFlow([], [{ from: "x", to: "y" }])).toThrow(/not a node/);
  });
});

describe("FlowDiagram", () => {
  const nodes = [
    { id: "start", label: "Receive task", col: 0, row: 0, kind: "terminal" as const },
    { id: "plan", label: "Plan", col: 1, row: 0, detail: <p>Plans the next step.</p> },
    {
      id: "ok",
      label: "Done?",
      col: 2,
      row: 0,
      kind: "decision" as const,
      status: { label: "Passing", tone: "success" as const },
    },
  ];
  const edges = [
    { from: "start", to: "plan" },
    { from: "plan", to: "ok", label: "result" },
    { from: "ok", to: "plan", label: "no", kind: "exception" as const },
  ];

  it("selects a step by click or keyboard, shows its detail and highlights its edges", async () => {
    const { container } = renderWithStrata(<FlowDiagram label="Agent loop" nodes={nodes} edges={edges} />);
    expect(screen.getByText("Select a step to read about it.")).toBeInTheDocument();
    const plan = screen.getByRole("button", { name: "Plan" });
    expect(plan).toHaveAttribute("aria-pressed", "false");
    plan.focus();
    await userEvent.keyboard("{Enter}");
    expect(plan).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Plans the next step.")).toBeInTheDocument();
    const active = [...container.querySelectorAll("[data-active]")].map((e) => e.getAttribute("data-edge"));
    expect(active.sort()).toEqual(["ok>plan", "plan>ok", "start>plan"]);
    await userEvent.click(plan);
    expect(plan).toHaveAttribute("aria-pressed", "false");
  });

  it("names a status as a word, draws the exception edge dashed, and can be controlled", () => {
    const picks: (string | null)[] = [];
    const { container } = renderWithStrata(
      <FlowDiagram
        label="x"
        nodes={nodes}
        edges={edges}
        selectedId="ok"
        onSelect={(id) => picks.push(id)}
        renderDetail={(n) => <p>About {n.label}</p>}
      />,
    );
    expect(screen.getByRole("button", { name: "Done?, Passing" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("About Done?")).toBeInTheDocument();
    expect(container.querySelector('[data-edge="ok>plan"] polyline')!.getAttribute("stroke-dasharray")).toBe("6 4");
    fireEvent.click(screen.getByRole("button", { name: "Plan" }));
    expect(picks).toEqual(["plan"]);
    // The routes are also words, for a screen reader.
    expect(screen.getByRole("list", { name: "x: steps and routes" })).toHaveTextContent(
      "Done? to Plan (no), on failure.",
    );
  });
});

describe("Landscape", () => {
  const levels = (names: string[]) => names.map((n) => ({ id: n.toLowerCase(), label: n }));
  const props = {
    label: "Market",
    xAxis: { label: "Vision", levels: levels(["Low", "Mid", "High"]) },
    yAxis: { label: "Execution", levels: levels(["Low", "Mid", "High"]) },
    items: [
      { id: "1", label: "Acme", x: "high", y: "high" },
      { id: "2", label: "Bolt", x: "high", y: "high" },
      { id: "3", label: "Cog", x: "high", y: "high" },
      { id: "4", label: "Dyno", x: "high", y: "high" },
      { id: "5", label: "Edge", x: "low", y: "mid" },
    ],
    target: { x: "high", y: "high" },
  };

  it("counts per cell, marks the target in words and caps the names with + n more", () => {
    renderWithStrata(<Landscape {...props} />);
    const target = screen.getByRole("button", { name: /Vision High, Execution High: 4\sitems, target/ });
    expect(within(target).getByText("Target")).toBeInTheDocument();
    expect(within(target).getByText("+ 1 more")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Vision Low, Execution Mid: 1\sitem/ })).toBeInTheDocument();
  });

  it("selects a cell by click and lists everything in it", async () => {
    renderWithStrata(<Landscape {...props} />);
    await userEvent.click(screen.getByRole("button", { name: /Vision High, Execution High/ }));
    const list = within(screen.getByText("High · High").parentElement!).getAllByRole("listitem");
    expect(list.map((l) => l.textContent)).toEqual(["Acme", "Bolt", "Cog", "Dyno"]);
  });

  it("moves between cells with the arrow keys", async () => {
    renderWithStrata(<Landscape {...props} />);
    const start = screen.getByRole("button", { name: /Vision High, Execution High/ });
    start.focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("button", { name: /Vision Mid, Execution High/ })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("button", { name: /Vision Mid, Execution Mid/ })).toHaveFocus();
  });

  it("keeps the selection in the URL with param, and reads it back", async () => {
    renderWithStrata(<Landscape {...props} param="cell" />, { route: "/?cell=low:mid" });
    expect(screen.getByRole("button", { name: /Vision Low, Execution Mid/ })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: /Vision High, Execution High/ }));
    expect(screen.getByRole("button", { name: /Vision High, Execution High/ })).toHaveAttribute("aria-pressed", "true");
    expect(parseCell("a:b")).toEqual({ x: "a", y: "b" });
    expect(parseCell("nonsense")).toBeUndefined();
  });

  it("is also a count table, and refuses an item off the axes", async () => {
    renderWithStrata(<Landscape {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "Show the placement as a table" }));
    const table = screen.getByRole("table", { name: "Market: items per cell" });
    expect(
      within(within(table).getByRole("row", { name: /^High/ }))
        .getAllByRole("cell")
        .map((c) => c.textContent),
    ).toEqual(["0", "0", "4 (target)"]);
    expect(() =>
      renderWithStrata(<Landscape {...props} items={[{ id: "z", label: "Z", x: "nope", y: "low" }]} />),
    ).toThrow(/not on the axes/);
  });
});
