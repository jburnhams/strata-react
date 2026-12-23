import * as React from "react";
import { cn } from "../lib/utils";
import { Hotspots, type HotspotRegion } from "./hotspots";
import type { ChoiceState } from "./choice-grid";

// A book to tap on (issue #516): where it starts, which way the words go, what a word, a letter and a full stop are.
// The "print concepts" rounds of early reading need a drawing whose parts are the answers, so this is `Hotspots` with the
// book drawn for it, not a second kind of tap target. Shaped that way because:
// - Every part is a `Hotspots` region (a real button with a name, a Tab path and a shape its pointer stays inside), so
//   the states, marks and "once it is right the others stop" rule are `ChoiceGrid`'s and a round is judged by id.
//   `bookPartKind(id)` says what an id is (front, spine, word, letter, stop...), so a round "tap one word" accepts any
//   `word-*` without the app listing them, and strata-python's `exercises.check_hotspot` can take the same ids.
// - The text is invented words the app gives (`text`: one string a line), never real text, so no round depends on a
//   reading the learner has not met; a line may end in one "." (the full stop is its own part, not part of its word; a "." anywhere else is refused).
//   `grain` picks what the text is cut into: whole words or single letters, because a letter lies inside a word and two
//   nested buttons cannot both be pressed.
// - Letters sit on a fixed grid (one cell a character, drawn centred), so a region is exactly where its letter is
//   without measuring any font, and a line is at most `BOOK_LINE_CHARS` characters.
// - `highlight` marks one part (the question's own finger: "this one") as a bright yellow highlighter pen over it, rough
//   edged and a little bigger than the part so it is plainly laid on and not a border (the owner, 2026-12-10: a ring was
//   not clear enough), and `arrow` draws a way along the first line, left to right or right to left, for "which way do we
//   read": a drawing the round can show or ask about. The arrow is outline and arrowhead, not colour alone.
// - The book is drawn in 3-D (isometric, from a few named angles, `BookAngle`): a closed book shows its covers, spine and
//   page edges; an open one a cover under two stacks of pages that dip into the spine. The parts' regions are the
//   projected shapes, so what is tapped is what is drawn, and a closed book's parts are those its angle shows.
// - Theme roles only, light and dark (the pen is the one exception: `--highlighter`, default #ffe600, since a pen is
//   yellow in every theme); the picture and title are blocks (a box and bars), never real artwork.

/** Characters one line of the open book holds (letters, spaces and a full stop). */
export const BOOK_LINE_CHARS = 10;
/** Lines of text the open book holds. */
export const BOOK_MAX_LINES = 5;

/** What a part of the book is: the cover, the back, the spine, the title, the picture, a word, a letter or a full stop. */
export type BookPartKind = "front" | "back" | "spine" | "title" | "picture" | "word" | "letter" | "stop";

/**
 * Where the book is seen from. A closed book: `front` (front cover and the page edge), `front-spine` (front cover and
 * spine), `back` and `back-spine`. An open book: `left`, `centre` and `right`, each from above and a little to a side.
 */
export type BookAngle = "front" | "front-spine" | "back" | "back-spine" | "left" | "centre" | "right";

/** The angles of a closed book. */
export const CLOSED_ANGLES: readonly BookAngle[] = ["front", "front-spine", "back", "back-spine"];
/** The angles of an open book. */
export const OPEN_ANGLES: readonly BookAngle[] = ["left", "centre", "right"];
/** The closed-book angles that show each cover part, for a round that asks about one of them. */
export const ANGLES_SHOWING: Record<"front" | "back" | "spine", readonly BookAngle[]> = {
  front: ["front", "front-spine"],
  back: ["back", "back-spine"],
  spine: ["front-spine", "back-spine"],
};

