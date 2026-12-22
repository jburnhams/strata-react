// The geometry of a picture scene, the twin of `strata_python.scene` (change both together): the node model the server
// sends, boxes, hit-testing, drop and replay. Kept apart from `PictureScene` so pen-canvas and other layers can ask
// "what is here" (`sceneHit`) and "where is it" (`sceneBBox`) without drawing anything.

/** What a scene node is drawn as. */
export type SceneNodeType =
  | "object"
  | "shape"
  | "coin"
  | "die"
  | "domino"
  | "container"
  | "label"
  | "line"
  | "point"
  | "grid"
  | "strip"
  | "ruler"
  | "bottle"
  | "balance"
  | "clock"
  | "numberline"
  | "calendar"
  | "cubes";

/** A colour a scene may name; each is drawn with its own pattern too, so it never rests on colour alone. */
export type SceneColour =
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "blue"
  | "purple"
  | "pink"
  | "brown"
  | "grey"
  | "black"
  | "white";

/** A point in viewBox units. */
export type ScenePoint = readonly [number, number];

/** A box (x0, y0, x1, y1) in viewBox units. */
export type SceneBox = readonly [number, number, number, number];

/** One drawn thing: `at` is its centre, `size` its longer side, `in` the node that holds it. */
export type SceneNode = {
  id: string;
  type: SceneNodeType;
  at: ScenePoint;
  size?: number;
  rotate?: number;
  flip?: boolean;
  /** Per type, as `strata_python.scene` validates them. */
  props?: Readonly<Record<string, unknown>>;
  in?: string | null;
  interactive?: "none" | "tap" | "drag" | "drop";
};

/** A laid-out scene. */
export type SceneData = {
  viewBox?: readonly [number, number];
  unit_cm?: number;
  nodes: readonly SceneNode[];
};

/** A `scene-count` group: a kind and how many of it. */
export type SceneGroup = { kind: string; items: number };

/** Which kind of pointer made an event. */
export type ScenePointerType = "touch" | "pen" | "mouse";

/** Something the learner did to a scene; `t` is milliseconds since it was shown. */
export type SceneEvent =
  | { t: number; type: "tap"; node: string; pointer: ScenePointerType }
  | {
      t: number;
      type: "drag";
      node: string;
      from: ScenePoint;
      to: ScenePoint;
      drop: string | null;
      pointer: ScenePointerType;
      rotate?: number;
    }
  | { t: number; type: "rotate"; node: string; rotate: number; pointer: ScenePointerType };

/** Where each moved node now is. */
export type SceneState = Record<string, { at: ScenePoint; in: string | null; rotate?: number }>;

/** The view a scene has when it names none. */
export const SCENE_VIEW: readonly [number, number] = [1000, 700];

const CONTAINERS: Record<string, readonly [number, number]> = {
  oval: [1, 0.6],
  box: [1, 0.7],
  plate: [1, 0.6],
  pot: [0.8, 1],
  purse: [1, 0.8],
  tray: [1, 0.5],
  shelf: [1, 0.15],
  jar: [0.7, 1],
};

const num = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** A polygon's points normalised to a box centred on the origin with the given longer side. */
export function polygonPoints(node: SceneNode): [number, number][] {
  const raw = (node.props?.points ?? []) as readonly (readonly [number, number])[];
  const x0 = Math.min(...raw.map((q) => q[0]));
  const y0 = Math.min(...raw.map((q) => q[1]));
  const w = Math.max(...raw.map((q) => q[0])) - x0;
  const h = Math.max(...raw.map((q) => q[1])) - y0;
  const k = (node.size ?? 80) / Math.max(w, h);
  return raw.map((q) => [(q[0] - x0) * k - (w * k) / 2, (q[1] - y0) * k - (h * k) / 2]);
}

