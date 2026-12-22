import { polygonPoints, SCENE_VIEW, type SceneData, type ScenePoint } from "../lib/scene";

// The demonstrations shown after a shape answer is marked (family-shape-attributes "Feedback"): each side traced in
// turn and numbered from a marked corner, and a picture folded along a line to show the overlap. CSS only, so they
// end drawn (and stand still under reduced motion).

/** The corners of each drawn thing of a shape scene, in its own units, or each stick's two ends. */
export function sideLines(scene: SceneData): [ScenePoint, ScenePoint][] {
  return scene.nodes.flatMap((node): [ScenePoint, ScenePoint][] => {
    if (node.type === "line") return [[node.props?.from as ScenePoint, node.props?.to as ScenePoint]];
    if (node.type !== "shape" || node.props?.form !== "polygon") return [];
    const a = ((node.rotate ?? 0) * Math.PI) / 180;
    const points = polygonPoints(node).map(([x, y]): ScenePoint => {
      const fx = node.flip ? -x : x;
      return [node.at[0] + fx * Math.cos(a) - y * Math.sin(a), node.at[1] + fx * Math.sin(a) + y * Math.cos(a)];
    });
    return points.map((p, i) => [p, points[(i + 1) % points.length]!]);
  });
}

/** Every side drawn over in turn with its number; a dot marks the corner the count started on. */
export function TraceSides({ scene }: { scene: SceneData }) {
  const sides = sideLines(scene);
  if (!sides.length) return null;
  const [w, h] = scene.viewBox ?? SCENE_VIEW;
  return (
    <svg aria-hidden viewBox={`0 0 ${w} ${h}`} data-trace className="pointer-events-none absolute inset-0 size-full">
      {sides.map(([a, b], i) => (
        <g key={i}>
          <line
            x1={a[0]}
            y1={a[1]}
            x2={b[0]}
            y2={b[1]}
            pathLength={1}
            strokeWidth={7}
            strokeLinecap="round"
            style={{ animationDelay: `${i * 0.6}s` }}
            className="draw-on stroke-primary"
          />
          <text
            x={(a[0] + b[0]) / 2}
            y={(a[1] + b[1]) / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={20}
            strokeWidth={5}
            paintOrder="stroke"
            style={{ animationDelay: `${i * 0.6 + 0.3}s` }}
            className="appear fill-foreground stroke-card font-semibold [transform-box:fill-box] [transform-origin:center]"
          >
            {i + 1}
          </text>
        </g>
      ))}
      <circle cx={sides[0]![0][0]} cy={sides[0]![0][1]} r={8} data-start className="fill-ring" />
    </svg>
  );
}

/** The matrix that reflects across the line through `a` and `b`, as CSS writes it. */
export function reflectionMatrix([ax, ay]: ScenePoint, [bx, by]: ScenePoint): string {
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
  const [m11, m12, m22] = [2 * ux * ux - 1, 2 * ux * uy, 2 * uy * uy - 1];
  return `matrix(${m11}, ${m12}, ${m12}, ${m22}, ${ax - m11 * ax - m12 * ay}, ${ay - m12 * ax - m22 * ay})`;
}

/** A shape with a copy that folds over the line, to show whether the two halves cover each other. */
export function FoldOver({
  points,
  line,
}: {
  points: readonly (readonly [number, number])[];
  line: readonly [ScenePoint, ScenePoint];
}) {
  const path = points.map((p) => p.join(",")).join(" ");
  return (
    <polygon
      data-fold-over
      points={path}
      style={{ "--fold": reflectionMatrix(line[0], line[1]) } as React.CSSProperties}
      className="fold-over fill-primary/30 stroke-primary"
      strokeWidth={1.5}
      vectorEffect="non-scaling-stroke"
    />
  );
}

/** The picture folded across and laid over the chosen one: where they differ, it was not its mirror. */
export function MirrorOverlay({ source, choice }: { source: SceneData; choice: SceneData }) {
  const outline = (scene: SceneData) => sideLines(scene).map(([a]) => a);
  const chosen = outline(choice);
  // The mirror picture of the source: flipped left to right about its own middle, at the chosen one's size.
  const unit = (points: ScenePoint[]) => {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const k = 1 / (Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1);
    return { points: points.map(([x, y]) => [(x - cx) * k, (y - cy) * k] as const), k, centre: [cx, cy] as const };
  };
  const from = unit(outline(source));
  const to = unit(chosen);
  if (!from.points.length || !to.points.length) return null;
  const copy = from.points.map(([x, y]) => [to.centre[0] + x / to.k, to.centre[1] + y / to.k] as const);
  const [w, h] = choice.viewBox ?? SCENE_VIEW;
  return (
    <svg
      role="img"
      aria-label="The picture folded over onto your choice"
      viewBox={`0 0 ${w} ${h}`}
      className="w-40 rounded-surface border border-border"
    >
      <polygon points={chosen.map((p) => p.join(",")).join(" ")} className="fill-muted stroke-foreground" />
      <FoldOver
        points={copy}
        line={[
          [to.centre[0], 0],
          [to.centre[0], 1],
        ]}
      />
    </svg>
  );
}