/** Props of `BookScene`. */
export type BookSceneProps = {
  /** Names the picture and the question, for example "Find the front of the book". Required. */
  label: string;
  /** A closed book (front cover, back cover, spine) or an open double page. */
  view: "closed" | "open";
  /** Where it is seen from (`BookAngle`); closed default `front-spine`, open default `centre`. A closed book's tappable parts are those its angle shows. */
  angle?: BookAngle;
  /** Invented lines of text on the right-hand page, up to `BOOK_MAX_LINES` of `BOOK_LINE_CHARS` characters; a line may end in one "." and has no other. Open view only. */
  text?: readonly string[];
  /** What the text is cut into to tap: words (default) or single letters. */
  grain?: "word" | "letter";
  /** Draw the way the words go along the first line (open view only). */
  arrow?: "left-to-right" | "right-to-left";
  /** A part to mark with the yellow pen, by id (`bookParts` lists them). */
  highlight?: string;
  /** A part was pressed. */
  onChoose: (id: string) => void;
  /** Each part's state in the round, as `Hotspots`'; default every part `open`. */
  state?: (id: string) => ChoiceState;
  /** The words under a part, as `Hotspots`' `marks`. */
  marks?: Partial<Record<Exclude<ChoiceState, "open">, string>>;
  className?: string;
};

type Part = HotspotRegion & { kind: BookPartKind };
type Pt = readonly [number, number];
type V3 = readonly [number, number, number];

const W = 150;
const H = 100;
// The open book's flat layout (a spread of two pages, as fractions of W and H); the 3-D drawing lays it on the pages.
const TEXT_X = 0.56;
const CELL = 0.036;
const LINE_Y = 0.46;
const LINE_GAP = 0.1;
const PAGE_L = [0.04, 0.48] as const;
const PAGE_R = [0.52, 0.96] as const;
const PAGE_Y = [0.06, 0.94] as const;

// The 3-D book: a box W by H by T for a closed one; two pages that dip to the spine for an open one.
const BOX = { w: 100, h: 140, t: 34 } as const;
const STACK = 20; // the page stack under an open spread
const BOARD = 5; // the cover board's overhang and thickness
const DIP = 10; // how far the page edges stand above the spine
const ELEV: Record<BookAngle, number> = {
  front: 0.38,
  "front-spine": 0.3,
  back: 0.38,
  "back-spine": 0.3,
  left: 0.95,
  centre: 0.95,
  right: 0.95,
};
const YAW: Record<BookAngle, number> = {
  front: Math.PI + 0.5,
  "front-spine": Math.PI - 1.15,
  back: -0.5,
  "back-spine": 1.15,
  left: -0.3,
  centre: 0.1,
  right: 0.3,
};

/** The id of a part's kind: "word-1-2" is a word, "front" the front cover. */
export function bookPartKind(id: string): BookPartKind {
  const head = id.split("-")[0];
  const kinds: readonly string[] = ["front", "back", "spine", "title", "picture", "word", "letter", "stop"];
  if (head === undefined || !kinds.includes(head)) throw new RangeError(`${id} is not a part of a book`);
  return head as BookPartKind;
}

function lineCells(line: string, n: number): { ch: string; col: number }[] {
  const chars = [...line];
  if (chars.length > BOOK_LINE_CHARS) throw new RangeError(`line ${n} is longer than ${BOOK_LINE_CHARS} characters`);
  // A full stop is the end of a line, once: a "." inside a line would be a part with no word either side of it.
  const dot = chars.indexOf(".");
  if (dot !== -1 && dot !== chars.length - 1) throw new RangeError(`line ${n}: a full stop may only end the line`);
  return chars.map((ch, col) => ({ ch, col }));
}

// ---- projection: a turn about the vertical, a tilt of the camera, then straight on to the picture ----

function turn([x, y, z]: V3, yaw: number, el: number): V3 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const x1 = c * x + s * z;
  const z1 = -s * x + c * z;
  const ce = Math.cos(el);
  const se = Math.sin(el);
  return [x1, ce * y - se * z1, se * y + ce * z1];
}

