import * as React from "react";
import { ToggleButton } from "react-aria-components";
import { placeLabel, routeEdge, type Box, type LabelBox, type Pt, type Seg } from "../lib/flow-layout";
import { cn } from "../lib/utils";
import { Status, type Tone } from "./status";

// A flow of steps with decisions, loops and failure paths, in which a person can pick a step and read about it
// (issue #467, from agent-design's AgentLoop.tsx, an agent's loop drawn from a data file). `PipelineDiagram` is the
// left-to-right pipeline of stages with metrics; this is the general graph, for when the shape is the point.
// Shaped that way because a flow chart drawn by hand is mostly collision repair:
// - Nodes sit on a grid (`col`, `row`) and edges are routed for you (`lib/flow-layout`): straight, one bend, two
//   bends, a loop out of the side for an edge that goes back, or a detour over the top, whichever is first to cross
//   no other node. `via` (grid waypoints) overrides the route for the edge that needs it.
// - An edge label is placed on the route where it covers no node and no other label, so a label never hides a step.
// - Three node shapes: a `process` box, a `decision` diamond and a `terminal` pill; a failure path is an `exception`
//   edge, dashed (a second channel besides colour, which is a theme role like everything else).
// - A node can carry a status as a word (`Status`), never a coloured dot.
// - Nodes are real buttons: the shapes are drawn in the SVG, and a React Aria `ToggleButton` sits over each one with
//   its text (so text wraps and focus, press and keyboard come from React Aria), `aria-pressed` for the selection. The
//   selected node's edges are drawn heavier in the primary so its neighbours stand out; `renderDetail` (or each node's
//   `detail`) fills the panel beside the diagram, and the selection can be controlled (to keep it in the URL).
// - The diagram is fixed in size (a grid cell of 190×110 px) and scrolls sideways in a narrow container rather than
//   shrinking its text. The edges are also words: a list of "Step to step" for screen readers.

/** A step in a `FlowDiagram`. */
export type FlowNode = {
  id: string;
  label: string;
  /** Grid column and row, from 0; a whole number places it on a cell. */
  col: number;
  row: number;
  /** A box (`process`, the default), a diamond for a question (`decision`), or a pill for where it starts and ends (`terminal`). */
  kind?: "process" | "decision" | "terminal";
  /** A short line under the label. */
  sub?: string;
  /** Where this step stands, as a word on a tone. */
  status?: { label: string; tone: Tone };
  /** What the detail panel shows when this step is selected (if `renderDetail` is not given). */
  detail?: React.ReactNode;
};

/** An edge between two steps. */
export type FlowEdge = {
  from: string;
  to: string;
  /** Printed on the route ("yes", "tool call"). */
  label?: string;
  /** `exception` is dashed: the path taken when something fails. */
  kind?: "normal" | "exception";
  /** Grid waypoints (fractions allowed) for a route you draw yourself, between the two steps' centres. */
  via?: readonly (readonly [number, number])[];
};

/** Props of `FlowDiagram`. */
export type FlowDiagramProps = {
  /** Names the diagram. */
  label: string;
  nodes: readonly FlowNode[];
  edges: readonly FlowEdge[];
  /** The selected step's id (controlled), or `null` for none. */
  selectedId?: string | null;
  /** Called with the picked id, or `null` when it is picked again. */
  onSelect?: (id: string | null) => void;
  /** The step selected at first when uncontrolled. */
  defaultSelectedId?: string | null;
  /** What the panel shows for the selected step; its `detail` by default. */
  renderDetail?: (node: FlowNode) => React.ReactNode;
  /** Where the panel goes: beside the diagram on a wide screen (default) or below it. */
  panel?: "beside" | "below";
  className?: string;
};

const CELL_W = 190;
const CELL_H = 110;
const MARGIN = 28;

const SIZE = {
  process: { w: 150, h: 60 },
  terminal: { w: 140, h: 48 },
  decision: { w: 164, h: 88 },
} as const;

