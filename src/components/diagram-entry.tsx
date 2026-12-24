import * as React from "react";
import { flushSync } from "react-dom";
import { ArrowRight, Delete, Split, X } from "lucide-react";
import {
  Button as AriaButton,
  Slider as AriaSlider,
  SliderOutput,
  SliderThumb,
  SliderTrack,
} from "react-aria-components";
import { cn } from "../lib/utils";
import { isUnjudged } from "../lib/verdict";
import { Chip } from "./answer-chips";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { Input } from "./field";
import { MARKED, type ListBoardProps } from "./list-parts";
import { PictureScene, type PictureSceneStimulus } from "./picture-scene";
import { statusClass, useBoardValue, type ItemStatus } from "./rule-parts";
import { SayAgain } from "./say-again";
import { WriteNumber } from "./write-number";

// Typed answers placed where the gaps are on a table, a picture or a factor tree
// (`strata.maths.diagram_entry@1`, MEP diagram-entry spec). Shaped that way because:
// - The stimulus says nothing about the answers, so neither does the screen: every box looks alike and starts empty,
//   every number and fraction pad has a dash key, lists start empty, and every tree leaf can be split.
// - A box is a button showing what it holds, at least 44px, and one pad below the drawing writes into the box chosen.
//   The drawing stays still and the pad stays in reach, however small or many the boxes are. Next, Enter and the arrow
//   keys go through the boxes in reading order (table rows, then the tree, then the other boxes).
// - A placed drawing keeps its proportions and grows sideways in a scroller until its boxes are big enough to tap.
// - Arrows are drawn by tapping two boxes, behind a toggle so a tap is otherwise a tap to write. Arrow heads sit along
//   the line, not at its end, where the box would cover them.
// - A mark on a scale is React Aria's Slider, standing up; it is sent only once it has been set.
// - A wrong verdict does not lock the board: there may be another try.

/** The pad a box opens. */
export type DiagramEntryInput = "number" | "fraction" | "digit" | "sign" | "op" | "word" | "choice" | "list";

/** One box to fill. */
export type DiagramEntryField = { id: string; input: DiagramEntryInput; options?: readonly string[] };

/** A drawing: a scene, or a picture the app knows by reference. */
export type DiagramEntryArt = { scene?: PictureSceneStimulus["scene"]; picture?: string; alt: string };

/** A row or column heading: words, a drawing, or both. */
export type DiagramEntryHead = { label?: string; art?: DiagramEntryArt };

/** A box on a scene, or listed below the drawing when it has no `at`; `given` is printed and locked. */
export type DiagramEntryShape = {
  id: string;
  shape?: "square" | "circle" | "hexagon" | "leaf";
  at?: readonly [number, number];
  w?: number;
  label?: string;
} & (
  | { given: string; input?: undefined }
  | { given?: undefined; input: DiagramEntryInput; options?: readonly string[] }
);

/** A printed line between two boxes; `label` is printed text, or the id of a box drawn on the line. */
export type DiagramEntryEdge = { from: string; to: string; label?: string; arrow?: boolean };

/** A factor-tree node: a printed `value`, or a box. */
export type DiagramEntryNode = { node: string; parent: string | null } & (
  | { value: number; input?: undefined }
  | { value?: undefined; input: DiagramEntryInput }
);

/** A level the pupil marks on a vertical scale. */
export type DiagramEntryMark = {
  id: string;
  min: number;
  max: number;
  step: number;
  at?: readonly [number, number];
  label?: string;
};

/** `strata.maths.diagram_entry@1` stimulus payload. */
export type DiagramEntryStimulus = {
  kind: "diagram_entry";
  prompt: string;
  instruction?: string;
  layout: "table" | "scene" | "tree";
  art?: DiagramEntryArt;
  table?: {
    cols: readonly DiagramEntryHead[];
    rows: readonly DiagramEntryHead[];
    cells: readonly (readonly (null | { given: string } | DiagramEntryField)[])[];
  };
  boxes?: readonly DiagramEntryShape[];
  edges?: readonly DiagramEntryEdge[];
  size?: readonly [number, number];
  tree?: readonly DiagramEntryNode[];
  split?: boolean;
  marks?: readonly DiagramEntryMark[];
  draw_arrows?: boolean;
};

/** What one box holds: text, stacked fraction boxes, or a list. */
export type DiagramEntryValue = string | { whole?: string; num?: string; den?: string } | string[];

/** The response `check()` reads. Empty boxes are left out. */
export type DiagramEntryResponse = {
  values: Record<string, DiagramEntryValue>;
  marks?: Record<string, number>;
  arrows?: [string, string][];
  splits?: Record<string, [string, string]>;
};

/** A verdict with the box, mark or arrow each status is about. */
export type DiagramEntryVerdict = ExerciseVerdict & { items?: readonly string[] };

/** Props of `DiagramEntryBoard`. */
export type DiagramEntryBoardProps = Omit<ListBoardProps<DiagramEntryStimulus, DiagramEntryResponse>, "verdict"> & {
  verdict?: DiagramEntryVerdict | null;
  /** The address of a drawing sent by reference (`art.picture`). */
  art?: (id: string) => string | undefined;
};

type Box = {
  id: string;
  input: DiagramEntryInput;
  options?: readonly string[];
  name: string;
  value: DiagramEntryValue | undefined;
  set: (next: DiagramEntryValue | undefined) => void;
};
type Point = readonly [number, number];
type Key = { put: string; face?: string; name?: string };