type Face = { name: "front" | "back" | "spine" | "edge" | "top"; o: V3; u: V3; v: V3; n: V3 };
const { w: BW, h: BH, t: BT } = BOX;
const FACES: readonly Face[] = [
  { name: "top", o: [0, BH, 0], u: [BW, 0, 0], v: [0, 0, BT], n: [0, 1, 0] },
  { name: "edge", o: [BW, 0, 0], u: [0, 0, BT], v: [0, BH, 0], n: [1, 0, 0] },
  { name: "spine", o: [0, 0, BT], u: [0, 0, -BT], v: [0, BH, 0], n: [-1, 0, 0] },
  { name: "front", o: [0, 0, 0], u: [BW, 0, 0], v: [0, BH, 0], n: [0, 0, -1] },
  { name: "back", o: [BW, 0, BT], u: [-BW, 0, 0], v: [0, BH, 0], n: [0, 0, 1] },
];

type Fit = { at: (p: V3) => Pt };

/** Fit the points the book fills to the picture, centred, so every angle has the same room. */
function fit(points: readonly V3[], yaw: number, el: number, centre: V3): Fit {
  const shifted = (p: V3): V3 => [p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]];
  const flat = points.map((p) => turn(shifted(p), yaw, el));
  const xs = flat.map((p) => p[0]);
  const ys = flat.map((p) => -p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min((W - 16) / (x1 - x0), (H - 12) / (y1 - y0));
  const ox = W / 2 - (k * (x0 + x1)) / 2;
  const oy = H / 2 - (k * (y0 + y1)) / 2;
  return {
    at: (p) => {
      const q = turn(shifted(p), yaw, el);
      return [ox + k * q[0], oy - k * q[1]];
    },
  };
}

const add = (a: V3, b: V3, f = 1): V3 => [a[0] + f * b[0], a[1] + f * b[1], a[2] + f * b[2]];
/** The matrix that lays a face's own flat coordinates (units along `u` and `v`, `lu` and `lv` long) on the picture. */
function matrix(at: Fit["at"], o: V3, u: V3, v: V3, lu: number, lv: number): string {
  const a = at(o);
  const b = at(add(o, u));
  const c = at(add(o, v));
  return `matrix(${(b[0] - a[0]) / lu} ${(b[1] - a[1]) / lu} ${(c[0] - a[0]) / lv} ${(c[1] - a[1]) / lv} ${a[0]} ${a[1]})`;
}
const points = (pts: readonly Pt[]) => pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
const frac = (pts: readonly Pt[]): [number, number][] => pts.map(([x, y]) => [x / W, y / H]);

function closedGeometry(angle: BookAngle) {
  const yaw = YAW[angle];
  const el = ELEV[angle];
  const corners: V3[] = [];
  for (const x of [0, BW]) for (const y of [0, BH]) for (const z of [0, BT]) corners.push([x, y, z]);
  const f = fit(corners, yaw, el, [BW / 2, BH / 2, BT / 2]);
  const visible = FACES.filter((fc) => turn(fc.n, yaw, el)[2] > 0.05);
  return { f, visible };
}

const FACE_PARTS = { front: "Front cover", back: "Back cover", spine: "Spine" } as const;

function faceOf(fc: Face, f: Fit): Pt[] {
  return [fc.o, add(fc.o, fc.u), add(add(fc.o, fc.u), fc.v), add(fc.o, fc.v)].map((p) => f.at(p));
}

// The open spread's page corners in 3-D: a flat point of the spread (as fractions of W and H) laid on the page.
const SPAN = 75;
const pageHeight = (sx: number) => (DIP * Math.max(0, Math.abs(sx - SPAN) - 3)) / 66;
const lay = (sx: number, sy: number): V3 => [sx - SPAN, pageHeight(sx), sy - 100];

function openGeometry(angle: BookAngle) {
  const yaw = YAW[angle];
  const el = ELEV[angle];
  const all: V3[] = [];
  for (const sx of [0, W]) for (const sy of [0, H]) all.push(lay(sx, sy), [sx - SPAN, -STACK - BOARD, sy - 100]);
  const f = fit(all, yaw, el, [0, 0, -50]);
  return { f, yaw, el };
}

/** A flat rectangle of the spread as the four corners of its shape in the picture (fractions of W and H). */
function spreadRect(f: Fit, x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const c: [number, number][] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  return frac(c.map(([x, y]) => f.at(lay(x * W, y * H))));
}

