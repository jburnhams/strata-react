import { isFinal } from "../lib/verdict";
import { BoardPrompt } from "./board-prompt";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { useCountAlong } from "../lib/count-along";
import { cn } from "../lib/utils";
import {
  applySceneState,
  clampAt,
  SCENE_VIEW,
  sceneBBox,
  sceneDepth,
  sceneDims,
  sceneDropAt,
  sceneFromGroups,
  sceneHit,
  sceneHitSize,
  snapRuler,
  type SceneData,
  type SceneEvent,
  type SceneGroup,
  type SceneNode,
  type ScenePoint,
  type ScenePointerType,
  type SceneState,
} from "../lib/scene";
import { useAdopt } from "./use-draft";
import { sceneNodeArt, scenePatterns } from "./picture-scene-art";

// The pictures a question relies on (the MEP picture-scene component): a typed list of objects, coins, clocks, rulers,
// shapes and diagrams with stable ids, drawn as vector art. `SceneBoard` and `SceneStage` were checked first: they place
// emoji-like pieces on fixed targets for a story, with no typed node model, rotation, hit-testing or event log, which
// is what questions, pen-canvas and manipulatives need here. `Money` and `ClockFace` draw the coins and clocks. Shaped:
// - It draws and reports, never judges or scores: taps and drags are events (`onEvent`, `onChange`), and where things
//   ended up is `state`, which the server recomputes from the same events (`strata_python.scene.replay`).
// - One pointer at a time; while a pen is down touches are ignored (a resting palm). A tap is down and up within 12px and
//   600ms; more movement on a `drag` node lifts it, and it drops on the `drop` node under it.
// - Hit areas are geometry, not DOM: the deepest node, then the art, then the nearest centre, at least 48 CSS px square
//   at the width drawn. The keyboard has one button per interactive node laid over it (no pointer events), which picks a
//   thing up, moves it with the arrows or puts it in a drop node.
// - A draggable ruler turns about its 0 by the handle at its other end (`[` and `]` on the keyboard), and snaps to a
//   `line` segment it is nearly on.
// - A dragged thing lifts. Feedback is shown, not only stated: ringed nodes swell once, and `numbered` nodes get their
//   numbers one after another, as a person counts along (all at once under reduced motion).
// - `drawingMode` gives the input to a layer above (pen-canvas), which asks `sceneHit` and `sceneBBox` of its own.

const TAP_PX = 12;
const TAP_MS = 600;
const NUDGE = 20;

/** Props of `PictureScene`. */
export type PictureSceneProps = {
  /** A laid-out scene, or `scene-count` groups, which are laid out with exactly their counts. */
  scene: SceneData | readonly SceneGroup[];
  /** The words for the picture; never the answer. */
  alt: string;
  /** Where moved things are, to show a recorded answer (the scene then holds no state of its own). */
  state?: SceneState;
  /** A saved or app-held answer: shown, and carried on from. A change the scene did not report replaces it. */
  response?: { events: SceneEvent[]; state: SceneState };
  /** Each thing the learner did. */
  onEvent?: (event: SceneEvent) => void;
  /** All the events so far and where they leave things. */
  onChange?: (response: { events: SceneEvent[]; state: SceneState }) => void;
  /** An app's own picture for an object node; where it gives one, it is drawn instead of this library's. */
  art?: (node: SceneNode) => string | undefined;
  /** Nodes that toggle when tapped and are on, so a screen reader says so. */
  pressed?: readonly string[];
  /** Nodes ringed, for feedback. */
  highlight?: readonly string[];
  /** Nodes numbered in order, to count along. */
  numbered?: readonly string[];
  /** A mark per node from whoever judged it. */
  statuses?: Readonly<Record<string, "correct" | "wrong">>;
  /** Nothing can be tapped or moved. */
  disabled?: boolean;
  /** A layer above takes all input. */
  drawingMode?: boolean;
  /** A node's name for a screen reader and keyboard; by default its kind, never a value that may be asked. */
  nameOf?: (node: SceneNode) => string;
  /** The clock for event times, in ms; default `performance.now`. */
  now?: () => number;
  /** Layout at the call site. */
  className?: string;
};

/** What a node is called: its kind, colour and state, not its value (a coin's is printed on it). */
export function sceneNodeName(node: SceneNode): string {
  const p = node.props ?? {};
  const words = (...parts: unknown[]) => parts.filter((x) => typeof x === "string" && x).join(" ");
  if (node.type === "object") return words(p.state, p.colour, p.kind, p.doing);
  if (node.type === "shape") return words(p.colour, p.form);
  if (node.type === "coin") return `${Number(p.pence) < 100 ? `${p.pence}p` : `£${Number(p.pence) / 100}`} coin`;
  if (node.type === "container") return words(p.label ?? p.shape);
  if (node.type === "label") return String(p.text);
  if (node.type === "numberline") return "number line";
  return node.type;
}

