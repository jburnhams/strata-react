import * as React from "react";
import { cn } from "../lib/utils";

// A sequence diagram: lanes across the top, messages down the page in order (issue #468, from agent-design's
// Sequence.tsx: a browser, a gateway and a model passing requests and replies). Shaped that way because:
// - Time runs down and only down. Messages are drawn in the order given, one row each, so reading top to bottom is
//   reading the sequence; there is no layout to get wrong.
// - A request is a solid arrow and a reply a dashed one (a second channel beside direction, so the two read apart
//   in greyscale and for colour-blind readers); one message can be `emphasis`, drawn heavier in the primary, for
//   the step the sentence around the diagram is about.
// - The diagram is also words: an ordered list a screen reader gets in place of the drawing ("1. Browser sends GET
//   /report to Gateway."), generated from the messages, so the description cannot drift from the picture. `describe`
//   shows it as the visible alternative too (`"visible"`), for the reader who wants the steps as text.
// - Lanes are spaced to fit the widest label between neighbours (a heuristic of 7px a character; the SVG has no
//   text measurement) and the drawing scales down to its container, never up, with theme roles for every colour.
// - A message to the same lane is a short loop on that lane (a service calling itself).
// Not a React Aria part: nothing there draws a diagram; the text description is the accessible form.

/** A lane: one participant, drawn as a column. */
export type SequenceLane = {
  id: string;
  label: string;
};

/** One message between lanes. */
export type SequenceMessage = {
  /** The lane it leaves. */
  from: string;
  /** The lane it arrives at; the same lane draws a loop. */
  to: string;
  /** What is said ("GET /report", "200 OK"). */
  label: string;
  /** A request is solid and a reply dashed; request by default. */
  kind?: "request" | "reply";
  /** Draw this one heavier and in the primary colour. */
  emphasis?: boolean;
};

/** Props of `SequenceDiagram`. */
export type SequenceDiagramProps = {
  /** Names the diagram. */
  label: string;
  /** Two or more lanes, left to right. */
  lanes: readonly SequenceLane[];
  /** The messages in order, top to bottom. */
  messages: readonly SequenceMessage[];
  /** Show the generated steps as a visible numbered list under the drawing, or for screen readers only (default). */
  describe?: "visible" | "hidden";
  className?: string;
};

const ROW = 46;
const HEAD = 44;
const MIN_GAP = 150;

/** The sentence for one message: "Browser sends GET /report to Gateway." */
export function describeMessage(m: SequenceMessage, lanes: readonly SequenceLane[]): string {
  const name = (id: string) => lanes.find((l) => l.id === id)?.label ?? id;
  const verb = m.kind === "reply" ? "replies" : "sends";
  return m.from === m.to
    ? `${name(m.from)} ${m.kind === "reply" ? "notes" : "does"} ${m.label} itself.`
    : `${name(m.from)} ${verb} ${m.label} to ${name(m.to)}.`;
}

/** Lanes and messages top to bottom: solid requests, dashed replies, one emphasised, with the steps generated as an ordered list. */
export function SequenceDiagram({ label, lanes, messages, describe = "hidden", className }: SequenceDiagramProps) {
  if (lanes.length < 2) throw new RangeError("SequenceDiagram needs at least two lanes");
  const index = new Map(lanes.map((l, i) => [l.id, i]));
  for (const m of messages)
    if (!index.has(m.from) || !index.has(m.to))
      throw new RangeError(`"${m.label}" goes between lanes that are not named (${m.from} → ${m.to})`);

  // Space each pair of neighbours for the widest label that crosses the gap between them.
  const gaps = lanes.slice(1).map((_, g) => {
    const widest = Math.max(
      0,
      ...messages
        .filter((m) => {
          const [a, b] = [index.get(m.from)!, index.get(m.to)!].sort((x, y) => x - y) as [number, number];
          return a <= g && b >= g + 1;
        })
        .map((m) => {
          const span = Math.abs(index.get(m.to)! - index.get(m.from)!);
          return (m.label.length * 7 + 28) / span;
        }),
    );
    return Math.max(MIN_GAP, widest);
  });
  const xs = lanes.map((_, i) => 80 + gaps.slice(0, i).reduce((a, b) => a + b, 0));
  // A self-message's label sits to the right of its lane, so the drawing reaches as far as the longest one.
  const loopEnd = Math.max(
    0,
    ...messages.filter((m) => m.from === m.to).map((m) => xs[index.get(m.from)!]! + 56 + m.label.length * 7 + 12),
  );
  const width = Math.max(xs[xs.length - 1]! + 80, loopEnd);
  const height = HEAD + messages.length * ROW + 24;
  const steps = messages.map((m) => describeMessage(m, lanes));
  const stepsId = React.useId();

  return (
    <figure className={cn("min-w-0", className)}>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          role="img"
          aria-label={label}
          aria-describedby={stepsId}
          className="block h-auto max-w-full"
        >
          {lanes.map((l, i) => (
            <g key={l.id} data-lane={l.id}>
              <line
                x1={xs[i]}
                x2={xs[i]}
                y1={HEAD - 6}
                y2={height - 8}
                className="stroke-border"
                strokeWidth={1}
                strokeDasharray="2 4"
              />
              <rect
                x={xs[i]! - 62}
                y={4}
                width={124}
                height={32}
                rx={6}
                className="fill-card stroke-input"
                strokeWidth={1}
              />
              <text
                x={xs[i]}
                y={21}
                textAnchor="middle"
                dominantBaseline="middle"
                className="type-label fill-foreground"
              >
                {l.label}
              </text>
            </g>
          ))}
          {messages.map((m, i) => {
            const y = HEAD + 22 + i * ROW;
            const from = xs[index.get(m.from)!]!;
            const to = xs[index.get(m.to)!]!;
            const reply = m.kind === "reply";
            const stroke = m.emphasis ? "stroke-primary" : "stroke-foreground";
            const fill = m.emphasis ? "fill-primary" : "fill-foreground";
            const common = {
              className: cn("fill-none", stroke),
              strokeWidth: m.emphasis ? 2.5 : 1.5,
              strokeDasharray: reply ? "6 4" : undefined,
            };
            if (m.from === m.to) {
              const d = `M${from} ${y - 8} h46 v18 h-46`;
              return (
                <g key={i} data-message={i + 1}>
                  <path d={d} {...common} />
                  <path d={`M${from + 8} ${y + 10} l8 -4 v8 z`} className={fill} />
                  <text
                    x={from + 56}
                    y={y + 1}
                    dominantBaseline="middle"
                    className={cn("type-body-sm", m.emphasis ? "fill-primary font-semibold" : "fill-foreground")}
                  >
                    {m.label}
                  </text>
                </g>
              );
            }
            const dir = Math.sign(to - from);
            const tip = to - dir * 2;
            return (
              <g key={i} data-message={i + 1}>
                <line x1={from} x2={tip - dir * 8} y1={y} y2={y} {...common} />
                <path d={`M${tip} ${y} l${-dir * 10} -5 v10 z`} className={fill} />
                <text
                  x={(from + to) / 2}
                  y={y - 8}
                  textAnchor="middle"
                  className={cn("type-body-sm", m.emphasis ? "fill-primary font-semibold" : "fill-foreground")}
                >
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption>
        <ol
          id={stepsId}
          className={cn(
            describe === "visible"
              ? "type-body-sm mt-3 list-decimal space-y-1 pl-6 text-muted-foreground marker:text-muted-foreground"
              : "sr-only",
          )}
        >
          {steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </figcaption>
    </figure>
  );
}