/** The parts of a book as `Hotspots` regions, in reading order, with their ids (`front`, `word-1-2`, `letter-1-2-3`, `stop-1`...). A closed book's parts are the ones its `angle` shows. */
export function bookParts(
  view: "closed" | "open",
  text: readonly string[] = [],
  grain: "word" | "letter" = "word",
  angle: BookAngle = view === "closed" ? "front-spine" : "centre",
): Part[] {
  if (!(view === "closed" ? CLOSED_ANGLES : OPEN_ANGLES).includes(angle))
    throw new RangeError(`${angle} is not an angle of an ${view === "closed" ? "closed" : "open"} book`);
  if (view === "closed") {
    const { f, visible } = closedGeometry(angle);
    const order = ["back", "spine", "front"] as const;
    return order.flatMap((name) => {
      const fc = visible.find((v) => v.name === name);
      if (!fc) return [];
      return [
        {
          id: name,
          label: FACE_PARTS[name],
          kind: name,
          shape: { kind: "polygon" as const, points: frac(faceOf(fc, f)) },
        },
      ];
    });
  }
  if (text.length > BOOK_MAX_LINES) throw new RangeError(`the book holds ${BOOK_MAX_LINES} lines of text`);
  const { f } = openGeometry(angle);
  const poly = (x0: number, y0: number, x1: number, y1: number) => ({
    kind: "polygon" as const,
    points: spreadRect(f, x0, y0, x1, y1),
  });
  const parts: Part[] = [
    { id: "title", label: "Title", kind: "title", shape: poly(TEXT_X, 0.12, TEXT_X + 6 * CELL, 0.24) },
    { id: "picture", label: "Picture", kind: "picture", shape: poly(0.08, 0.14, 0.44, 0.8) },
  ];
  text.forEach((line, i) => {
    const n = i + 1;
    const y0 = LINE_Y + i * LINE_GAP - 0.04;
    const y1 = y0 + 0.08;
    const cells = lineCells(line, n);
    let word: { start: number; end: number }[] = [];
    cells.forEach(({ ch, col }) => {
      if (ch === " " || ch === ".") return;
      const last = word[word.length - 1];
      if (last && last.end === col - 1) last.end = col;
      else word.push({ start: col, end: col });
    });
    word = word.filter((w) => w.end >= w.start);
    if (grain === "word")
      word.forEach((w, j) =>
        parts.push({
          id: `word-${n}-${j + 1}`,
          label: `Word ${j + 1} on line ${n}`,
          kind: "word",
          shape: poly(TEXT_X + w.start * CELL, y0, TEXT_X + (w.end + 1) * CELL, y1),
        }),
      );
    else
      word.forEach((w, j) => {
        for (let col = w.start; col <= w.end; col++)
          parts.push({
            id: `letter-${n}-${j + 1}-${col - w.start + 1}`,
            label: `Letter ${col - w.start + 1} of word ${j + 1} on line ${n}`,
            kind: "letter",
            shape: poly(TEXT_X + col * CELL, y0, TEXT_X + (col + 1) * CELL, y1),
          });
      });
    const stop = cells.find((c) => c.ch === ".");
    if (stop)
      parts.push({
        id: `stop-${n}`,
        label: `Full stop at the end of line ${n}`,
        kind: "stop",
        shape: poly(TEXT_X + stop.col * CELL, y0, TEXT_X + (stop.col + 1) * CELL, y1),
      });
  });
  return parts;
}

const X = (n: number) => n * W;
const Y = (n: number) => n * H;
const INK = "stroke-foreground";