function isGroups(scene: SceneData | readonly SceneGroup[]): scene is readonly SceneGroup[] {
  return Array.isArray(scene);
}

type Active = {
  pointerId: number;
  type: ScenePointerType;
  node: string | null;
  x: number;
  y: number;
  t: number;
  dragging: boolean;
  /** Turning a ruler by its end handle. */
  turning: boolean;
};

// The ruler's far end, where its turn handle is.
function rulerEnd(scene: SceneData, node: SceneNode): ScenePoint {
  const half = sceneDims(node, scene.unit_cm)[0] / 2;
  const a = ((node.rotate ?? 0) * Math.PI) / 180;
  return [node.at[0] + half * Math.cos(a), node.at[1] + half * Math.sin(a)];
}

// Turned about its zero end, so 0 stays where the learner put it.
function turnRuler(scene: SceneData, node: SceneNode, degrees: number): { at: ScenePoint; rotate: number } {
  const half = sceneDims(node, scene.unit_cm)[0] / 2;
  const rotate = ((Math.round(degrees) % 360) + 360) % 360;
  const a = ((node.rotate ?? 0) * Math.PI) / 180;
  const b = (rotate * Math.PI) / 180;
  const zero = [node.at[0] - half * Math.cos(a), node.at[1] - half * Math.sin(a)] as const;
  return { at: [zero[0] + half * Math.cos(b), zero[1] + half * Math.sin(b)], rotate };
}

