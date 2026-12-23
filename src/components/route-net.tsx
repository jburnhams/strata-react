import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";

// A small graph to draw a way along, shared by the round-walk and product-route boards. (`PathMap` is not reused: it
// numbers nodes with values, has no edge text and no shape in a node.) Places are React Aria buttons laid over the
// drawn lines; a finger drawn across them steps to each joined place it enters.

/** A place, at 0 to 1000 across and down. */
export type NetNode = { id: string; x: number; y: number; label?: string };

/** A line between two places, with words half way along it. */
export type NetEdge = { a: string; b: string; text?: string };

export function RouteNet({
  label,
  nodes,
  edges,
  path,
  disabled,
  onStep,
  onRefuse,
  face,
  nodeLabel,
}: {
  label: string;
  nodes: readonly NetNode[];
  edges: readonly NetEdge[];
  path: readonly string[];
  disabled: boolean;
  /** A joined place (or the first) was added to the way. */
  onStep: (id: string) => void;
  onRefuse?: (id: string) => void;
  /** What a place shows; its label by default. */
  face?: (node: NetNode) => React.ReactNode;
  nodeLabel?: (node: NetNode) => string;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  const drawing = React.useRef<number | null>(null);
  // The click that ends a drawing stroke must not add its last place twice.
  const drew = React.useRef(false);
  // Where the finger went down, the first place of a way drawn from it.
  const from = React.useRef<string | undefined>(undefined);
  const latest = React.useRef(path);
  latest.current = path;
  const by = new Map(nodes.map((n) => [n.id, n]));
  const joined = (a: string, b: string) => edges.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
  const step = (id: string, say: boolean) => {
    const last = latest.current.at(-1);
    if (last === id) return;
    if (last !== undefined && !joined(last, id)) {
      if (say) onRefuse?.(id);
      return;
    }
    latest.current = [...latest.current, id];
    onStep(id);
  };
  const under = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) * 1000) / (r.width || 1000);
    const y = ((e.clientY - r.top) * 1000) / (r.height || 1000);
    return nodes.find((n) => Math.hypot(n.x - x, n.y - y) < 60);
  };
  const way = path.map((id) => by.get(id)).filter((n): n is NetNode => !!n);
  return (
    <div
      ref={box}
      role="group"
      aria-label={`${label}: map`}
      className="relative m-6 aspect-square w-full max-w-md touch-none select-none"
      onPointerDownCapture={(e) => {
        if (!disabled && e.button === 0) {
          drawing.current = e.pointerId;
          drew.current = false;
          from.current = under(e)?.id;
        }
      }}
      onPointerMove={(e) => {
        if (drawing.current !== e.pointerId) return;
        if (disabled) {
          drawing.current = null;
          return;
        }
        const n = under(e);
        if (!n) return;
        // Only a finger that moves on to a second place is drawing.
        if (!drew.current) {
          if (n.id === from.current) return;
          drew.current = true;
          if (from.current !== undefined) step(from.current, false);
        }
        step(n.id, false);
      }}
      onPointerUp={() => (drawing.current = null)}
      onPointerCancel={() => (drawing.current = null)}
    >
      <svg viewBox="0 0 1000 1000" className="absolute inset-0 size-full overflow-visible" aria-hidden>
        {edges.map((e, i) => {
          const a = by.get(e.a)!;
          const b = by.get(e.b)!;
          return (
            <g key={i}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="stroke-border" strokeWidth={8} />
              {e.text && (
                <text
                  x={(a.x + b.x) / 2}
                  y={(a.y + b.y) / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={34}
                  className="fill-foreground stroke-background"
                  strokeWidth={10}
                  paintOrder="stroke"
                >
                  {e.text}
                </text>
              )}
            </g>
          );
        })}
        {way.length > 1 && (
          <polyline
            data-way
            points={way.map((n) => `${n.x},${n.y}`).join(" ")}
            fill="none"
            className="stroke-primary"
            strokeWidth={12}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
      {nodes.map((n) => (
        <AriaButton
          key={n.id}
          aria-label={nodeLabel?.(n) ?? n.label ?? n.id}
          isDisabled={disabled}
          onPress={(e) => {
            if (drew.current && e.pointerType !== "keyboard") return;
            step(n.id, true);
          }}
          className={cn(
            "press absolute flex min-h-12 min-w-12 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-pill border-2 border-border bg-card px-2 type-label",
            path.includes(n.id) && "border-primary bg-info-subtle",
          )}
          style={{ left: `${n.x / 10}%`, top: `${n.y / 10}%` }}
        >
          {face?.(n) ?? n.label}
        </AriaButton>
      ))}
    </div>
  );
}