/** The yellow pen over a part: its shape pushed out a little so it is plainly laid on, rough at the edge. */
function Marker({ part, filter }: { part: Part; filter: string }) {
  const s = part.shape;
  if (s.kind !== "polygon") return null;
  const pts = s.points.map(([x, y]): Pt => [x * W, y * H]);
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const grow = 1.6;
  const pushed = pts.map(([x, y]): Pt => {
    const d = Math.hypot(x - cx, y - cy) || 1;
    return [x + ((x - cx) / d) * grow, y + ((y - cy) / d) * grow];
  });
  // Over text the pen lets the ink through (multiply), so a marked letter stays readable; over a cover it is see-through,
  // so what is drawn there still shows: solid, a marked front cover and a marked back cover looked the same.
  const onText = part.kind === "word" || part.kind === "letter" || part.kind === "stop";
  return (
    <g data-highlight={part.id} filter={`url(#${filter})`} style={onText ? { mixBlendMode: "multiply" } : undefined}>
      <polygon
        points={points(pushed)}
        strokeWidth={2.4}
        strokeLinejoin="round"
        style={{
          fill: "var(--highlighter, #ffe600)",
          stroke: "var(--highlighter, #ffe600)",
          opacity: onText ? 0.88 : 0.55,
        }}
      />
    </g>
  );
}

function ClosedBook({ angle, id }: { angle: BookAngle; id: string }) {
  const { f, visible } = closedGeometry(angle);
  const lines = (n: number, len: number, step: number) =>
    Array.from({ length: n }, (_, i) => (
      <rect key={i} x={14} y={BH - 60 + i * step} width={len - i * 14} height={5} rx={2.5} />
    ));
  return (
    <>
      {visible.map((fc) => {
        const lu = Math.hypot(...fc.u);
        const lv = Math.hypot(...fc.v);
        const poly = points(faceOf(fc, f));
        const m = matrix(f.at, fc.o, fc.u, fc.v, lu, lv);
        const clip = `book-face-${id}-${fc.name}`;
        return (
          <g key={fc.name}>
            <clipPath id={clip}>
              <polygon points={poly} />
            </clipPath>
            <g clipPath={`url(#${clip})`}>
              <g transform={m}>
                {fc.name === "front" && (
                  <>
                    <rect width={lu} height={lv} className="fill-primary" />
                    <rect x={8} width={5} height={lv} className="fill-foreground/25" />
                    <rect x={12} y={lv - 52} width={lu - 24} height={38} rx={4} className="fill-primary-foreground" />
                    <rect x={20} y={lv - 40} width={lu - 60} height={6} rx={3} className="fill-primary/60" />
                    <rect x={20} y={lv - 30} width={lu - 80} height={5} rx={2.5} className="fill-primary/60" />
                    <circle cx={lu / 2} cy={lv / 2 - 12} r={22} className="fill-primary-foreground/60" />
                  </>
                )}
                {fc.name === "back" && (
                  <>
                    <rect width={lu} height={lv} className="fill-primary" />
                    <rect x={14} y={14} width={46} height={26} className="fill-primary-foreground" />
                    <g className="fill-primary-foreground/60">{lines(3, lu - 28, 12)}</g>
                  </>
                )}
                {fc.name === "spine" && (
                  <>
                    <rect width={lu} height={lv} className="fill-primary" />
                    <rect width={lu} height={lv} className="fill-foreground/25" />
                    <rect x={5} y={lv - 45} width={lu - 10} height={30} rx={3} className="fill-primary-foreground" />
                    <rect x={lu / 2 - 1.5} y={22} width={3} height={46} className="fill-primary-foreground/60" />
                  </>
                )}
                {(fc.name === "edge" || fc.name === "top") && (
                  <>
                    <rect width={lu} height={lv} className="fill-card" />
                    {Array.from({ length: 7 }, (_, i) =>
                      fc.name === "edge" ? (
                        <rect key={i} x={(i + 1) * 3.6} width={0.8} height={lv} className="fill-border" />
                      ) : (
                        <rect key={i} y={(i + 1) * 3.6} width={lu} height={0.8} className="fill-border" />
                      ),
                    )}
                  </>
                )}
              </g>
            </g>
            <polygon points={poly} className={`fill-none ${INK}`} strokeWidth={0.9} strokeLinejoin="round" />
          </g>
        );
      })}
    </>
  );
}