/** The routed edges of a diagram as pixel paths, for tests and for apps that draw their own. */
export function layoutFlow(nodes: readonly FlowNode[], edges: readonly FlowEdge[]) {
  const boxes = new Map<string, Box>(
    nodes.map((n) => {
      const s = SIZE[n.kind ?? "process"];
      return [
        n.id,
        {
          id: n.id,
          cx: MARGIN + n.col * CELL_W + CELL_W / 2,
          cy: MARGIN + n.row * CELL_H + CELL_H / 2,
          hw: s.w / 2,
          hh: s.h / 2,
          diamond: n.kind === "decision",
        },
      ];
    }),
  );
  const all = [...boxes.values()];
  const placed: LabelBox[] = [];
  const taken: Seg[] = [];
  // Every edge is routed first, so a label can be kept off the runs of all the other edges, not only earlier ones.
  const paths = edges.map((e) => {
    const from = boxes.get(e.from);
    const to = boxes.get(e.to);
    if (!from || !to) throw new RangeError(`An edge goes ${e.from} → ${e.to}, and one of them is not a node`);
    const via = e.via?.map(([c, r]): Pt => [MARGIN + c * CELL_W + CELL_W / 2, MARGIN + r * CELL_H + CELL_H / 2]);
    const path = routeEdge(
      from,
      to,
      all.filter((b) => b.id !== from.id && b.id !== to.id),
      via,
      taken,
    );
    for (let i = 1; i < path.length; i++) taken.push([path[i - 1]!, path[i]!]);
    return path;
  });
  const runsOf = (path: readonly Pt[]): Seg[] => path.slice(1).map((p, i) => [path[i]!, p]);
  const routed = edges.map((edge, k) => {
    const path = paths[k]!;
    const others = paths.flatMap((p, n) => (n === k ? [] : runsOf(p)));
    const labelBox = edge.label ? placeLabel(path, edge.label, all, placed, others) : undefined;
    if (labelBox) placed.push(labelBox);
    return { edge, path, labelBox };
  });
  const width =
    Math.max(
      0,
      ...all.map((b) => b.cx + b.hw),
      ...routed.flatMap((r) => r.path.map((p) => p[0])),
      ...routed.map((r) => (r.labelBox ? r.labelBox.cx + r.labelBox.w / 2 : 0)),
    ) + MARGIN;
  const height =
    Math.max(
      0,
      ...all.map((b) => b.cy + b.hh),
      ...routed.flatMap((r) => r.path.map((p) => p[1])),
      ...routed.map((r) => (r.labelBox ? r.labelBox.cy + r.labelBox.h / 2 : 0)),
    ) + MARGIN;
  return { boxes, routed, width: Math.ceil(width), height: Math.ceil(height) };
}

function arrow(path: readonly Pt[]): string {
  const [tx, ty] = path[path.length - 1]!;
  const [px, py] = path[path.length - 2]!;
  const angle = Math.atan2(ty - py, tx - px);
  const wing = (d: number) => [
    tx - 10 * Math.cos(angle) + d * 5 * Math.sin(angle),
    ty - 10 * Math.sin(angle) - d * 5 * Math.cos(angle),
  ];
  const [l, r] = [wing(1), wing(-1)];
  return `M${tx} ${ty} L${l![0]} ${l![1]} L${r![0]} ${r![1]} Z`;
}

