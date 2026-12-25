import * as React from "react";
import { cn } from "../lib/utils";

// The lattice `strata.maths.grid_work@1` draws on, for reading (`LatticeFigure`, also a `value_entry` figure) and for
// working (`LatticeSheet`). Shaped that way because:
// - Points are `[column, row]` from the top left whatever the grid looks like; a triangle grid or a slanted `basis` only
//   moves where a point is drawn, so what is answered is always indices.
// - The sheet is one SVG of targets (dots or squares), each a button, with one tab stop and the arrows moving between
//   them: a 24 by 16 grid must not be 400 tab stops.
// - A tap and a drag both end at targets, so the parent decides what two of them mean.

/** A point of a lattice: column and row. */
export type LatticePoint = readonly [number, number];
/** A line between two points. */
export type LatticeSegment = readonly [LatticePoint, LatticePoint];
/** The grid drawn on. */
export type Lattice = {
  kind?: "squares" | "dots" | "triangles";
  cols: number;
  rows: number;
  half?: boolean;
  unit_label?: string;
  cm?: number;
};
/** A read-only drawing on a lattice (`value_entry` art). */
export type LatticeFigureData = {
  lattice: Lattice;
  polygons?: readonly { points: readonly LatticePoint[]; fill?: string | null }[];
  segments?: readonly LatticeSegment[];
  labels?: readonly { at: LatticePoint; text: string }[];
};
/** How a slanted or stretched grid is drawn: screen = column × first + row × second. */
export type Basis = readonly [LatticePoint, LatticePoint];

const ROOT3_2 = Math.sqrt(3) / 2;

/** Where lattice points are drawn, in units of one step, and back again. */
export function geometry(lattice: Lattice, basis?: Basis) {
  const [a, b]: Basis =
    basis ??
    (lattice.kind === "triangles"
      ? [
          [1, 0],
          [0.5, ROOT3_2],
        ]
      : [
          [1, 0],
          [0, 1],
        ]);
  const to = ([c, r]: LatticePoint): [number, number] => [c * a[0] + r * b[0], c * a[1] + r * b[1]];
  const det = a[0] * b[1] - a[1] * b[0] || 1;
  const from = ([x, y]: LatticePoint): [number, number] => [(x * b[1] - y * b[0]) / det, (y * a[0] - x * a[1]) / det];
  const corners = [to([0, 0]), to([lattice.cols, 0]), to([0, lattice.rows]), to([lattice.cols, lattice.rows])] as const;
  const xs = corners.map((p) => p[0]);
  const ys = corners.map((p) => p[1]);
  const view = {
    x: Math.min(...xs) - 0.5,
    y: Math.min(...ys) - 0.5,
    w: Math.max(...xs) - Math.min(...xs) + 1,
    h: Math.max(...ys) - Math.min(...ys) + 1,
  };
  return { to, from, view };
}

export type Geometry = ReturnType<typeof geometry>;

/** `x1 y1 …` for an SVG polygon or polyline of lattice points. */
export const pointsAttr = (g: Geometry, points: readonly LatticePoint[]) =>
  points.map((p) => g.to(p).join(",")).join(" ");

/** The corners of the square whose top left is `[c, r]`. */
export const cellCorners = ([c, r]: LatticePoint): LatticePoint[] => [
  [c, r],
  [c + 1, r],
  [c + 1, r + 1],
  [c, r + 1],
];

export const samePoint = (a: LatticePoint, b: LatticePoint) => a[0] === b[0] && a[1] === b[1];

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Every dot of a lattice, or every half step where `half`. */
export function latticeDots(lattice: Lattice, step = lattice.half ? 0.5 : 1): [number, number][] {
  return range(lattice.rows / step + 1).flatMap((r) =>
    range(lattice.cols / step + 1).map((c): [number, number] => [c * step, r * step]),
  );
}

/** Every square of a lattice. */
export const latticeCells = (lattice: Lattice): [number, number][] =>
  range(lattice.rows).flatMap((r) => range(lattice.cols).map((c): [number, number] => [c, r]));

/** The printed grid: squared paper, or dots. */
export function GridLines({ lattice, g }: { lattice: Lattice; g: Geometry }) {
  const { cols, rows, kind = "squares" } = lattice;
  if (kind !== "squares") {
    return (
      <g className="fill-muted-foreground">
        {latticeDots(lattice, 1).map((p) => {
          const [x, y] = g.to(p);
          return <circle key={p.join()} cx={x} cy={y} r={0.07} />;
        })}
      </g>
    );
  }
  const lines: LatticeSegment[] = [
    ...range(cols + 1).map((c): LatticeSegment => [
      [c, 0],
      [c, rows],
    ]),
    ...range(rows + 1).map((r): LatticeSegment => [
      [0, r],
      [cols, r],
    ]),
  ];
  return (
    <g className="stroke-border" strokeWidth={0.04}>
      {lines.map((s) => (
        <Line key={s.join()} g={g} segment={s} />
      ))}
    </g>
  );
}