/** The isometric bounds of cube stacks in cube-edge units. */
export function cubeExtent(heights: readonly (readonly number[])[]): SceneBox {
  const c = Math.sqrt(3) / 2;
  const xs: number[] = [];
  const ys: number[] = [];
  heights.forEach((line, row) =>
    line.forEach((h, col) => {
      if (!h) return;
      const x = (col - row) * c;
      const base = (col + row) * 0.5;
      xs.push(x - c, x + c);
      ys.push(base - h, base + 1);
    }),
  );
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Width and height before rotation. */
export function sceneDims(node: SceneNode, unitCm = 1): [number, number] {
  const s = node.size ?? 80;
  const p = node.props ?? {};
  switch (node.type) {
    case "shape": {
      if (p.form === "ellipse") return [s, s * 0.6];
      if (p.form === "semicircle") return [s, s * 0.5];
      if (p.form === "polygon") {
        const pts = polygonPoints(node);
        return [Math.max(...pts.map((q) => q[0])) * 2, Math.max(...pts.map((q) => q[1])) * 2];
      }
      return [s, s];
    }
    case "domino":
      return [s, s * 0.5];
    case "container": {
      const [fx, fy] = CONTAINERS[String(p.shape)] ?? [1, 0.7];
      return [s * fx, s * fy];
    }
    case "label":
      return [s, s * 0.3];
    case "grid": {
      const k = s / Math.max(num(p.cols, 1), num(p.rows, 1));
      return [num(p.cols, 1) * k, num(p.rows, 1) * k];
    }
    case "strip":
      return [s, s / num(p.cells, 1)];
    case "ruler":
      return [num(p.length_cm, 1) * unitCm, Math.min(90, Math.max(44, unitCm * 1.2))];
    case "bottle":
      return [s * 0.45, s];
    case "balance":
      return [s, s * 0.7];
    case "numberline":
      return [s, s * 0.15];
    case "calendar":
      return [s, s * 0.8];
    case "cubes": {
      const [x0, y0, x1, y1] = cubeExtent((p.heights ?? [[1]]) as number[][]);
      const k = s / Math.max(x1 - x0, y1 - y0);
      return [(x1 - x0) * k, (y1 - y0) * k];
    }
    default:
      return [s, s];
  }
}

/** A line node's two ends; a node id means that node's centre. */
export function lineEnds(scene: SceneData, node: SceneNode): [ScenePoint, ScenePoint] {
  const end = (v: unknown): ScenePoint =>
    typeof v === "string" ? (scene.nodes.find((n) => n.id === v)?.at ?? [0, 0]) : (v as ScenePoint);
  return [end(node.props?.from), end(node.props?.to)];
}

function boxOf(scene: SceneData, node: SceneNode): SceneBox {
  if (node.type === "line") {
    const [[x0, y0], [x1, y1]] = lineEnds(scene, node);
    return [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
  }
  const [w, h] = sceneDims(node, scene.unit_cm);
  const a = ((node.rotate ?? 0) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(a));
  const sin = Math.abs(Math.sin(a));
  const hw = (w * cos + h * sin) / 2;
  const hh = (w * sin + h * cos) / 2;
  return [node.at[0] - hw, node.at[1] - hh, node.at[0] + hw, node.at[1] + hh];
}

/** The node's axis-aligned box, rotation included, or `null` if there is no such node. */
export function sceneBBox(scene: SceneData, id: string): SceneBox | null {
  const node = scene.nodes.find((n) => n.id === id);
  return node ? boxOf(scene, node) : null;
}

function inPolygon(x: number, y: number, pts: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  pts.forEach(([x0, y0], i) => {
    const [x1, y1] = pts[(i + pts.length - 1) % pts.length]!;
    if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) inside = !inside;
  });
  return inside;
}

function segmentDistance(p: ScenePoint, a: ScenePoint, b: ScenePoint): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function artContains(scene: SceneData, node: SceneNode, p: ScenePoint): boolean {
  if (node.type === "line") return segmentDistance(p, ...lineEnds(scene, node)) <= 4;
  const a = (-(node.rotate ?? 0) * Math.PI) / 180;
  const dx = p[0] - node.at[0];
  const dy = p[1] - node.at[1];
  let x = dx * Math.cos(a) - dy * Math.sin(a);
  const y = dx * Math.sin(a) + dy * Math.cos(a);
  if (node.flip) x = -x;
  const [w, h] = sceneDims(node, scene.unit_cm);
  const hw = w / 2;
  const hh = h / 2;
  if (Math.abs(x) > hw + 1e-9 || Math.abs(y) > hh + 1e-9) return false;
  const form = node.type === "shape" ? node.props?.form : undefined;
  if (["coin", "point", "clock"].includes(node.type) || form === "circle" || form === "ellipse")
    return (x / hw) ** 2 + (y / hh) ** 2 <= 1 + 1e-9;
  if (form === "semicircle") return (x / hw) ** 2 + ((y - hh) / h) ** 2 <= 1 + 1e-9;
  if (form === "polygon") return inPolygon(x, y, polygonPoints(node));
  return true;
}

/** How many containers or pans a node is inside. */
export function sceneDepth(scene: SceneData, node: SceneNode): number {
  let depth = 0;
  let parent = node.in;
  const seen = new Set<string>();
  while (parent && !seen.has(parent)) {
    seen.add(parent);
    depth++;
    parent = scene.nodes.find((n) => n.id === parent)?.in;
  }
  return depth;
}

/** The smallest hit area, in viewBox units, that is `px` CSS pixels when the view is `cssWidth` wide. */
export function sceneHitSize(viewWidth: number, cssWidth = 768, px = 44): number {
  return (px * viewWidth) / cssWidth;
}

/**
 * The id of the node at `point`, or `null`. Each node's hit area is at least `minSize` square; the deepest node wins (a
 * thing in a box over the box), then one whose art holds the point (the one drawn last), then the nearest centre.
 */
export function sceneHit(
  scene: SceneData,
  point: ScenePoint,
  minSize?: number,
  only?: (node: SceneNode) => boolean,
): string | null {
  if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) return null;
  const least = minSize ?? sceneHitSize((scene.viewBox ?? SCENE_VIEW)[0]);
  let best: { key: number[]; id: string } | null = null;
  for (const [order, node] of scene.nodes.entries()) {
    if (only && !only(node)) continue;
    const [x0, y0, x1, y1] = boxOf(scene, node);
    const art = artContains(scene, node, point);
    if (!art) {
      const gx = Math.max(0, (least - (x1 - x0)) / 2);
      const gy = Math.max(0, (least - (y1 - y0)) / 2);
      if (node.type === "line") {
        if (segmentDistance(point, ...lineEnds(scene, node)) > least / 2) continue;
      } else if (point[0] < x0 - gx || point[0] > x1 + gx || point[1] < y0 - gy || point[1] > y1 + gy) continue;
    }
    const distance = Math.hypot(point[0] - (x0 + x1) / 2, point[1] - (y0 + y1) / 2);
    const key = [sceneDepth(scene, node), art ? 1 : 0, art ? order : 0, -distance, order];
    const i = best ? key.findIndex((v, k) => v !== best!.key[k]) : 0;
    if (!best || (i >= 0 && key[i]! > best.key[i]!)) best = { key, id: node.id };
  }
  return best?.id ?? null;
}

