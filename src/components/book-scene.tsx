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
// - `highlight` rings one part (the question's own finger: "this one"), and `arrow` draws a way along the first line, left
//   to right or right to left, for "which way do we read": a drawing the round can show or ask about. Both are marks drawn
//   as outline and arrowhead, not colour alone.
// - Theme roles only, light and dark; the picture and title are blocks (a box and bars), never real artwork.

/** Characters one line of the open book holds (letters, spaces and a full stop). */
export const BOOK_LINE_CHARS = 10;
/** Lines of text the open book holds. */
export const BOOK_MAX_LINES = 5;

/** What a part of the book is: the cover, the back, the spine, the title, the picture, a word, a letter or a full stop. */
export type BookPartKind = "front" | "back" | "spine" | "title" | "picture" | "word" | "letter" | "stop";

/** Props of `BookScene`. */
export type BookSceneProps = {
  /** Names the picture and the question, for example "Find the front of the book". Required. */
  label: string;
  /** A closed book (front cover, back cover, spine) or an open double page. */
  view: "closed" | "open";
  /** Invented lines of text on the right-hand page, up to `BOOK_MAX_LINES` of `BOOK_LINE_CHARS` characters; a line may end in one "." and has no other. Open view only. */
  text?: readonly string[];
  /** What the text is cut into to tap: words (default) or single letters. */
  grain?: "word" | "letter";
  /** Draw the way the words go along the first line (open view only). */
  arrow?: "left-to-right" | "right-to-left";
  /** A part to ring, by id (`bookParts` lists them). */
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

const W = 150;
const H = 100;
// The text block on the right-hand page: its left edge, the width of one character, the first line's middle, the gap.
const TEXT_X = 0.56;
const CELL = 0.036;
const LINE_Y = 0.46;
const LINE_GAP = 0.1;

const rect = (x0: number, y0: number, x1: number, y1: number) => ({ kind: "rect" as const, x0, y0, x1, y1 });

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

/** The parts of a book as `Hotspots` regions, in reading order, with their ids (`front`, `word-1-2`, `letter-1-2-3`, `stop-1`...). */
export function bookParts(
  view: "closed" | "open",
  text: readonly string[] = [],
  grain: "word" | "letter" = "word",
): Part[] {
  if (view === "closed")
    return [
      { id: "back", label: "Back cover", kind: "back", shape: rect(0.78, 0.08, 0.86, 0.9) },
      { id: "spine", label: "Spine", kind: "spine", shape: rect(0.1, 0.12, 0.16, 0.94) },
      { id: "front", label: "Front cover", kind: "front", shape: rect(0.16, 0.12, 0.78, 0.94) },
    ];
  if (text.length > BOOK_MAX_LINES) throw new RangeError(`the book holds ${BOOK_MAX_LINES} lines of text`);
  const parts: Part[] = [
    { id: "title", label: "Title", kind: "title", shape: rect(TEXT_X, 0.12, TEXT_X + 6 * CELL, 0.24) },
    { id: "picture", label: "Picture", kind: "picture", shape: rect(0.08, 0.14, 0.44, 0.8) },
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
          shape: rect(TEXT_X + w.start * CELL, y0, TEXT_X + (w.end + 1) * CELL, y1),
        }),
      );
    else
      word.forEach((w, j) => {
        for (let col = w.start; col <= w.end; col++)
          parts.push({
            id: `letter-${n}-${j + 1}-${col - w.start + 1}`,
            label: `Letter ${col - w.start + 1} of word ${j + 1} on line ${n}`,
            kind: "letter",
            shape: rect(TEXT_X + col * CELL, y0, TEXT_X + (col + 1) * CELL, y1),
          });
      });
    const stop = cells.find((c) => c.ch === ".");
    if (stop)
      parts.push({
        id: `stop-${n}`,
        label: `Full stop at the end of line ${n}`,
        kind: "stop",
        shape: rect(TEXT_X + stop.col * CELL, y0, TEXT_X + (stop.col + 1) * CELL, y1),
      });
  });
  return parts;
}

const X = (n: number) => n * W;
const Y = (n: number) => n * H;

function Ring({ part }: { part: Part }) {
  const s = part.shape;
  if (s.kind !== "rect") return null;
  return (
    <rect
      data-highlight={part.id}
      x={X(s.x0) - 1}
      y={Y(s.y0) - 1}
      width={X(s.x1 - s.x0) + 2}
      height={Y(s.y1 - s.y0) + 2}
      rx={2}
      strokeDasharray="3 2"
      strokeWidth={1.5}
      className="fill-none stroke-primary"
    />
  );
}

/** A book, closed or open, whose parts (cover, spine, title, picture, words, letters, full stops) are tappable by id. */
export function BookScene({
  label,
  view,
  text = [],
  grain = "word",
  arrow,
  highlight,
  onChoose,
  state,
  marks,
  className,
}: BookSceneProps) {
  if (view === "closed" && (text.length > 0 || arrow))
    throw new RangeError('a closed book shows no text or arrow; use view="open"');
  const parts = bookParts(view, text, grain);
  const ringed = highlight === undefined ? undefined : parts.find((p) => p.id === highlight);
  if (highlight !== undefined && !ringed) throw new RangeError(`there is no part ${highlight} to ring`);
  const arrowY = Y(0.34);
  const [a0, a1] = arrow === "right-to-left" ? [X(TEXT_X + 10 * CELL), X(TEXT_X)] : [X(TEXT_X), X(TEXT_X + 10 * CELL)];
  const head = a1 > a0 ? -3 : 3;
  const picture = (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
      {view === "closed" ? (
        <>
          <rect
            x={X(0.24)}
            y={Y(0.08)}
            width={X(0.62)}
            height={Y(0.82)}
            className="fill-muted stroke-foreground"
            strokeWidth={1}
          />
          <rect
            x={X(0.16)}
            y={Y(0.12)}
            width={X(0.62)}
            height={Y(0.82)}
            className="fill-primary stroke-foreground"
            strokeWidth={1}
          />
          <rect x={X(0.1)} y={Y(0.12)} width={X(0.06)} height={Y(0.82)} className="fill-foreground" />
          <rect x={X(0.24)} y={Y(0.26)} width={X(0.46)} height={Y(0.14)} rx={1} className="fill-primary-foreground" />
          <rect x={X(0.3)} y={Y(0.5)} width={X(0.34)} height={Y(0.3)} rx={1} className="fill-primary-foreground/60" />
        </>
      ) : (
        <>
          <rect
            x={X(0.04)}
            y={Y(0.06)}
            width={X(0.44)}
            height={Y(0.88)}
            className="fill-card stroke-foreground"
            strokeWidth={1}
          />
          <rect
            x={X(0.52)}
            y={Y(0.06)}
            width={X(0.44)}
            height={Y(0.88)}
            className="fill-card stroke-foreground"
            strokeWidth={1}
          />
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
      {ringed && <Ring part={ringed} />}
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