export function Line({
  g,
  segment: [a, b],
  ...props
}: { g: Geometry; segment: LatticeSegment } & React.SVGProps<SVGLineElement>) {
  const [x1, y1] = g.to(a);
  const [x2, y2] = g.to(b);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} strokeLinecap="round" {...props} />;
}

export function Words({
  g,
  at,
  children,
  className,
  size = 0.45,
}: {
  g: Geometry;
  at: LatticePoint;
  children: string;
  className?: string;
  size?: number;
}) {
  const [x, y] = g.to(at);
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={size}
      paintOrder="stroke"
      strokeWidth={0.12}
      className={cn("pointer-events-none fill-foreground stroke-background", className)}
    >
      {children}
    </text>
  );
}

const FILL: Readonly<Record<string, string>> = {
  grey: "fill-muted",
  gray: "fill-muted",
  red: "fill-danger/30",
  blue: "fill-info/30",
  green: "fill-success/30",
  yellow: "fill-warning/30",
};

/** A drawing to read: the grid, filled shapes, lines and labels. */
export function LatticeFigure({
  figure,
  alt,
  basis,
  px = 36,
  className,
}: {
  figure: LatticeFigureData;
  alt: string;
  basis?: Basis;
  px?: number;
  className?: string;
}) {
  const g = geometry(figure.lattice, basis);
  return (
    <div className={cn("max-w-full overflow-auto", className)}>
      <svg
        role="img"
        aria-label={alt}
        viewBox={`${g.view.x} ${g.view.y} ${g.view.w} ${g.view.h}`}
        width={g.view.w * px}
        height={g.view.h * px}
        className="rounded-control border border-border bg-card"
      >
        <GridLines lattice={figure.lattice} g={g} />
        {figure.polygons?.map((p, i) => (
          <polygon
            key={i}
            points={pointsAttr(g, p.points)}
            className={cn("stroke-foreground", p.fill ? (FILL[p.fill] ?? "fill-primary/30") : "fill-none")}
            strokeWidth={0.07}
          />
        ))}
        {figure.segments?.map((s, i) => (
          <Line key={i} g={g} segment={s} className="stroke-foreground" strokeWidth={0.1} />
        ))}
        {figure.labels?.map((l, i) => (
          <Words key={i} g={g} at={l.at}>
            {l.text}
          </Words>
        ))}
      </svg>
    </div>
  );
}

/** Something on a sheet that can be chosen. */
export type SheetTarget = {
  key: string;
  at: LatticePoint;
  label: string;
  /** A square is chosen anywhere inside it, a dot near it. */
  cell?: boolean;
  pressed?: boolean;
};