const DIGITS: Key[] = [..."1234567890"].map((d) => ({ put: d }));
const POINT: Key = { put: ".", name: "point" };
const MINUS: Key = { put: "-", face: "−", name: "minus" };
const OPS: Key[] = [{ put: "+", name: "plus" }, MINUS, { put: "×", name: "times" }, { put: "÷", name: "divided by" }];
const SIGN_NAMES: Record<string, string> = {
  "+": "plus",
  "-": "minus",
  "−": "minus",
  "×": "times",
  x: "times",
  "÷": "divided by",
  "<": "less than",
  ">": "greater than",
  "=": "equals",
};
const TYPED_SIGNS: Record<string, string> = { x: "×", X: "×", "*": "×", "/": "÷", "−": "-" };
const MAX_TEXT = 60;
/** The least a box is drawn across, and the most a drawing is widened to get it, in px. */
const TARGET = 44;
const WIDEST = 1600;
/** Boxes with no width of their own are about this far across, and want this much room centre to centre. */
const ROOM = 64;
/** The most splits the server reads. */
const MAX_SPLITS = 39;

const SHAPES = { hexagon: "25,4 75,4 98,50 75,96 25,96 2,50" } as const;

const parts = (v: DiagramEntryValue | undefined) => {
  if (!v || v === "-" || Array.isArray(v)) return { whole: "", num: "", den: "" };
  if (typeof v === "object") return { whole: v.whole ?? "", num: v.num ?? "", den: v.den ?? "" };
  // A term written as one string ("2 1/4"), as a restored response may hold it.
  const [, whole = "", num = "", den = ""] = /^(?:(-?\d+) )?(-?\d+)\/(\d+)$/.exec(v.trim()) ?? [];
  return num ? { whole, num, den } : { whole: v, num: "", den: "" };
};
const isFraction = (v: DiagramEntryValue | undefined) => {
  const p = parts(v);
  return !!(p.num || p.den);
};
const said = (v: DiagramEntryValue | undefined): string => {
  if (v === undefined) return "";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "string") return v;
  const { whole, num, den } = parts(v);
  if (!num && !den) return whole;
  return `${whole ? `${whole} and ` : ""}${num || "blank"} over ${den || "blank"}`;
};
const filled = (v: DiagramEntryValue | undefined) =>
  Array.isArray(v) ? v.length > 0 : typeof v === "object" ? !!(v.whole || v.num || v.den) : !!v;

function shown(v: DiagramEntryValue | undefined) {
  if (v === undefined) return null;
  if (!isFraction(v) || Array.isArray(v)) return <span className="max-w-48 break-words">{said(v)}</span>;
  const p = parts(v);
  return (
    <span aria-hidden className="inline-flex items-center gap-1">
      {p.whole && <span>{p.whole}</span>}
      <span className="inline-grid justify-items-center">
        <span className="min-h-4">{p.num}</span>
        <span className="h-0.5 w-full min-w-5 bg-foreground" />
        <span className="min-h-4">{p.den}</span>
      </span>
    </span>
  );
}