function OpenBook({
  angle,
  id,
  text,
  arrow,
}: {
  angle: BookAngle;
  id: string;
  text: readonly string[];
  arrow?: "left-to-right" | "right-to-left";
}) {
  const { f, yaw } = openGeometry(angle);
  const arrowY = Y(0.34);
  const [a0, a1] = arrow === "right-to-left" ? [X(TEXT_X + 10 * CELL), X(TEXT_X)] : [X(TEXT_X), X(TEXT_X + 10 * CELL)];
  const head = a1 > a0 ? -3 : 3;
  const near = Y(PAGE_Y[1]) - 100; // the page's near and far edges (z: larger is nearer)
  const far = Y(PAGE_Y[0]) - 100;
  const base = -STACK; // the top of the cover board
  const out = X(PAGE_R[1]) - SPAN; // the outer edge of the pages
  const gut = 3; // the gutter's half-width
  const ph = (x: number) => pageHeight(x + SPAN);
  const q = (...p: V3[]) => points(p.map((v) => f.at(v)));
  // A strip of the page stack seen from the near edge, with the page lines on it.
  const strip = (a: number, b: number) => (
    <g>
      <polygon
        points={q([a, base, near], [b, base, near], [b, ph(b), near], [a, ph(a), near])}
        className={`fill-card ${INK}`}
        strokeWidth={0.8}
      />
      {Array.from({ length: 6 }, (_, i) => {
        const k = (i + 1) / 7;
        return (
          <polyline
            key={i}
            points={q([a, base + (ph(a) - base) * k, near], [b, base + (ph(b) - base) * k, near])}
            className="fill-none stroke-border"
            strokeWidth={0.5}
          />
        );
      })}
    </g>
  );
  const end = (x: number) => (
    <polygon
      points={q([x, base, near], [x, base, far], [x, ph(x), far], [x, ph(x), near])}
      className={`fill-card ${INK}`}
      strokeWidth={0.8}
    />
  );
  const flat = (sx: number, sy: number) =>
    matrix(f.at, lay(sx, sy), add(lay(sx + 1, sy), lay(sx, sy), -1), add(lay(sx, sy + 1), lay(sx, sy), -1), 1, 1);
  const page = (side: "l" | "r") => {
    const [p0, p1] = side === "l" ? PAGE_L : PAGE_R;
    const corners: [number, number][] = [
      [X(p0), Y(PAGE_Y[0])],
      [X(p1), Y(PAGE_Y[0])],
      [X(p1), Y(PAGE_Y[1])],
      [X(p0), Y(PAGE_Y[1])],
    ];
    return {
      poly: points(corners.map(([x, y]) => f.at(lay(x, y)))),
      m: `${flat(X(p0), Y(PAGE_Y[0]))} translate(${-X(p0)} ${-Y(PAGE_Y[0])})`,
      clip: `book-page-${id}-${side}`,
      side,
    };
  };
  const board = out + BOARD;
  const bn = near + BOARD;
  const bf = far - BOARD;
  return (
    <>
      <polygon
        points={q([-board, base - BOARD, bn], [board, base - BOARD, bn], [board, base, bn], [-board, base, bn])}
        className={`fill-primary ${INK}`}
        strokeWidth={0.9}
      />
      {[-board, board].map((x) => (
        <polygon
          key={x}
          points={q([x, base - BOARD, bn], [x, base - BOARD, bf], [x, base, bf], [x, base, bn])}
          className={`fill-primary ${INK}`}
          strokeWidth={0.9}
        />
      ))}
      <polygon
        points={q([-board, base, bn], [board, base, bn], [board, base, bf], [-board, base, bf])}
        className={`fill-primary ${INK}`}
        strokeWidth={0.9}
      />
      <polygon
        points={q([-board, base, bn], [board, base, bn], [board, base, bf], [-board, base, bf])}
        className="fill-foreground/15"
      />
      <polygon
        points={q([-gut, base, near], [gut, base, near], [gut, ph(gut), near], [-gut, ph(-gut), near])}
        className="fill-card"
      />
      <polygon
        points={q([-gut, ph(-gut), near], [gut, ph(gut), near], [gut, ph(gut), far], [-gut, ph(-gut), far])}
        className="fill-card"
      />
      <polygon
        points={q([-gut, ph(-gut), near], [gut, ph(gut), near], [gut, ph(gut), far], [-gut, ph(-gut), far])}
        className="fill-foreground/30"
      />
      {strip(-out, -gut)}
      {strip(gut, out)}
      {turn([-1, 0, 0], yaw, ELEV[angle])[2] > 0 ? end(-out) : end(out)}
      {[page("l"), page("r")].map((pg) => (
        <g key={pg.side}>
          <clipPath id={pg.clip}>
            <polygon points={pg.poly} />
          </clipPath>
          <g clipPath={`url(#${pg.clip})`}>
            <g transform={pg.m}>
              <rect
                x={X(PAGE_L[0])}
                y={Y(PAGE_Y[0])}
                width={X(PAGE_R[1] - PAGE_L[0])}
                height={Y(PAGE_Y[1] - PAGE_Y[0])}
                className="fill-card"
              />
              {pg.side === "l" ? (
                <>
                  <rect
                    x={X(0.08)}
                    y={Y(0.14)}
                    width={X(0.36)}
                    height={Y(0.66)}
                    rx={1}
                    className="fill-info-subtle stroke-border"
                    strokeWidth={1}
                  />
                  <circle cx={X(0.26)} cy={Y(0.42)} r={9} className="fill-warning" />
                </>
              ) : (
                <>
                  <rect x={X(TEXT_X)} y={Y(0.14)} width={X(6 * CELL)} height={Y(0.08)} className="fill-foreground" />
                  {text.map((line, i) =>
                    lineCells(line, i + 1).map(({ ch, col }) =>
                      ch === " " ? null : (
                        <text
                          key={`${i}-${col}`}
                          x={X(TEXT_X + (col + 0.5) * CELL)}
                          y={Y(LINE_Y + i * LINE_GAP) + 2.5}
                          textAnchor="middle"
                          fontSize={7.5}
                          className="fill-foreground font-mono"
                        >
                          {ch}
                        </text>
                      ),
                    ),
                  )}
                  {arrow && (
                    <g data-arrow={arrow} className="stroke-info" strokeWidth={1.5} fill="none">
                      <line x1={a0} x2={a1} y1={arrowY} y2={arrowY} />
                      <polyline points={`${a1 + head},${arrowY - 2.5} ${a1},${arrowY} ${a1 + head},${arrowY + 2.5}`} />
                    </g>
                  )}
                </>
              )}
            </g>
          </g>
          <polygon points={pg.poly} className={`fill-none ${INK}`} strokeWidth={0.9} strokeLinejoin="round" />
        </g>
      ))}
    </>
  );
}

