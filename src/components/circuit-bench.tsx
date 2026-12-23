import { ToggleButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { LinkBoard, type Link, type LinkNode } from "./link-board";
import { Status } from "./status";

// A bench with a cell, lamps and switches that the learner wires up and switches on (learning-research
// `nature_museum_dispatch`, "Circuit bench" and "Close the gap"). Shaped that way because:
// - The bench draws what it is told: which lamps shine (`lit`) is the server's (strata-python `science.circuit_state`),
//   given only once the learner has predicted, so the picture never does the predicting. No `lit`, no light.
// - Each part has two ends, and wires are joins between ends (`LinkBoard`): two taps, keys, or a drag, and a remove
//   button on each wire. Leads already fixed (`fixed`) cannot come off, for a round that only asks to close a gap.
// - A switch is a toggle button with its state in words and in the drawing (the lever lifts or drops); a lamp says "lit"
//   as a word, so neither is told by colour alone.

/** A thing on the bench. Its ends are `<id>.a` and `<id>.b`; a cell's `a` is its plus end. */
export type CircuitPart = {
  id: string;
  kind: "cell" | "lamp" | "switch";
  /** Its name ("Lamp", "Red switch"). */
  label: string;
  /** Where its middle is, in fractions of the bench. */
  x: number;
  y: number;
};

/** A wire between two ends. */
export type CircuitWire = Link;

/** Props of `CircuitBench`. */
export type CircuitBenchProps = {
  /** Names the bench ("Make the lamp light"). */
  label: string;
  parts: readonly CircuitPart[];
  /** The learner's wires (the app's). */
  wires: readonly CircuitWire[];
  /** Absent: the wiring is only read. */
  onWiresChange?: (wires: CircuitWire[]) => void;
  /** Wires already there that cannot be removed. */
  fixed?: readonly CircuitWire[];
  /** The switches that are on. */
  closed: readonly string[];
  /** Absent: the switches cannot be worked (before the learner has predicted). */
  onToggle?: (id: string) => void;
  /** The lamps that shine; leave out until the app knows the learner has predicted. */
  lit?: readonly string[];
  /** The cell is shorted: nothing shines, and the bench says so. */
  short?: boolean;
  locked?: boolean;
  /** The bench's width over its height. */
  aspect?: number;
  className?: string;
};

const HALF = 0.09; // how far each end sits from the part's middle, in fractions of the bench

function PartArt({ kind, on }: { kind: CircuitPart["kind"]; on: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 80 40" className="block w-full">
      {kind === "cell" ? (
        <g className="stroke-foreground" strokeWidth={3}>
          <path d="M0 20H32M48 20H80" />
          <path d="M32 6V34" />
          <path d="M48 12V28" strokeWidth={8} />
          <path d="M20 8h8M24 4v8M54 8h8" strokeWidth={2} />
        </g>
      ) : kind === "switch" ? (
        <g className="stroke-foreground" strokeWidth={3} fill="none">
          <path d="M0 24H24M56 24H80" />
          <circle cx={24} cy={24} r={3} />
          <circle cx={56} cy={24} r={3} />
          <path data-lever={on ? "down" : "up"} d={on ? "M24 24H56" : "M24 24L52 6"} />
        </g>
      ) : (
        <g>
          <path d="M0 20H24M56 20H80" className="stroke-foreground" strokeWidth={3} />
          {on && (
            <path
              data-rays
              d="M40 0v4M22 4l3 3M58 4l-3 3M16 14h4M60 14h4"
              className="stroke-warning motion-safe:appear"
              strokeWidth={2.5}
            />
          )}
          <circle
            cx={40}
            cy={20}
            r={14}
            className={cn("stroke-foreground", on ? "fill-warning" : "fill-card")}
            strokeWidth={3}
          />
          <path d="M31 11L49 29M49 11L31 29" className="stroke-foreground" strokeWidth={2} />
        </g>
      )}
    </svg>
  );
}

/** A circuit to wire and switch: taps, keys or drags between the ends; the app says which lamps shine. */
export function CircuitBench({
  label,
  parts,
  wires,
  onWiresChange,
  fixed,
  closed,
  onToggle,
  lit,
  short = false,
  locked = false,
  aspect = 4 / 3,
  className,
}: CircuitBenchProps) {
  const words = (end: "a" | "b", p: CircuitPart) =>
    p.kind === "cell"
      ? `${p.label}, ${end === "a" ? "plus" : "minus"} end`
      : `${p.label}, ${end === "a" ? "left" : "right"} end`;
  const ends: LinkNode[] = parts.flatMap((p) =>
    (["a", "b"] as const).map((end) => ({
      id: `${p.id}.${end}`,
      name: words(end, p),
      x: p.x + (end === "a" ? -HALF : HALF),
      y: p.y,
      children: <span aria-hidden className="size-3 rounded-pill bg-foreground" />,
    })),
  );
  const shines = (p: CircuitPart) => !short && (lit?.includes(p.id) ?? false);
  return (
    <section aria-label={label} className={cn("grid min-w-0 gap-3", className)}>
      <LinkBoard
        label="Wires"
        nodes={ends}
        links={wires}
        onChange={onWiresChange}
        fixed={fixed}
        locked={locked}
        aspect={aspect}
        // The ends are only dots, so the part's drawing shows between them; the button keeps its full size for a finger.
        nodeClass="border-transparent bg-transparent"
        linkWords={(a, b) => `wire from ${a} to ${b}`}
        under={parts.map((p) => (
          <div
            key={p.id}
            data-part={p.id}
            data-lit={p.kind === "lamp" && lit !== undefined ? shines(p) : undefined}
            className="absolute w-[18%] -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
          >
            <PartArt kind={p.kind} on={p.kind === "switch" ? closed.includes(p.id) : shines(p)} />
            {/* Outside the centred box, so the drawing's leads stay level with the ends however long the caption is. */}
            <span aria-hidden className="type-caption absolute inset-x-0 top-full mt-4 text-center">
              {p.label}
              {p.kind === "lamp" && lit !== undefined && (shines(p) ? ": lit" : ": not lit")}
            </span>
          </div>
        ))}
      />
      <div className="flex flex-wrap items-center justify-center gap-2">
        {parts
          .filter((p) => p.kind === "switch")
          .map((p) => (
            <ToggleButton
              key={p.id}
              isSelected={closed.includes(p.id)}
              isDisabled={locked || onToggle === undefined}
              onChange={() => onToggle?.(p.id)}
              className="min-h-11 cursor-pointer rounded-control border-2 border-border px-4 outline-offset-2 transition-state press selected:border-info selected:bg-info-subtle disabled:cursor-default disabled:opacity-60"
            >
              {p.label}: {closed.includes(p.id) ? "on" : "off"}
            </ToggleButton>
          ))}
        {short && <Status tone="danger">Short circuit</Status>}
      </div>
      {lit !== undefined && (
        <p role="status" className="sr-only">
          {short
            ? "Short circuit: no lamp is lit"
            : parts
                .filter((p) => p.kind === "lamp")
                .map((p) => `${p.label} ${shines(p) ? "lit" : "not lit"}`)
                .join(", ")}
        </p>
      )}
    </section>
  );
}