/** Steps and routed edges: boxes, decision diamonds, pills, dashed exception edges, status words, and keyboard-selectable steps with a detail panel. */
export function FlowDiagram({
  label,
  nodes,
  edges,
  selectedId,
  onSelect,
  defaultSelectedId = null,
  renderDetail,
  panel = "beside",
  className,
}: FlowDiagramProps) {
  const [own, setOwn] = React.useState<string | null>(defaultSelectedId);
  const selected = selectedId === undefined ? own : selectedId;
  const pick = (id: string | null) => {
    if (selectedId === undefined) setOwn(id);
    onSelect?.(id);
  };
  const { boxes, routed, width, height } = React.useMemo(() => layoutFlow(nodes, edges), [nodes, edges]);
  const current = nodes.find((n) => n.id === selected);
  const name = (id: string) => nodes.find((n) => n.id === id)?.label ?? id;
  const detail = current ? (renderDetail ? renderDetail(current) : current.detail) : null;

  return (
    <figure
      className={cn("flex gap-4", panel === "beside" ? "flex-col lg:flex-row lg:items-start" : "flex-col", className)}
    >
      <div className="min-w-0 overflow-x-auto" role="group" aria-label={label}>
        <div className="relative" style={{ width, height }}>
          <svg width={width} height={height} aria-hidden className="absolute inset-0">
            {routed.map(({ edge, path, labelBox }, i) => {
              const on = selected !== null && (edge.from === selected || edge.to === selected);
              const exception = edge.kind === "exception";
              const colour = on ? "stroke-primary" : exception ? "stroke-danger" : "stroke-muted-foreground";
              return (
                <g key={i} data-edge={`${edge.from}>${edge.to}`} data-active={on || undefined}>
                  <polyline
                    points={path.map((p) => p.join(",")).join(" ")}
                    className={cn("fill-none", colour)}
                    strokeWidth={on ? 2.5 : 1.5}
                    strokeDasharray={exception ? "6 4" : undefined}
                    strokeLinejoin="round"
                  />
                  <path
                    d={arrow(path)}
                    className={cn(on ? "fill-primary" : exception ? "fill-danger" : "fill-muted-foreground")}
                  />
                  {edge.label && labelBox && (
                    <g>
                      <rect
                        x={labelBox.cx - labelBox.w / 2}
                        y={labelBox.cy - labelBox.h / 2}
                        width={labelBox.w}
                        height={labelBox.h}
                        rx={4}
                        className="fill-background"
                      />
                      <text
                        x={labelBox.cx}
                        y={labelBox.cy}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className={cn(
                          "type-caption",
                          on ? "fill-primary" : exception ? "fill-danger" : "fill-muted-foreground",
                        )}
                      >
                        {edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
            {nodes.map((n) => {
              const b = boxes.get(n.id)!;
              const on = n.id === selected;
              const cls = cn(on ? "fill-muted stroke-primary" : "fill-card stroke-input");
              const x = b.cx - b.hw;
              const y = b.cy - b.hh;
              return n.kind === "decision" ? (
                <polygon
                  key={n.id}
                  points={`${b.cx},${y} ${b.cx + b.hw},${b.cy} ${b.cx},${b.cy + b.hh} ${x},${b.cy}`}
                  className={cls}
                  strokeWidth={on ? 2.5 : 1.5}
                  strokeLinejoin="round"
                />
              ) : (
                <rect
                  key={n.id}
                  x={x}
                  y={y}
                  width={b.hw * 2}
                  height={b.hh * 2}
                  rx={n.kind === "terminal" ? b.hh : 8}
                  className={cls}
                  strokeWidth={on ? 2.5 : 1.5}
                />
              );
            })}
          </svg>
          {nodes.map((n) => {
            const b = boxes.get(n.id)!;
            const decision = n.kind === "decision";
            return (
              <ToggleButton
                key={n.id}
                isSelected={n.id === selected}
                onChange={(on) => pick(on ? n.id : null)}
                aria-label={n.status ? `${n.label}, ${n.status.label}` : n.label}
                data-node={n.id}
                className={cn(
                  "absolute flex cursor-pointer flex-col items-center justify-center gap-0.5 overflow-hidden text-center",
                  decision ? "rounded-control px-10" : "rounded-control px-3",
                  "transition-state press",
                )}
                style={{ left: b.cx - b.hw, top: b.cy - b.hh, width: b.hw * 2, height: b.hh * 2 }}
              >
                <span className="type-label leading-tight text-foreground">{n.label}</span>
                {n.sub && <span className="type-caption leading-tight text-muted-foreground">{n.sub}</span>}
                {n.status && <Status tone={n.status.tone}>{n.status.label}</Status>}
              </ToggleButton>
            );
          })}
        </div>
      </div>
      <figcaption className="sr-only">
        <ul aria-label={`${label}: steps and routes`}>
          {routed.map(({ edge }, i) => (
            <li key={i}>
              {name(edge.from)} to {name(edge.to)}
              {edge.label ? ` (${edge.label})` : ""}
              {edge.kind === "exception" ? ", on failure" : ""}.
            </li>
          ))}
        </ul>
      </figcaption>
      <aside
        aria-label="Selected step"
        aria-live="polite"
        className={cn(
          "min-w-0 rounded-surface border border-border bg-card p-4 text-card-foreground",
          panel === "beside" && "lg:w-80 lg:shrink-0",
          !current && "text-muted-foreground",
        )}
      >
        {current ? (
          <>
            <h3 className="type-heading">{current.label}</h3>
            {current.status && (
              <Status tone={current.status.tone} className="mt-1">
                {current.status.label}
              </Status>
            )}
            <div className="type-body-sm mt-2">{detail}</div>
          </>
        ) : (
          <p className="type-body-sm">Select a step to read about it.</p>
        )}
      </aside>
    </figure>
  );
}