function Board({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label,
  className,
  art,
}: DiagramEntryBoardProps) {
  const [response, set] = useBoardValue<DiagramEntryResponse>(value, () => ({ values: {} }), onChange);
  const [active, setActive] = React.useState<string | null>(null);
  const [part, setPart] = React.useState<"whole" | "num" | "den">("num");
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [refused, setRefused] = React.useState<string | null>(null);
  const [drawing, setDrawing] = React.useState(false);
  const [from, setFrom] = React.useState<string | null>(null);
  const elements = React.useRef(new Map<string, HTMLButtonElement>());
  const pad = React.useRef<HTMLDivElement>(null);
  const input = React.useRef<HTMLInputElement | null>(null);
  const marker = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const off = disabled || !!verdict?.correct || isUnjudged(verdict);
  const judged = verdict && !isUnjudged(verdict) ? verdict : null;
  const marked = new Set(judged?.highlight ?? []);
  const statusOf = (id: string): ItemStatus => {
    const at = judged?.items?.indexOf(id) ?? -1;
    return (at >= 0 ? judged?.item_statuses?.[at] : undefined) ?? (marked.has(id) ? "wrong" : undefined);
  };
  const statusWords = (status: ItemStatus) => (status ? (status === "correct" ? ", right" : ", not right") : "");

  const values = response.values;
  const arrows = response.arrows ?? [];
  const splits = response.splits ?? {};
  const canDraw = !!s.draw_arrows && !off;
  const boxes = s.boxes ?? [];
  const onlyArrows =
    !!s.draw_arrows &&
    !s.tree &&
    !s.table?.cells.some((r) => r.some((c) => c && "id" in c)) &&
    boxes.every((b) => !b.input);
  const joining = canDraw && (drawing || onlyArrows);

  const setValue = (id: string, next: DiagramEntryValue | undefined) => {
    const { [id]: _, ...rest } = values;
    set({ ...response, values: filled(next) ? { ...rest, [id]: next! } : rest });
  };

  // Every box, in reading order, and a name for everything that can be tapped.
  const fields = new Map<string, Box>();
  const names = new Map<string, string>();
  const field = (f: DiagramEntryField, name: string) => {
    names.set(f.id, name);
    fields.set(f.id, { ...f, name, value: values[f.id], set: (next) => setValue(f.id, next) });
  };

  s.table?.cells.forEach((row, r) =>
    row.forEach((c, k) => {
      if (!c || !("id" in c)) return;
      const col = s.table!.cols[k];
      const head = s.table!.rows[r];
      field(
        c,
        `${head?.label || head?.art?.alt || `Row ${r + 1}`}, ${col?.label || col?.art?.alt || `column ${k + 1}`}`,
      );
    }),
  );

  type TreeNode = { id: string; given?: string; under?: string; kids: TreeNode[] };
  const roots: TreeNode[] = [];
  if (s.tree) {
    const all = new Map<string, TreeNode>();
    const known = new Map(s.tree.map((n) => [n.node, n]));
    for (const n of s.tree) {
      const node: TreeNode = { id: n.node, given: n.value === undefined ? undefined : String(n.value), kids: [] };
      all.set(n.node, node);
      const parent = n.parent === null ? undefined : all.get(n.parent);
      if (parent) parent.kids.push(node);
      else roots.push(node);
    }
    let boxNumber = 0;
    const visit = (node: TreeNode, name: string) => {
      names.set(node.id, node.given ?? name);
      const n = known.get(node.id);
      if (n?.input) field({ id: node.id, input: n.input }, name);
      else if (!n && node.given === undefined) {
        // A child the pupil added.
        const [parent, k] = [node.under!, Number(node.id.slice(node.id.lastIndexOf(".") + 1))];
        names.set(node.id, name);
        fields.set(node.id, {
          id: node.id,
          input: "number",
          name,
          value: splits[parent]?.[k] || undefined,
          set: (next) => {
            const pair: [string, string] = [...splits[parent]!];
            pair[k] = typeof next === "string" ? next : "";
            set({ ...response, splits: { ...splits, [parent]: pair } });
          },
        });
      }
      if (!node.kids.length && splits[node.id])
        node.kids = [0, 1].map((k) => ({ id: `${node.id}.${k}`, under: node.id, kids: [] }));
      node.kids.forEach((kid, k) => {
        const above = node.given ?? (said(fields.get(node.id)?.value) || name);
        visit(kid, kid.given !== undefined ? kid.given : `${k ? "Second" : "First"} factor of ${above}`);
      });
      boxNumber += 1;
    };
    roots.forEach((root) => visit(root, root.given ?? `Box ${boxNumber + 1}`));
  }

  boxes.forEach((b, i) => {
    const name = b.label ?? `Box ${i + 1}`;
    if (b.input) field({ id: b.id, input: b.input, options: b.options }, name);
    else names.set(b.id, b.label ? `${b.label} ${b.given}` : b.given!);
  });
  // Two boxes may carry one label; their names still differ.
  const count = new Map<string, number>();
  for (const f of fields.values()) count.set(f.name, (count.get(f.name) ?? 0) + 1);
  const seen = new Map<string, number>();
  for (const f of fields.values()) {
    if (count.get(f.name) === 1) continue;
    const n = (seen.get(f.name) ?? 0) + 1;
    seen.set(f.name, n);
    f.name = `${f.name} (${n})`;
    names.set(f.id, f.name);
  }

  const order = [...fields.keys()];
  const current = !off && active !== null ? fields.get(active) : undefined;
  const nameOf = (id: string) => {
    const v = said(fields.get(id)?.value);
    return v || (names.get(id) ?? id);
  };

  React.useEffect(() => {
    if (active === null) return;
    (input.current?.isConnected ? input.current : pad.current?.querySelector<HTMLElement>("button"))?.focus();
  }, [active]);

  const open = (id: string) => {
    setRefused(null);
    setPart("num");
    setActive(id);
  };
  const go = (id: string, by: number) => {
    const next = order[order.indexOf(id) + by];
    if (next !== undefined) open(next);
    return next !== undefined;
  };
  const close = () => {
    const id = active!;
    setActive(null);
    elements.current.get(id)?.focus();
  };

  const tap = (id: string) => {
    if (!joining) return open(id);
    if (from === null) return setFrom(id);
    setFrom(null);
    const printed = s.edges?.some((e) => e.arrow !== false && e.from === from && e.to === id);
    if (from === id || printed || arrows.some(([a, b]) => a === from && b === id)) return;
    set({ ...response, arrows: [...arrows, [from, id]] });
  };

  const boxKey = (id: string) => (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    const next = by === undefined ? undefined : order[order.indexOf(id) + by];
    if (next === undefined) return;
    e.preventDefault();
    elements.current.get(next)?.focus();
  };

  /** A box, or a printed shape, as it sits in a cell, a tree or a drawing. */
  const box = (
    id: string,
    { given, shape = "square", fill }: { given?: string; shape?: DiagramEntryShape["shape"]; fill?: boolean } = {},
  ) => {
    const f = fields.get(id);
    const status = statusOf(id);
    const chosen = active === id && !joining && !off;
    const drawn = shape === "hexagon" || shape === "leaf";
    const cls = cn(
      "relative flex min-h-(--control-h-touch) min-w-14 items-center justify-center px-2 type-title tabular-nums",
      fill && "size-full",
      !drawn && (shape === "circle" ? "rounded-pill" : "rounded-control"),
      !drawn && (f ? "border-2 border-foreground bg-card" : "border border-border bg-muted"),
      drawn && "aspect-square min-h-14",
      !drawn && statusClass(status),
      (chosen || from === id) && "ring-2 ring-primary",
      marked.has(id) && MARKED,
    );
    const inside = (
      <>
        {drawn && (
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
            {shape === "leaf" ? (
              <path
                d="M50 2 C90 14 104 62 50 98 C-4 62 10 14 50 2 Z"
                vectorEffect="non-scaling-stroke"
                className={cn(shapeFill(status, !f), "stroke-2")}
              />
            ) : (
              <polygon
                points={SHAPES.hexagon}
                vectorEffect="non-scaling-stroke"
                className={cn(shapeFill(status, !f), "stroke-2")}
              />
            )}
          </svg>
        )}
        <span className="relative">{given ?? shown(f?.value)}</span>
      </>
    );
    if (!f && !joining)
      return (
        <div data-item={id} className={cls}>
          {inside}
        </div>
      );
    const name = f ? f.name : names.get(id)!;
    const holds = f ? said(f.value) || "empty" : "printed";
    return (
      <AriaButton
        data-item={id}
        ref={(el: HTMLButtonElement | null) => {
          if (el) elements.current.set(id, el);
          else elements.current.delete(id);
        }}
        aria-label={`${name}, ${holds}${statusWords(status)}`}
        aria-pressed={joining ? from === id : undefined}
        isDisabled={off}
        onPress={() => tap(id)}
        onKeyDown={boxKey(id)}
        className={cn(cls, "press cursor-pointer disabled:cursor-default")}
      >
        {inside}
      </AriaButton>
    );
  };

  const picture = (a: DiagramEntryArt, cls: string) => {
    if (a.scene)
      return (
        <PictureScene
          scene={a.scene}
          alt={a.alt}
          disabled
          className={cn("w-full", cls)}
          // An object node may name the app's own picture (`props.art`).
          art={(node) => (typeof node.props?.art === "string" ? art?.(node.props.art) : undefined)}
        />
      );
    const src = a.picture ? art?.(a.picture) : undefined;
    return src ? (
      <img src={src} alt={a.alt} className={cn("object-contain", cls)} />
    ) : (
      <p className="rounded-control border-2 border-dashed border-border p-3 type-body-sm">{a.alt}</p>
    );
  };

  const table = () => {
    const t = s.table!;
    const head = (h: DiagramEntryHead) => (
      <span className="grid justify-items-center gap-1">
        {h.art && picture(h.art, "max-h-24 max-w-24")}
        {h.label}
      </span>
    );
    const rowHeads = t.rows.length > 0;
    return (
      <div className="max-h-96 max-w-full overflow-auto rounded-surface border border-border">
        <table aria-label={s.prompt} className="border-separate border-spacing-0">
          {t.cols.length > 0 && (
            <thead>
              <tr>
                {rowHeads && <td className="sticky top-0 left-0 z-20 border-r border-b border-border bg-muted" />}
                {t.cols.map((c, k) => (
                  <th key={k} scope="col" className="sticky top-0 z-10 border-b border-border bg-muted p-2 type-label">
                    {head(c)}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {t.cells.map((row, r) => (
              <tr key={r}>
                {rowHeads && (
                  <th scope="row" className="sticky left-0 z-10 border-r border-border bg-muted p-2 type-label">
                    {head(t.rows[r]!)}
                  </th>
                )}
                {row.map((c, k) => (
                  <td key={k} className="border-border p-1 text-center">
                    {c &&
                      ("id" in c ? (
                        <span className="inline-flex">{box(c.id)}</span>
                      ) : (
                        <span className="inline-block min-w-14 px-2 type-title tabular-nums">{c.given}</span>
                      ))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const splitCount = Object.keys(splits).length;
  const split = (id: string) => set({ ...response, splits: { ...splits, [id]: ["", ""] } });
  const unsplit = (id: string) => {
    const rest = Object.fromEntries(Object.entries(splits).filter(([k]) => k !== id && !k.startsWith(`${id}.`)));
    const { splits: _, ...others } = response;
    set(Object.keys(rest).length ? { ...others, splits: rest } : others);
  };
  const branch = (node: TreeNode): React.ReactNode => (
    <div className="flex flex-col items-center">
      {box(node.id, { given: node.given, shape: "square" })}
      {s.split && !off && !joining && (splits[node.id] || !node.kids.length) && (
        <Button
          variant="ghost"
          className="h-(--control-h-touch) min-w-12"
          aria-label={`${splits[node.id] ? "Remove the split under" : "Split"} ${nameOf(node.id)}`}
          disabled={!splits[node.id] && splitCount >= MAX_SPLITS}
          onPress={() => (splits[node.id] ? unsplit(node.id) : split(node.id))}
        >
          {splits[node.id] ? <X aria-hidden /> : <Split aria-hidden className="rotate-180" />}
        </Button>
      )}
      {node.kids.length > 0 && (
        <>
          <span aria-hidden className="h-3 w-0.5 bg-muted-foreground" />
          <ul aria-label={`Factors of ${nameOf(node.id)}`} className="flex items-start">
            {node.kids.map((kid, k) => (
              <li key={kid.id} className="flex flex-col items-center">
                <span aria-hidden className="relative h-4 w-full">
                  <span className={cn("absolute top-0 h-0.5 w-1/2 bg-muted-foreground", k ? "left-0" : "right-0")} />
                  <span className="absolute top-0 left-1/2 h-4 w-0.5 -translate-x-1/2 bg-muted-foreground" />
                </span>
                <div className="px-2">{branch(kid)}</div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );

  // The drawing: boxes at their places over the art, lines between them.
  const marks = s.marks ?? [];
  const placed = new Map<string, Point>(boxes.flatMap((b) => (b.at ? [[b.id, b.at] as const] : [])));
  const framed = placed.size > 0 || marks.some((m) => m.at);
  const onLine = new Map<string, Point>();
  for (const e of s.edges ?? []) {
    const a = placed.get(e.from);
    const b = placed.get(e.to);
    if (a && b && e.label && names.has(e.label) && !placed.has(e.label))
      onLine.set(e.label, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  }

  const frame = () => {
    const points = [...placed.values(), ...marks.flatMap((m) => (m.at ? [m.at] : []))];
    const scene = s.art?.scene;
    const view = scene && "viewBox" in scene ? scene.viewBox : undefined;
    const [W, H] = s.size ??
      view ?? [
        Math.max(...points.map((p) => p[0] + Math.max(0, Math.min(...points.map((q) => q[0]))))) || 1,
        Math.max(...points.map((p) => p[1] + Math.max(0, Math.min(...points.map((q) => q[1]))))) || 1,
      ];
    // px per unit at the narrowest: every box big enough, and none on top of another.
    let scale = 0;
    const list = boxes.filter((b) => b.at);
    list.forEach((b, i) => {
      if (b.w) scale = Math.max(scale, TARGET / b.w);
      for (const other of list.slice(i + 1)) {
        const apart = Math.max(Math.abs(b.at![0] - other.at![0]), Math.abs(b.at![1] - other.at![1]));
        const room = b.w && other.w ? 0 : ROOM;
        if (apart) scale = Math.max(scale, room / apart);
      }
    });
    const least = Math.min(WIDEST, Math.ceil(scale * W));
    const k = 1000 / W;
    const line = (a: Point, b: Point, arrow: boolean, cls: string, key: string) => {
      // The head sits past the middle, where a label or a box does not cover it.
      const mid: Point = [a[0] + (b[0] - a[0]) * 0.65, a[1] + (b[1] - a[1]) * 0.65];
      return (
        <polyline
          key={key}
          points={[a, mid, b].map(([x, y]) => `${x * k},${y * k}`).join(" ")}
          strokeWidth={4}
          markerMid={arrow ? `url(#${marker})` : undefined}
          className={cn("fill-none", cls)}
        />
      );
    };
    const at = ([x, y]: Point) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` });
    return (
      <div className="w-full overflow-x-auto">
        <div className="mx-auto w-full max-w-2xl px-8 py-8" style={least ? { minWidth: least + 64 } : undefined}>
          <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
            {s.art && <div className="absolute inset-0">{picture(s.art, "size-full")}</div>}
            <svg aria-hidden viewBox={`0 0 1000 ${H * k}`} className="absolute inset-0 size-full overflow-visible">
              <defs>
                <marker id={marker} markerWidth="5" markerHeight="5" refX="3" refY="2.5" orient="auto">
                  <path d="M0 0 L5 2.5 L0 5 Z" fill="context-stroke" />
                </marker>
              </defs>
              {(s.edges ?? []).map((e, i) => {
                const a = placed.get(e.from);
                const b = placed.get(e.to);
                return a && b ? line(a, b, e.arrow !== false, "stroke-muted-foreground", `e${i}`) : null;
              })}
              {arrows.map(([from, to]) => {
                const a = placed.get(from) ?? onLine.get(from);
                const b = placed.get(to) ?? onLine.get(to);
                const status = statusOf(`arrow:${from}>${to}`);
                const cls =
                  status === "wrong" ? "stroke-danger" : status === "correct" ? "stroke-success" : "stroke-primary";
                return a && b ? line(a, b, true, cls, `${from}>${to}`) : null;
              })}
            </svg>
            {(s.edges ?? []).map((e, i) => {
              const a = placed.get(e.from);
              const b = placed.get(e.to);
              if (!a || !b || !e.label || names.has(e.label)) return null;
              return (
                <span
                  key={i}
                  style={at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-control bg-background px-1 type-label"
                >
                  {e.label}
                </span>
              );
            })}
            {boxes.map((b) => {
              const point = b.at ?? onLine.get(b.id);
              if (!point) return null;
              return (
                <div
                  key={b.id}
                  style={{ ...at(point), ...(b.w ? { width: `${(b.w / W) * 100}%` } : {}) }}
                  className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                >
                  {b.label && <span className="absolute bottom-full whitespace-nowrap type-label">{b.label}</span>}
                  <div className={cn("flex", b.w && "aspect-square w-full")}>
                    {box(b.id, { given: b.given, shape: b.shape, fill: !!b.w })}
                  </div>
                </div>
              );
            })}
            {marks.map(
              (m) =>
                m.at && (
                  <div key={m.id} style={at(m.at)} className="absolute -translate-x-1/2 -translate-y-1/2">
                    {scaleFor(m)}
                  </div>
                ),
            )}
          </div>
        </div>
      </div>
    );
  };

  const scaleFor = (m: DiagramEntryMark) => {
    const level = response.marks?.[m.id];
    const name = m.label ?? "Level";
    const status = statusOf(m.id);
    const steps = Math.round((m.max - m.min) / m.step);
    const every = Math.max(1, Math.ceil(steps / 10));
    const ticks = Array.from({ length: Math.floor(steps / every) + 1 }, (_, i) =>
      Number((m.min + i * every * m.step).toFixed(6)),
    );
    const put = (v: number | number[]) =>
      set({ ...response, marks: { ...response.marks, [m.id]: Number((v as number).toFixed(6)) } });
    return (
      <AriaSlider
        aria-label={`${name}${level === undefined ? ", not set" : ""}${statusWords(status)}`}
        data-item={m.id}
        orientation="vertical"
        minValue={m.min}
        maxValue={m.max}
        step={m.step}
        value={level ?? m.min}
        onChange={put}
        onChangeEnd={put}
        isDisabled={off}
        className={cn(
          "flex flex-col items-center gap-1 rounded-control p-1",
          statusClass(status),
          marked.has(m.id) && MARKED,
        )}
      >
        {m.label && <span className="type-label">{m.label}</span>}
        <div className="flex gap-1">
          <div aria-hidden className="relative h-56 w-8 type-caption tabular-nums">
            {ticks.map((t) => (
              <span
                key={t}
                className="absolute right-0 translate-y-1/2"
                style={{ bottom: `${((t - m.min) / (m.max - m.min)) * 100}%` }}
              >
                {t}
              </span>
            ))}
          </div>
          <SliderTrack className="relative flex h-56 w-12 cursor-pointer justify-center">
            {({ state }) => (
              <>
                <span aria-hidden className="absolute inset-y-0 w-1.5 rounded-pill bg-muted" />
                {level !== undefined && (
                  <span
                    aria-hidden
                    className="absolute bottom-0 w-1.5 rounded-pill bg-primary"
                    style={{ height: `${state.getThumbPercent(0) * 100}%` }}
                  />
                )}
                <SliderThumb
                  className={cn(
                    "left-1/2 h-3 w-10 rounded-pill border-2 bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    level === undefined ? "border-dashed border-muted-foreground" : "border-primary",
                  )}
                />
              </>
            )}
          </SliderTrack>
        </div>
        <SliderOutput className="type-label tabular-nums">{level ?? "Not set"}</SliderOutput>
      </AriaSlider>
    );
  };

  // ---- the pad ----

  /** The list with what is typed added, why it cannot be, or null when nothing is typed. */
  const addMember = (f: Box): string[] | string | null => {
    const text = (drafts[f.id] ?? "").trim();
    if (!text) return null;
    const members = Array.isArray(f.value) ? f.value : [];
    if (members.some((m) => m.toLowerCase() === text.toLowerCase())) return "That one is already in the list.";
    return [...members, text];
  };
  const add = (f: Box) => {
    const next = addMember(f);
    if (next === null) return;
    if (typeof next === "string") return setRefused(next);
    setRefused(null);
    setDrafts((d) => ({ ...d, [f.id]: "" }));
    f.set(next);
  };

  // What the pad's text input holds, and how it is written.
  const text = (f: Box) =>
    f.input === "list"
      ? (drafts[f.id] ?? "")
      : f.input === "fraction"
        ? parts(f.value)[part]
        : typeof f.value === "string"
          ? f.value
          : "";
  const write = (f: Box, next: string, which: "whole" | "num" | "den" = part) => {
    const cut = next.slice(0, MAX_TEXT);
    if (f.input === "list") {
      setRefused(null);
      setDrafts((d) => ({ ...d, [f.id]: cut }));
    } else if (f.input === "fraction") {
      // A dash is the whole answer, never a part of one.
      if (cut === "–") return f.set("-");
      const p = { ...parts(f.value), [which]: cut };
      f.set(Object.fromEntries(Object.entries(p).filter(([, v]) => v)));
    } else if (f.input === "digit") {
      // The digit just typed replaces the one there, wherever the caret was.
      const typed = cut.replace(/\D/g, "");
      f.set(typed.length > 1 ? typed.replace(text(f), "").slice(-1) : typed);
    } else if (f.input === "sign") {
      const last = cut.slice(-1);
      const sign = TYPED_SIGNS[last] ?? last;
      const option = f.options?.find((o) => o === sign || (sign === "-" && o === "−"));
      if (option || !cut) f.set(option ?? "");
    } else f.set(cut);
  };

  const keysFor = (f: Box): Key[] =>
    f.input === "number"
      ? [...DIGITS, POINT, MINUS]
      : f.input === "fraction"
        ? [...DIGITS, MINUS]
        : f.input === "digit"
          ? DIGITS
          : f.input === "op"
            ? [...OPS, ...DIGITS, POINT]
            : [];

  const padFor = (f: Box) => {
    const keys = keysFor(f);
    const at = order.indexOf(f.id);
    const now = text(f);
    const options = f.input === "sign" || f.input === "choice" || f.input === "word" ? f.options : undefined;
    const members = f.input === "list" && Array.isArray(f.value) ? f.value : [];
    const insert = (put: string | null) => {
      const el = input.current;
      const start0 = el?.selectionStart ?? now.length;
      const end = el?.selectionEnd ?? now.length;
      const start = put === null && start0 === end ? Math.max(0, start0 - 1) : start0;
      flushSync(() => write(f, now.slice(0, start) + (put ?? "") + now.slice(end)));
      el?.setSelectionRange(start + (put?.length ?? 0), start + (put?.length ?? 0));
    };
    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      const el = e.currentTarget;
      let moved = false;
      if (e.key === "Escape") return close();
      if (e.key === "Enter") {
        e.preventDefault();
        if (f.input === "list" && now.trim()) return add(f);
        if (!go(f.id, 1)) close();
        return;
      }
      if (e.key === "ArrowUp" || (e.key === "ArrowLeft" && el.selectionStart === 0 && el.selectionEnd === 0))
        moved = go(f.id, -1);
      else if (e.key === "ArrowDown" || (e.key === "ArrowRight" && el.selectionStart === el.value.length))
        moved = go(f.id, 1);
      if (moved) e.preventDefault();
    };
    const boxInput = (which: "whole" | "num" | "den" | null, name: string, cls: string) => (
      <Input
        key={`${f.id}.${which}`}
        ref={(el: HTMLInputElement | null) => {
          // The part last used takes the keys.
          if (el && (which === null || which === part)) input.current = el;
          else if (!el && which === null) input.current = null;
        }}
        type="text"
        inputMode={keys.length || f.input === "sign" ? "none" : "text"}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label={name}
        value={which ? parts(f.value)[which] : now}
        onFocus={() => which && setPart(which)}
        onChange={(e) => write(f, e.target.value, which ?? part)}
        onKeyDown={onKeyDown}
        className={cn("h-(--control-h-touch) text-center type-title tabular-nums", cls)}
      />
    );
    return (
      <div
        ref={pad}
        role="group"
        aria-label={`Write in ${f.name}`}
        className="sticky bottom-0 z-30 flex w-full max-w-lg flex-col items-center gap-2 rounded-surface border border-border bg-card p-3"
      >
        <p className="type-label">{f.name}</p>
        {f.input === "fraction" ? (
          <div className="flex items-center gap-2">
            {boxInput("whole", `${f.name}, whole number`, "w-20")}
            <div className="grid justify-items-center gap-1">
              {boxInput("num", `${f.name}, top number`, "w-20")}
              <span aria-hidden className="h-0.5 w-full bg-foreground" />
              {boxInput("den", `${f.name}, bottom number`, "w-20")}
            </div>
            {f.value === "-" && <span className="type-title">–</span>}
          </div>
        ) : (
          f.input !== "choice" &&
          !(f.input === "word" && options) &&
          boxInput(null, f.input === "list" ? `${f.name}, one to add` : f.name, "w-56")
        )}
        {f.input === "list" && (
          <>
            <Button variant="outline" aria-label={`Add to ${f.name}`} disabled={!now.trim()} onPress={() => add(f)}>
              Add
            </Button>
            {members.length > 0 && (
              <ul aria-label={`${f.name}, your list`} className="flex flex-wrap justify-center gap-2">
                {members.map((m, i) => (
                  <li
                    key={m}
                    className="flex items-center gap-1 rounded-control border border-border pl-3 type-title enter-moment"
                  >
                    {m}
                    <Button
                      variant="ghost"
                      aria-label={`Remove ${m}`}
                      onPress={() => f.set(members.filter((_, k) => k !== i))}
                    >
                      <X aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {refused && (
          <p role="alert" className="type-body-sm text-danger">
            {refused}
          </p>
        )}
        {options && (
          <div role="group" aria-label={`Choices for ${f.name}`} className="flex flex-wrap justify-center gap-1">
            {options.map((o) => (
              <Chip
                key={o}
                on={f.value === o}
                label={f.input === "sign" ? (SIGN_NAMES[o] ?? o) : o}
                onPress={() => f.set(f.value === o ? "" : o)}
                className="min-h-(--control-h-touch) min-w-12"
              >
                {o === "-" ? "−" : o}
              </Chip>
            ))}
          </div>
        )}
        {keys.length > 0 && (
          <div role="group" aria-label={`Keys for ${f.name}`} className="flex flex-wrap justify-center gap-1">
            {keys.map((k) => (
              <Button
                key={k.put}
                variant="outline"
                aria-label={k.name ?? k.put}
                className="h-(--control-h-touch) min-w-12 type-title"
                onPress={() => insert(k.put)}
              >
                {k.face ?? k.put}
              </Button>
            ))}
            {(f.input === "number" || f.input === "fraction") && (
              <Button
                variant="outline"
                aria-label="dash"
                className="h-(--control-h-touch) min-w-12 type-title"
                onPress={() => (f.input === "fraction" ? write(f, "–") : f.set("-"))}
              >
                dash
              </Button>
            )}
            <Button
              variant="outline"
              aria-label="delete"
              className="h-(--control-h-touch) min-w-12"
              onPress={() => (f.input === "fraction" && f.value === "-" ? f.set(undefined) : insert(null))}
            >
              <Delete aria-hidden />
            </Button>
          </div>
        )}
        {(f.input === "number" || f.input === "digit") && (
          <WriteNumber into={f.name} disabled={false} onUse={(d) => insert(d)} />
        )}
        <div className="flex gap-2">
          <Button variant="ghost" disabled={at <= 0} onPress={() => go(f.id, -1)}>
            Back
          </Button>
          <Button variant="outline" disabled={at >= order.length - 1} onPress={() => go(f.id, 1)}>
            Next
          </Button>
          <Button variant="ghost" onPress={close}>
            Close
          </Button>
        </div>
      </div>
    );
  };

  // ---- sending ----

  // Something typed into a list but not added still counts; a split with nothing in it is not one.
  const submit = () => {
    const out: DiagramEntryResponse = { values: { ...response.values } };
    for (const f of fields.values()) {
      if (f.input !== "list") continue;
      const next = addMember(f);
      if (typeof next === "string") {
        open(f.id);
        return setRefused(next);
      }
      if (next) out.values[f.id] = next;
    }
    const kept: Record<string, [string, string]> = {};
    const keep = (id: string): boolean => {
      const pair = splits[id];
      if (!pair) return false;
      const under = [keep(`${id}.0`), keep(`${id}.1`)];
      if (!under.some(Boolean) && !pair.some(Boolean)) return false;
      kept[id] = pair;
      return true;
    };
    s.tree?.forEach((n) => keep(n.node));
    if (Object.keys(kept).length) out.splits = kept;
    if (response.marks && Object.keys(response.marks).length) out.marks = response.marks;
    if (arrows.length) out.arrows = arrows;
    onSubmit!(out);
  };

  const unplaced = boxes.filter((b) => !b.at && !onLine.has(b.id));
  const lines = (s.edges ?? []).filter((e) => !(placed.has(e.from) && placed.has(e.to)));
  const loose = marks.filter((m) => !m.at);
  const missing = judged?.items?.filter((id) => id.startsWith("arrow:missing")).length ?? 0;

  return (
    <div
      role="group"
      aria-label={label ?? s.prompt}
      className={cn("mx-auto flex w-full max-w-3xl flex-col items-center gap-4", className)}
    >
      <div className="flex items-center gap-2">
        <SayAgain text={s.prompt} />
        <p className="type-heading">{s.prompt}</p>
      </div>
      {s.instruction && <p className="type-body">{s.instruction}</p>}
      {s.art && !framed && picture(s.art, "max-h-64 max-w-md")}
      {canDraw && !onlyArrows && (
        <Chip
          on={drawing}
          onPress={() => {
            setDrawing(!drawing);
            setFrom(null);
            setActive(null);
          }}
          className="min-h-(--control-h-touch)"
        >
          Draw arrows
        </Chip>
      )}
      {joining && (
        <p role="status" className="type-body-sm">
          {from === null ? "Tap the box an arrow starts at." : `From ${nameOf(from)}: tap the box it points to.`}
        </p>
      )}
      {s.table && table()}
      {roots.length > 0 && (
        <div className="w-full overflow-x-auto p-1">
          <div className="mx-auto flex w-max items-start gap-6">
            {roots.map((r) => (
              <React.Fragment key={r.id}>{branch(r)}</React.Fragment>
            ))}
          </div>
        </div>
      )}
      {framed && frame()}
      {(unplaced.length > 0 || (!framed && onLine.size > 0)) && (
        <div className="flex w-full flex-wrap items-end justify-center gap-4">
          {unplaced.map((b) => (
            <div key={b.id} className="flex flex-col items-center gap-1">
              {b.label && <span className="type-label">{b.label}</span>}
              <div className="flex">{box(b.id, { given: b.given, shape: b.shape })}</div>
            </div>
          ))}
        </div>
      )}
      {lines.length > 0 && (
        <ul aria-label="Lines" className="flex flex-wrap justify-center gap-3 type-body">
          {lines.map((e, i) => (
            <li key={i}>
              {nameOf(e.from)}{" "}
              {e.arrow === false ? (
                "and"
              ) : (
                <>
                  <ArrowRight aria-hidden className="inline size-4" />
                  <span className="sr-only">to</span>
                </>
              )}{" "}
              {nameOf(e.to)}
              {e.label && `: ${names.has(e.label) ? nameOf(e.label) : e.label}`}
            </li>
          ))}
        </ul>
      )}
      {loose.length > 0 && (
        <div className="flex flex-wrap justify-center gap-4">
          {loose.map((m) => (
            <React.Fragment key={m.id}>{scaleFor(m)}</React.Fragment>
          ))}
        </div>
      )}
      {arrows.length > 0 && (
        <ul aria-label="Your arrows" className="flex flex-wrap justify-center gap-2">
          {arrows.map(([a, b]) => {
            const id = `arrow:${a}>${b}`;
            const status = statusOf(id);
            const words = `${nameOf(a)} to ${nameOf(b)}`;
            return (
              <li
                key={id}
                data-item={id}
                className={cn(
                  "flex items-center gap-1 rounded-control border border-border bg-card pl-3 type-body tabular-nums",
                  statusClass(status),
                  marked.has(id) && MARKED,
                )}
              >
                {nameOf(a)}
                <ArrowRight aria-hidden className="size-4" />
                <span className="sr-only">to</span>
                {nameOf(b)}
                {status && <span className="sr-only">{statusWords(status)}</span>}
                <Button
                  variant="ghost"
                  aria-label={`Remove arrow ${words}`}
                  disabled={off}
                  onPress={() => set({ ...response, arrows: arrows.filter(([x, y]) => x !== a || y !== b) })}
                >
                  <X aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {missing > 0 && (
        <p className="type-body-sm text-danger">
          {missing === 1 ? "An arrow is missing." : `${missing} arrows are missing.`}
        </p>
      )}
      {current && !joining && padFor(current)}
      {onSubmit && (
        <Button variant="default" size="lg" disabled={off} onPress={submit}>
          Check
        </Button>
      )}
    </div>
  );
}

const shapeFill = (status: ItemStatus, printed: boolean) =>
  status === "correct"
    ? "fill-success-subtle stroke-success"
    : status === "wrong"
      ? "fill-danger-subtle stroke-danger"
      : printed
        ? "fill-muted stroke-border"
        : "fill-card stroke-foreground";

/** Boxes to fill on a table, a picture or a factor tree, with arrows to draw and levels to mark. */
export function DiagramEntryBoard(props: DiagramEntryBoardProps) {
  return <Board key={JSON.stringify(props.stimulus)} {...props} />;
}