const ARROW_KEYS: Readonly<Record<string, LatticePoint>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** A grid to work on. `children` are drawn above the grid and below the targets. */
export function LatticeSheet({
  lattice,
  basis,
  label,
  targets,
  disabled,
  px = 40,
  onTap,
  onDrag,
  onPath,
  plain,
  children,
  above,
}: {
  lattice: Lattice;
  basis?: Basis;
  label: string;
  targets: readonly SheetTarget[];
  disabled: boolean;
  px?: number;
  /** A target tapped or pressed; `at` is the exact point of a pointer's tap, else the target's middle. */
  onTap: (target: SheetTarget, at: LatticePoint) => void;
  /** Dragged from one target to another. */
  onDrag?: (from: SheetTarget, to: SheetTarget) => void;
  /** A freehand line, in lattice units, once the pointer lifts after moving. */
  onPath?: (path: LatticePoint[]) => void;
  /** No printed grid: the drawing is all there is. */
  plain?: boolean;
  children?: (g: Geometry) => React.ReactNode;
  /** Drawn over the targets, taking no pointer. */
  above?: (g: Geometry) => React.ReactNode;
}) {
  const g = geometry(lattice, basis);
  const [focus, setFocus] = React.useState(0);
  const [trail, setTrail] = React.useState<LatticePoint[]>([]);
  const svg = React.useRef<SVGSVGElement>(null);
  const held = React.useRef<{ id: number; from?: SheetTarget; path: LatticePoint[]; moved: boolean } | null>(null);
  /** Set by a drag, so the click that may follow it is not also a tap. */
  const dragged = React.useRef(false);
  const current = Math.min(focus, targets.length - 1);
  const middle = (t: SheetTarget): [number, number] => (t.cell ? [t.at[0] + 0.5, t.at[1] + 0.5] : [t.at[0], t.at[1]]);
  const locate = (e: { clientX: number; clientY: number }): LatticePoint | null => {
    const box = svg.current?.getBoundingClientRect();
    if (!box?.width || !box.height) return null;
    return g.from([
      g.view.x + ((e.clientX - box.left) / box.width) * g.view.w,
      g.view.y + ((e.clientY - box.top) / box.height) * g.view.h,
    ]);
  };
  const nearest = (p: LatticePoint) => {
    const [x, y] = g.to(p);
    let best: SheetTarget | undefined;
    let far = 0.6;
    for (const t of targets) {
      const [tx, ty] = g.to(middle(t));
      const d = Math.hypot(tx - x, ty - y);
      if (d < far) [best, far] = [t, d];
    }
    return best;
  };
  const step = (from: number, [dx, dy]: LatticePoint) => {
    const [x, y] = g.to(middle(targets[from]!));
    let best = from;
    let cost = Infinity;
    targets.forEach((t, i) => {
      const [tx, ty] = g.to(middle(t));
      const along = (tx - x) * dx + (ty - y) * dy;
      const across = Math.abs((tx - x) * dy - (ty - y) * dx);
      if (along > 0.05 && along + across * 3 < cost) [best, cost] = [i, along + across * 3];
    });
    return best;
  };
  const end = (e: React.PointerEvent) => {
    const h = held.current;
    if (!h || h.id !== e.pointerId) return;
    held.current = null;
    setTrail([]);
    // The question may have been locked since the pointer went down.
    if (!h.moved || disabled) return;
    if (onPath && h.path.length > 2) {
      dragged.current = true;
      onPath(h.path);
      return;
    }
    const at = locate(e);
    const to = at && nearest(at);
    if (onDrag && h.from && to && to.key !== h.from.key) {
      dragged.current = true;
      onDrag(h.from, to);
    }
  };
  return (
    <div className="max-w-full overflow-auto p-1">
      <svg
        ref={svg}
        role="group"
        aria-label={label}
        viewBox={`${g.view.x} ${g.view.y} ${g.view.w} ${g.view.h}`}
        width={g.view.w * px}
        height={g.view.h * px}
        className={cn("mx-auto rounded-control border border-border bg-card", onPath && "touch-none")}
        onPointerDown={(e) => {
          dragged.current = false;
          if (disabled || e.button > 0) return;
          const at = locate(e);
          if (!at || (!onDrag && !onPath)) return;
          held.current = { id: e.pointerId, from: nearest(at), path: [at], moved: false };
        }}
        onPointerMove={(e) => {
          const h = held.current;
          const at = locate(e);
          if (!h || h.id !== e.pointerId || !at) return;
          const [x0, y0] = g.to(h.path[0]!);
          const [x, y] = g.to(at);
          if (!h.moved && Math.hypot(x - x0, y - y0) < 0.3) return;
          h.moved = true;
          h.path.push(at);
          if (onPath) {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            setTrail([...h.path]);
          }
        }}
        onPointerUp={end}
        onPointerCancel={() => {
          held.current = null;
          setTrail([]);
        }}
      >
        {!plain && <GridLines lattice={lattice} g={g} />}
        {children?.(g)}
        {trail.length > 1 && (
          <polyline
            points={pointsAttr(g, trail)}
            className="pointer-events-none fill-none stroke-primary"
            strokeWidth={0.08}
          />
        )}
        {targets.map((t, i) => {
          const props = {
            role: "button",
            "aria-label": t.label,
            "aria-pressed": t.pressed,
            "aria-disabled": disabled || undefined,
            tabIndex: disabled ? -1 : i === current ? 0 : -1,
            "data-target": t.key,
            className: cn(
              "fill-transparent stroke-transparent outline-none focus-visible:stroke-ring",
              !disabled && "cursor-pointer hover:fill-primary/10",
              (onDrag || onPath) && "touch-none",
            ),
            strokeWidth: 0.1,
            onFocus: () => setFocus(i),
            onClick: (e: React.MouseEvent) => {
              if (disabled || dragged.current) return void (dragged.current = false);
              const at = e.detail > 0 ? locate(e) : null;
              // A point that is not on the target (a press made by a reader, not a pointer) is the target's middle.
              const [mx, my] = g.to(middle(t));
              const [px, py] = at ? g.to(at) : [NaN, NaN];
              onTap(t, at && Math.hypot(px - mx, py - my) < 0.75 ? at : middle(t));
            },
            onKeyDown: (e: React.KeyboardEvent<SVGElement>) => {
              const way = ARROW_KEYS[e.key];
              if (way) {
                e.preventDefault();
                const next = step(i, way);
                setFocus(next);
                e.currentTarget.parentElement
                  ?.querySelector<SVGElement>(`[data-target="${targets[next]!.key}"]`)
                  ?.focus();
              } else if ((e.key === "Enter" || e.key === " ") && !disabled) {
                e.preventDefault();
                onTap(t, middle(t));
              }
            },
          };
          if (t.cell) return <polygon key={t.key} points={pointsAttr(g, cellCorners(t.at))} {...props} />;
          const [x, y] = g.to(t.at);
          return <circle key={t.key} cx={x} cy={y} r={lattice.half ? 0.24 : 0.4} {...props} />;
        })}
        <g className="pointer-events-none">{above?.(g)}</g>
      </svg>
    </div>
  );
}