/** Draws a scene and reports taps and drags on it. */
export function PictureScene({
  scene: input,
  alt,
  state: shown,
  response,
  onEvent,
  onChange,
  art,
  pressed,
  highlight,
  numbered,
  statuses,
  disabled = false,
  drawingMode = false,
  nameOf = sceneNodeName,
  now = () => performance.now(),
  className,
}: PictureSceneProps) {
  const scene = React.useMemo(() => (isGroups(input) ? sceneFromGroups(input) : input), [input]);
  const prefix = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [vw, vh] = scene.viewBox ?? SCENE_VIEW;
  const signature = React.useMemo(() => JSON.stringify(scene), [scene]);
  const [own, setOwn] = React.useState<SceneState>(() => response?.state ?? {});
  const [preview, setPreview] = React.useState<{ id: string; at: ScenePoint; rotate?: number } | null>(null);
  const [held, setHeld] = React.useState<string | null>(null);
  const root = React.useRef<HTMLDivElement>(null);
  const events = React.useRef<SceneEvent[]>([...(response?.events ?? [])]);
  const active = React.useRef<Active | null>(null);
  const penDown = React.useRef(false);
  // Times go on from the restored log's last.
  const start = React.useRef(now() - (response?.events.at(-1)?.t ?? 0));
  const adopted = useAdopt(response, (next) => {
    events.current = [...next.events];
    start.current = now() - (next.events.at(-1)?.t ?? 0);
    setOwn(next.state);
    setPreview(null);
    setHeld(null);
  });

  // A new scene is a new question.
  const shownFor = React.useRef(signature);
  React.useEffect(() => {
    if (shownFor.current === signature) return;
    shownFor.current = signature;
    events.current = [];
    active.current = null;
    start.current = now();
    setOwn({});
    setPreview(null);
    setHeld(null);
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps

  const state = shown ?? own;
  const current = React.useMemo(() => applySceneState(scene, state), [scene, state]);
  const drawn = preview
    ? {
        ...current,
        nodes: current.nodes.map((n) =>
          n.id === preview.id ? { ...n, at: preview.at, rotate: preview.rotate ?? n.rotate } : n,
        ),
      }
    : current;
  const interactive = current.nodes.filter((n) => n.interactive && n.interactive !== "none");
  const live = !disabled && !drawingMode && interactive.length > 0;

  // Scales about the node's own middle.
  const centred = { transformBox: "fill-box", transformOrigin: "center" } as const;

  const report = (event: SceneEvent) => {
    events.current = [...events.current, event];
    let next = own;
    if (event.type === "drag")
      next = {
        ...own,
        [event.node]: {
          at: event.to,
          in: event.drop,
          ...(event.rotate !== undefined
            ? { rotate: event.rotate }
            : own[event.node]?.rotate !== undefined
              ? { rotate: own[event.node]!.rotate }
              : {}),
        },
      };
    setOwn(next);
    onEvent?.(event);
    adopted({ events: events.current, state: next });
    onChange?.({ events: events.current, state: next });
  };
  const time = () => Math.round(now() - start.current);

  const toScene = (e: { clientX: number; clientY: number }): { point: ScenePoint; least: number } => {
    const r = root.current!.getBoundingClientRect();
    const k = r.width > 0 ? vw / r.width : 1;
    return {
      point: [(e.clientX - r.left) * k, (e.clientY - r.top) * k],
      least: r.width > 0 ? sceneHitSize(vw, r.width, 48) : sceneHitSize(vw),
    };
  };

  const moveTo = (node: SceneNode, to: ScenePoint, pointer: ScenePointerType, turn?: number) => {
    let rotate = turn ?? node.rotate ?? 0;
    let at = clampAt(current, { ...node, rotate }, to);
    if (node.type === "ruler") {
      const snapped = snapRuler(current, node, at, rotate);
      if (snapped) ({ at, rotate } = snapped);
    }
    report({
      t: time(),
      type: "drag",
      node: node.id,
      from: node.at,
      to: [Math.round(at[0] * 1000) / 1000, Math.round(at[1] * 1000) / 1000],
      drop: sceneDropAt(current, node.id, at),
      pointer,
      ...(rotate !== (node.rotate ?? 0) ? { rotate } : {}),
    });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!live || e.button > 0) return;
    const type = (e.pointerType || "mouse") as ScenePointerType;
    if (type === "pen") penDown.current = true;
    else if (type === "touch" && penDown.current) return;
    // A pen landing takes over from a palm; anything else waits for the pointer already down.
    if (active.current && !(type === "pen" && active.current.type === "touch")) return;
    setPreview(null);
    const { point, least } = toScene(e);
    const handle = current.nodes.find((n) => {
      if (n.type !== "ruler" || n.interactive !== "drag") return false;
      const end = rulerEnd(current, n);
      return Math.hypot(point[0] - end[0], point[1] - end[1]) <= least / 2;
    });
    const node = handle?.id ?? sceneHit(current, point, least, (n) => !!n.interactive && n.interactive !== "none");
    const turning = !!handle;
    active.current = {
      pointerId: e.pointerId,
      type,
      node,
      x: e.clientX,
      y: e.clientY,
      t: now(),
      dragging: false,
      turning,
    };
    root.current?.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const a = active.current;
    if (!a || a.pointerId !== e.pointerId || !a.node) return;
    const node = current.nodes.find((n) => n.id === a.node);
    if (node?.interactive !== "drag") return;
    if (!a.dragging && Math.hypot(e.clientX - a.x, e.clientY - a.y) <= TAP_PX) return;
    a.dragging = true;
    const { point } = toScene(e);
    if (a.turning) setPreview({ id: node.id, ...turnTo(node, point) });
    else setPreview({ id: node.id, at: clampAt(current, node, point) });
  };

  const turnTo = (node: SceneNode, point: ScenePoint) => {
    const end = rulerEnd(current, node);
    const zero = [2 * node.at[0] - end[0], 2 * node.at[1] - end[1]] as const;
    return turnRuler(current, node, (Math.atan2(point[1] - zero[1], point[0] - zero[0]) * 180) / Math.PI);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if ((e.pointerType || "mouse") === "pen") penDown.current = false;
    const a = active.current;
    if (!a || a.pointerId !== e.pointerId) return;
    active.current = null;
    setPreview(null);
    const node = current.nodes.find((n) => n.id === a.node);
    if (!node) return;
    if (a.dragging && a.turning) {
      const turned = turnTo(node, toScene(e).point);
      moveTo(node, turned.at, a.type, turned.rotate);
    } else if (a.dragging) moveTo(node, toScene(e).point, a.type);
    else if (Math.hypot(e.clientX - a.x, e.clientY - a.y) <= TAP_PX && now() - a.t <= TAP_MS)
      report({ t: time(), type: "tap", node: node.id, pointer: a.type });
  };

  const onPointerCancel = (e: React.PointerEvent) => {
    if ((e.pointerType || "mouse") === "pen") penDown.current = false;
    if (active.current?.pointerId !== e.pointerId) return;
    active.current = null;
    setPreview(null);
  };

  // Keyboard: a free spot in a drop node, so several things put in one box do not pile up.
  const freeSpot = (drop: SceneNode, mover: SceneNode): ScenePoint => {
    const [x0, y0, x1, y1] = sceneBBox(current, drop.id)!;
    const [w, h] = sceneDims(mover, current.unit_cm);
    const others = current.nodes.filter((n) => n.in === drop.id && n.id !== mover.id);
    for (let y = y0 + h / 2; y <= y1 - h / 2; y += h * 1.05)
      for (let x = x0 + w / 2; x <= x1 - w / 2; x += w * 1.05)
        if (others.every((o) => Math.abs(o.at[0] - x) >= w * 0.9 || Math.abs(o.at[1] - y) >= h * 0.9)) return [x, y];
    return drop.at;
  };

  const press = (node: SceneNode) => {
    const moving = current.nodes.find((n) => n.id === held);
    if (moving && node.id !== moving.id && node.interactive === "drop") {
      moveTo(moving, freeSpot(node, moving), "mouse");
      setHeld(null);
    } else if (node.interactive === "drag") setHeld(held === node.id ? null : node.id);
    else if (node.interactive === "tap") report({ t: time(), type: "tap", node: node.id, pointer: "mouse" });
  };

  const onKeyDown = (node: SceneNode) => (e: React.KeyboardEvent) => {
    if (e.key === "Escape") setHeld(null);
    if (node.type === "ruler" && node.interactive === "drag" && (e.key === "[" || e.key === "]")) {
      const turned = turnRuler(current, node, (node.rotate ?? 0) + (e.key === "]" ? 5 : -5));
      moveTo(node, turned.at, "mouse", turned.rotate);
    }
    const step: Record<string, [number, number]> = {
      ArrowLeft: [-NUDGE, 0],
      ArrowRight: [NUDGE, 0],
      ArrowUp: [0, -NUDGE],
      ArrowDown: [0, NUDGE],
    };
    const by = step[e.key];
    if (!by || node.interactive !== "drag") return;
    e.preventDefault();
    moveTo(node, [node.at[0] + by[0], node.at[1] + by[1]], "mouse");
  };

  const ordered = drawn.nodes
    .map((node, i) => ({ node, i, depth: sceneDepth(drawn, node) }))
    .sort(
      (a, b) => Number(a.node.id === preview?.id) - Number(b.node.id === preview?.id) || a.depth - b.depth || a.i - b.i,
    )
    .map((x) => x.node);

  const ring = (node: SceneNode, tone: string, dash?: string) => {
    const [x0, y0, x1, y1] = sceneBBox(drawn, node.id)!;
    return (
      <rect
        x={x0 - 6}
        y={y0 - 6}
        width={x1 - x0 + 12}
        height={y1 - y0 + 12}
        rx={10}
        fill="none"
        strokeWidth={6}
        strokeDasharray={dash}
        className={tone}
      />
    );
  };

  return (
    <div
      ref={root}
      role={live ? "group" : "img"}
      aria-label={alt}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      className={cn(
        "relative w-full select-none",
        live && "touch-none",
        drawingMode && "pointer-events-none",
        className,
      )}
      style={{ aspectRatio: `${vw} / ${vh}` }}
    >
      <svg viewBox={`0 0 ${vw} ${vh}`} aria-hidden className="absolute inset-0 size-full">
        {scenePatterns(prefix)}
        {ordered.map((node) => (
          <g
            key={node.id}
            data-node={node.id}
            data-type={node.type}
            data-lifted={preview?.id === node.id || undefined}
            style={preview?.id === node.id ? { ...centred, scale: "1.08" } : undefined}
          >
            {node.type === "line" ? (
              sceneNodeArt(drawn, node, prefix)
            ) : (
              <g
                transform={`translate(${node.at[0]} ${node.at[1]}) rotate(${node.rotate ?? 0})${node.flip ? " scale(-1 1)" : ""}`}
              >
                {sceneNodeArt(drawn, node, prefix, art?.(node))}
              </g>
            )}
          </g>
        ))}
        {live &&
          drawn.nodes
            .filter((node) => node.type === "ruler" && node.interactive === "drag")
            .map((node) => {
              const [x, y] = rulerEnd(drawn, node);
              return (
                <circle
                  key={node.id}
                  cx={x}
                  cy={y}
                  r={18}
                  strokeWidth={4}
                  className="fill-card stroke-primary"
                  data-turn-handle={node.id}
                />
              );
            })}
        {drawn.nodes.map((node) => {
          const n = numbered?.indexOf(node.id) ?? -1;
          const status = statuses?.[node.id];
          const lit = highlight?.includes(node.id);
          if (n < 0 && !status && !lit && held !== node.id) return null;
          const [x0, y0, x1] = sceneBBox(drawn, node.id)!;
          return (
            <g key={node.id} data-mark={node.id}>
              {lit && (
                <g data-highlight className="beckon" style={centred}>
                  {ring(node, "stroke-warning", "16 8")}
                </g>
              )}
              {held === node.id && <g data-held>{ring(node, "stroke-info")}</g>}
              {status && (
                <g data-status={status}>
                  {ring(
                    node,
                    status === "correct" ? "stroke-success" : "stroke-danger",
                    status === "wrong" ? "4 8" : undefined,
                  )}
                  <path
                    d={status === "correct" ? "m-13 0 9 9 18-20" : "m-11-11 22 22m0-22-22 22"}
                    transform={`translate(${x1} ${y0 - 12})`}
                    fill="none"
                    strokeWidth={5}
                    className="stroke-foreground"
                  />
                </g>
              )}
              {n >= 0 && (
                <g data-number={n + 1} className="beckon" style={centred}>
                  <circle cx={x0} cy={y0} r={22} className="fill-primary" />
                  <text
                    x={x0}
                    y={y0}
                    fontSize={28}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="fill-primary-foreground font-sans tabular-nums"
                  >
                    {n + 1}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      {live &&
        interactive.map((node, i) => {
          const [x0, y0, x1, y1] = sceneBBox(drawn, node.id)!;
          const same = interactive.slice(0, i).filter((n) => nameOf(n) === nameOf(node)).length;
          const many = interactive.filter((n) => nameOf(n) === nameOf(node)).length > 1;
          const name = `${nameOf(node)}${many ? ` ${same + 1}` : ""}`;
          return (
            <AriaButton
              key={node.id}
              aria-label={held === node.id ? `${name}, picked up` : name}
              aria-pressed={
                node.interactive === "drag" ? held === node.id : pressed ? pressed.includes(node.id) : undefined
              }
              onPress={() => press(node)}
              onKeyDown={onKeyDown(node)}
              data-node-button={node.id}
              style={{
                left: `${((x0 + x1) / 2 / vw) * 100}%`,
                top: `${((y0 + y1) / 2 / vh) * 100}%`,
                width: `${((x1 - x0) / vw) * 100}%`,
                height: `${((y1 - y0) / vh) * 100}%`,
              }}
              className="pointer-events-none absolute min-h-(--control-h-touch) min-w-(--control-h-touch) -translate-x-1/2 -translate-y-1/2 rounded-control focus-visible:outline-2 focus-visible:outline-ring"
            />
          );
        })}
    </div>
  );
}

/** The `picture_scene` stimulus of `strata_python.scene` (or a `scene-count` one, whose `scene` is its groups). */
export type PictureSceneStimulus = {
  kind?: "picture_scene";
  instruction: string;
  scene: SceneData | readonly SceneGroup[];
  alt?: string;
};

/** Props of `PictureSceneBoard`. */
export type PictureSceneBoardProps = {
  stimulus: PictureSceneStimulus;
  /** A saved or app-held answer to show and carry on from. */
  value?: { events: SceneEvent[]; state: SceneState };
  /** All events so far and where they leave things; the scene scores nothing, so there is no submit. */
  onChange?: (response: { events: SceneEvent[]; state: SceneState }) => void;
  /** Accepted for the board dispatcher's shape; the consuming question has the Check button. */
  onSubmit?: (response: { events: SceneEvent[]; state: SceneState }) => void;
  /** Marks per node, from a verdict on the consuming question. */
  verdict?: {
    /** Wrong leaves the picture open for another try; left out, any verdict locks it. */
    correct?: boolean;
    reason?: string | null;
    statuses?: Readonly<Record<string, "correct" | "wrong">>;
    highlight?: readonly string[];
    numbered?: readonly string[];
  } | null;
  disabled?: boolean;
  className?: string;
};

function Question({ stimulus, value, onChange, verdict, disabled, className }: PictureSceneBoardProps) {
  // Counted along here, not in `PictureScene`, so an app that reveals the numbers itself is not counted twice.
  const counted = useCountAlong(verdict?.numbered?.length ?? 0, verdict?.numbered?.join(" ") || null);
  return (
    <div className={cn("flex w-full flex-col gap-3", className)}>
      <BoardPrompt text={stimulus.instruction} speaker="none" small />
      <PictureScene
        scene={stimulus.scene}
        alt={stimulus.alt ?? "Picture for the question"}
        response={value}
        onChange={onChange}
        statuses={verdict?.statuses}
        highlight={verdict?.highlight}
        numbered={verdict?.numbered?.slice(0, counted)}
        disabled={
          disabled || (verdict?.correct === undefined ? !!verdict : isFinal({ ...verdict, correct: verdict.correct }))
        }
      />
    </div>
  );
}

/** A scene with its instruction above it. */
export function PictureSceneBoard(props: PictureSceneBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