/** A centre clamped so the node's box stays inside the view. */
export function clampAt(scene: SceneData, node: SceneNode, at: ScenePoint): [number, number] {
  const [x0, y0, x1, y1] = boxOf(scene, { ...node, at });
  const [w, h] = scene.viewBox ?? SCENE_VIEW;
  const clamp = (v: number, half: number, size: number) =>
    half > size - half ? size / 2 : Math.max(half, Math.min(size - half, v));
  return [clamp(at[0], (x1 - x0) / 2, w), clamp(at[1], (y1 - y0) / 2, h)];
}

/** The top-most `drop` node, other than `id`, whose box holds `point`. */
export function sceneDropAt(scene: SceneData, id: string, point: ScenePoint): string | null {
  return sceneHit(scene, point, 0, (n) => n.interactive === "drop" && n.id !== id);
}

/** The scene with moved nodes where `state` puts them. */
export function applySceneState(scene: SceneData, state: SceneState): SceneData {
  return {
    ...scene,
    nodes: scene.nodes.map((n) => {
      const s = state[n.id];
      return s ? { ...n, at: s.at, in: s.in, rotate: s.rotate ?? n.rotate } : n;
    }),
  };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Where a list of events leaves each moved node: what the server's `replay` says for the same list. */
export function replaySceneEvents(scene: SceneData, events: readonly SceneEvent[]): SceneState {
  const state: SceneState = {};
  let now = scene;
  for (const event of events) {
    if (event.type === "tap") continue;
    const node = now.nodes.find((n) => n.id === event.node);
    if (!node || node.interactive !== "drag") continue;
    const rotate =
      node.type === "ruler" && Number.isInteger(event.rotate) ? ((event.rotate! % 360) + 360) % 360 : node.rotate;
    let at = node.at;
    let parent = node.in ?? null;
    if (event.type === "drag") {
      if (!Number.isFinite(event.to[0]) || !Number.isFinite(event.to[1])) continue;
      at = clampAt(now, { ...node, rotate }, event.to);
      parent = sceneDropAt(now, node.id, at);
    } else if (rotate === node.rotate) continue;
    const moved = { ...node, at, rotate, in: parent };
    now = { ...now, nodes: now.nodes.map((n) => (n.id === node.id ? moved : n)) };
    const original = scene.nodes.find((n) => n.id === node.id)!;
    state[node.id] = {
      at: [round3(at[0]), round3(at[1])],
      in: parent,
      ...((rotate ?? 0) !== (original.rotate ?? 0) ? { rotate } : {}),
    };
  }
  return state;
}

/**
 * Where a ruler snaps: its zero end onto a `line` segment's start, turned along it, when the released ruler is within
 * 15 degrees and 20 units of that; otherwise `null`.
 */
export function snapRuler(
  scene: SceneData,
  ruler: SceneNode,
  at: ScenePoint,
  rotate: number,
): { at: [number, number]; rotate: number } | null {
  const [length] = sceneDims(ruler, scene.unit_cm);
  const turn = (a: number) => ((a % 360) + 360) % 360;
  const gap = (a: number, b: number) => Math.min(turn(a - b), turn(b - a));
  const zero = (c: ScenePoint, deg: number): [number, number] => [
    c[0] - (length / 2) * Math.cos((deg * Math.PI) / 180),
    c[1] - (length / 2) * Math.sin((deg * Math.PI) / 180),
  ];
  for (const line of scene.nodes) {
    if (line.type !== "line") continue;
    const [a, b] = lineEnds(scene, line);
    for (const [from, to] of [
      [a, b],
      [b, a],
    ] as const) {
      const angle = turn(Math.round((Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI));
      const z = zero(at, rotate);
      if (gap(angle, rotate) <= 15 && Math.hypot(z[0] - from[0], z[1] - from[1]) <= 20) {
        const rad = (angle * Math.PI) / 180;
        return {
          at: [round3(from[0] + (length / 2) * Math.cos(rad)), round3(from[1] + (length / 2) * Math.sin(rad))],
          rotate: angle,
        };
      }
    }
  }
  return null;
}

/** A `scene-count` stimulus's groups as a scene with exactly those counts, as `from_groups` lays them out. */
export function sceneFromGroups(groups: readonly SceneGroup[]): SceneData {
  const nodes: SceneNode[] = [];
  let line = 0;
  groups.forEach((group, g) => {
    const slug =
      group.kind
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "item";
    for (let i = 0; i < group.items; i++) {
      nodes.push({
        id: `g${g + 1}-${slug.slice(0, 24)}-${i + 1}`,
        type: "object",
        at: [68 + 96 * (i % 10), 68 + 96 * (line + Math.floor(i / 10)) + 24 * g],
        size: 80,
        props: { kind: group.kind },
      });
    }
    line += Math.ceil(group.items / 10);
  });
  return { viewBox: [1000, Math.max(700, 40 + 96 * line + 24 * groups.length)], nodes };
}