/** A book, closed or open, drawn in 3-D, whose parts (cover, spine, title, picture, words, letters, full stops) are tappable by id. */
export function BookScene({
  label,
  view,
  angle = view === "closed" ? "front-spine" : "centre",
  text = [],
  grain = "word",
  arrow,
  highlight,
  onChoose,
  state,
  marks,
  className,
}: BookSceneProps) {
  const id = React.useId().replace(/:/g, "");
  if (view === "closed" && (text.length > 0 || arrow))
    throw new RangeError('a closed book shows no text or arrow; use view="open"');
  const parts = bookParts(view, text, grain, angle);
  const marked = highlight === undefined ? undefined : parts.find((p) => p.id === highlight);
  if (highlight !== undefined && !marked) throw new RangeError(`there is no part ${highlight} to mark`);
  const filter = `book-pen-${id}`;
  const picture = (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
      <defs>
        <filter id={filter} x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves={2} seed={4} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale={2.6} />
        </filter>
      </defs>
      {view === "closed" ? (
        <ClosedBook angle={angle} id={id} />
      ) : (
        <OpenBook angle={angle} id={id} text={text} arrow={arrow} />
      )}
      {marked && <Marker part={marked} filter={filter} />}
    </svg>
  );
  return (
    <Hotspots
      label={label}
      regions={parts}
      onChoose={onChoose}
      state={state}
      marks={marks}
      aspect={W / H}
      className={cn("max-w-xl", className)}
    >
      {picture}
    </Hotspots>
  );
}
