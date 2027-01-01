import { isFinal } from "../lib/verdict";
import { BoardPrompt } from "./board-prompt";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import type { CanvasEvent } from "../lib/canvas-events";
import type { SceneData } from "../lib/scene";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { DragGhost } from "./drag-ghost";
import { tileWord } from "./equation-rows";
import type { ExerciseVerdict } from "./exercise-board";
import { HandwritingBox } from "./handwriting-box";
import { MathText } from "./math-text";
import { PenCanvas, type PenCanvasStimulus } from "./pen-canvas";
import { PictureScene } from "./picture-scene";
import { CheckRow, DigitBox, statusClass, useBoardValue, type ItemStatus } from "./rule-parts";
import { usePickPlace } from "./use-pick-place";

// Number sentences and rules with ×, ÷, brackets and remainders (`strata.maths.equation_from_picture@1`, mode
// `times`, MEP `times-divide-composer`). Shaped that way because:
// - Digits are tapped one at a time and run together into one number, so any number to 1000 is made from ten tiles.
// - A line has no fixed length and there are spare lines, so neither says how many groups or terms there are.
// - Sign lines print their numbers and take tiles only in the gaps the server offers: one in a gap asked for, up to two
//   in an optional one (brackets), which may stay empty.
// - A table's columns are the learner's own, with one to spare; colouring comes first on a pen sheet, and its events
//   go back with the lines.
// - It reports and never judges: many sentences can be right.

/** `strata.maths.equation_from_picture@1` stimulus of a `times` sheet. */
export type TimesStimulus = {
  kind: "equation_from_picture";
  mode: "times";
  task: "picture" | "story" | "signs" | "open" | "rule" | "table";
  instruction: string;
  tiles: readonly string[];
  /** A `template`'s `"?"` takes one tile, `"_"` up to two and `"#"` a typed number; a `stem` is printed before the line
   * and is not part of the response. */
  slots: readonly { template?: readonly string[]; picture?: number; stem?: readonly string[] }[];
  gap_tiles?: readonly string[];
  scene?: SceneData;
  text?: string;
  table?: { rows: readonly string[]; printed: readonly Readonly<Record<string, number>>[]; own: number };
  colour_first?: { canvas: PenCanvasStimulus; rows: readonly (readonly string[])[] };
};

/** The response `check()` reads. */
export type TimesResponse = {
  lines?: string[][];
  columns?: Record<string, number | null>[];
  events?: CanvasEvent[];
};

export type TimesComposerProps = {
  stimulus: TimesStimulus;
  value?: TimesResponse;
  onChange?: (next: TimesResponse) => void;
  onSubmit?: (response: TimesResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const MAX_TOKENS = 41;
const isDigit = (t: string) => /^\d$/.test(t);
const isNumber = (t: string | undefined) => !!t && /^\d+$/.test(t);

/** A tile on the end of a line: a digit joins the number before it (up to six digits). */
export function withToken(line: readonly string[], tile: string): string[] {
  const last = line.at(-1);
  if (isDigit(tile) && isNumber(last) && last!.length < 6) return [...line.slice(0, -1), last! + tile];
  return [...line, tile];
}

/** A line without its last tile or digit. */
export function withoutToken(line: readonly string[]): string[] {
  const last = line.at(-1);
  if (isNumber(last) && last!.length > 1) return [...line.slice(0, -1), last!.slice(0, -1)];
  return line.slice(0, -1);
}

const isGap = (t: string) => t === "?" || t === "_" || t === "#";

/** The part of a slot's template that the response fills: the server's template covers the printed stem too. */
function templateOf(slot: TimesStimulus["slots"][number] | undefined) {
  const t = slot?.template;
  const stem = slot?.stem ?? [];
  const rest = t && stem.every((x, i) => t[i] === x) ? t.slice(stem.length) : t;
  return rest?.length ? rest : undefined;
}

const SHAPES: Record<string, string> = {
  "□": "square",
  "■": "black square",
  "△": "triangle",
  "▲": "black triangle",
  "○": "circle",
  "●": "black circle",
  "◇": "diamond",
  "◆": "black diamond",
  "☆": "star",
  "★": "black star",
  "♥": "heart",
  "♡": "white heart",
};

const name = (t: string) =>
  t === "rem" || t === "r"
    ? "remainder"
    : t === "("
      ? "open bracket"
      : t === ")"
        ? "close bracket"
        : t === "×"
          ? "times"
          : t === "÷"
            ? "divided by"
            : (SHAPES[t] ?? tileWord(t));

/**
 * Which tiles sit in each gap of a written line, or all empty when it is not this template's. The whole line must fit, so
 * a gap never takes a sign or number the sheet prints.
 */
function gapsOf(template: readonly string[], line: readonly string[], tiles: readonly string[]): string[][] {
  const fit = (n: number, at: number): string[][] | null => {
    const want = template[n];
    if (want === undefined) return at === line.length ? [] : null;
    if (!isGap(want)) return line[at] === want ? fit(n + 1, at + 1) : null;
    // One tile first, then none, then two.
    for (const size of want === "_" ? [1, 0, 2] : [1, 0]) {
      const held = line.slice(at, at + size);
      if (held.length < size || !held.every((t) => (want === "#" ? isNumber(t) : tiles.includes(t)))) continue;
      const rest = fit(n + 1, at + size);
      if (rest) return [held, ...rest];
    }
    return null;
  };
  return fit(0, 0) ?? template.filter(isGap).map(() => []);
}

function sentenceOf(template: readonly string[], gaps: readonly (readonly string[])[]): string[] {
  if (gaps.every((g) => !g.length)) return [];
  let next = 0;
  return template.flatMap((t) => (isGap(t) ? [...gaps[next++]!] : [t]));
}

function Tile({ tile }: { tile: string }) {
  return tile === "rem" || tile === "r" ? <span>{tile}</span> : <MathText>{tile}</MathText>;
}

type Lines = {
  s: TimesStimulus;
  lines: string[][];
  onLines: (next: string[][]) => void;
  statuses?: readonly ItemStatus[];
  messages?: readonly (string | undefined)[];
  off: boolean;
};

function Sentences({ s, lines, onLines, statuses, messages, off }: Lines) {
  // The line, and on a sign line the gap, that tiles go to.
  const [active, setActive] = React.useState<[number, number]>(() => [
    0,
    Math.max(
      0,
      (templateOf(s.slots[0])?.filter(isGap) ?? []).findIndex((x) => x !== "#"),
    ),
  ]);
  const [pad, setPad] = React.useState(false);
  const [kept, setKept] = React.useState<Record<number, string[][]>>({});
  const template = (i: number) => templateOf(s.slots[i]);
  const gaps = (i: number) => {
    const t = template(i)!;
    const held = kept[i];
    return held && sentenceOf(t, held).join(" ") === (lines[i] ?? []).join(" ")
      ? held
      : gapsOf(t, lines[i] ?? [], s.tiles);
  };
  const writeGaps = (i: number, next: string[][]) => {
    setKept({ ...kept, [i]: next });
    onLines(s.slots.map((_, k) => (k === i ? sentenceOf(template(i)!, next) : (lines[k] ?? []))));
  };
  const write = (i: number, next: string[]) => onLines(s.slots.map((_, k) => (k === i ? next : (lines[k] ?? []))));
  const put = (i: number, gap: number, tile: string) => {
    const t = template(i);
    const asked = t?.filter(isGap)[gap];
    // A number box is typed in; tiles do not go there.
    if (asked === "#") return;
    setActive([i, gap]);
    if (!t) {
      if ((lines[i] ?? []).length < MAX_TOKENS) write(i, withToken(lines[i] ?? [], tile));
      return;
    }
    const now = gaps(i);
    const room = asked === "?" ? 1 : 2;
    const next = now.map((g, k) =>
      k === gap ? (g.length < room ? [...g, tile] : [...g.slice(0, room - 1), tile]) : g,
    );
    writeGaps(i, next);
  };
  const drag = usePickPlace({
    locked: off,
    onDrop: (tile, target) => {
      const [i, gap] = target.split(":").map(Number);
      put(i!, gap!, tile);
    },
  });
  const [i, gap] = active;
  const rowName = (k: number) => {
    const p = s.slots[k]?.picture;
    return p === undefined ? `Sentence ${k + 1}` : `Sentence ${k + 1}, ${s.colour_first ? "row" : "picture"} ${p + 1}`;
  };
  const words = (line: readonly string[]) => (line.length ? line.map(name).join(" ") : "empty");
  const box = "flex min-h-12 min-w-10 items-center justify-center rounded-control px-1 type-title tabular-nums";
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <ol aria-label="Number sentences" className="flex w-full flex-col items-center gap-2">
        {s.slots.map((slot, k) => {
          const line = lines[k] ?? [];
          const stem = slot.stem ?? [];
          const shape = templateOf(slot);
          let g = 0;
          return (
            <li key={k} className="flex max-w-full flex-col items-center gap-1">
              {slot.picture !== undefined && <span className="type-caption">{rowName(k)}</span>}
              <div
                role="group"
                aria-label={`${rowName(k)}: ${words([...stem, ...line])}${statuses?.[k] ? `, ${statuses[k]}` : ""}`}
                className={cn(
                  "flex max-w-full flex-wrap items-center justify-center gap-1 rounded-surface border border-border p-2",
                  !off && i === k && "ring-2 ring-primary",
                  statusClass(statuses?.[k]),
                )}
              >
                {stem.map((t, n) => (
                  <span key={`s${n}`} className={cn(box, "bg-muted")}>
                    <Tile tile={t} />
                  </span>
                ))}
                {shape ? (
                  shape.map((t, n) => {
                    if (!isGap(t))
                      return (
                        <span key={n} className={cn(box, "bg-muted")}>
                          <Tile tile={t} />
                        </span>
                      );
                    const at = g++;
                    const held = gaps(k)[at] ?? [];
                    if (t === "#")
                      return (
                        <DigitBox
                          key={n}
                          label={`${rowName(k)}, number`}
                          digits={6}
                          value={held[0] === undefined ? null : Number(held[0])}
                          disabled={off}
                          onValue={(v) =>
                            writeGaps(
                              k,
                              gaps(k).map((x, m) => (m === at ? (v === null ? [] : [String(v)]) : x)),
                            )
                          }
                          className="w-24"
                        />
                      );
                    const target = drag.target(`${k}:${at}`);
                    return (
                      <span key={n} ref={target.ref} className="flex">
                        <AriaButton
                          aria-label={`${rowName(k)}, gap ${at + 1}: ${held.map(name).join(" ") || "empty"}`}
                          aria-pressed={!off && i === k && gap === at}
                          isDisabled={off}
                          onPress={() => {
                            if (drag.held) return target.onClick();
                            setActive([k, at]);
                            if (i === k && gap === at && held.length)
                              writeGaps(
                                k,
                                gaps(k).map((x, m) => (m === at ? x.slice(0, -1) : x)),
                              );
                          }}
                          className={cn(
                            box,
                            "cursor-pointer border-2 border-dashed aria-pressed:border-primary",
                            t === "_" ? "min-w-6 border-border" : "border-foreground",
                          )}
                        >
                          {held.map((x, m) => (
                            <Tile key={m} tile={x} />
                          ))}
                        </AriaButton>
                      </span>
                    );
                  })
                ) : (
                  <span ref={drag.target(`${k}:0`).ref} className="flex">
                    <AriaButton
                      aria-label={`Write on ${rowName(k).toLowerCase()}`}
                      aria-pressed={!off && i === k}
                      isDisabled={off}
                      onPress={() => (drag.held ? drag.target(`${k}:0`).onClick() : setActive([k, 0]))}
                      className={cn(
                        "flex min-h-12 cursor-pointer flex-wrap items-center gap-1",
                        stem.length ? "min-w-40 justify-start" : "min-w-60 justify-center",
                      )}
                    >
                      {line.map((t, n) => (
                        <span key={n} className={cn(box, "bg-muted")}>
                          <Tile tile={t} />
                        </span>
                      ))}
                    </AriaButton>
                  </span>
                )}
              </div>
              {messages?.[k] ? <p className="type-body-sm text-center">{messages[k]}</p> : null}
            </li>
          );
        })}
      </ol>
      {!off && (
        <>
          <div role="group" aria-label="Tiles" className="flex flex-wrap justify-center gap-2">
            {s.tiles.map((tile) => (
              <span key={tile} onPointerDownCapture={drag.source(tile).onPointerDown} className="flex touch-none">
                <Button
                  variant="outline"
                  aria-label={`Tile ${name(tile)}`}
                  className="h-(--control-h-touch) min-w-12 type-title [&_svg]:size-5"
                  onPress={() => !drag.dragged() && put(i, gap, tile)}
                >
                  <Tile tile={tile} />
                </Button>
              </span>
            ))}
            <Button
              variant="outline"
              className="h-(--control-h-touch)"
              disabled={!(lines[i] ?? []).length}
              onPress={() =>
                template(i)
                  ? writeGaps(
                      i,
                      gaps(i).map((g, m) => (m === gap ? g.slice(0, -1) : g)),
                    )
                  : write(i, withoutToken(lines[i] ?? []))
              }
            >
              Remove last tile
            </Button>
            {s.tiles.some(isDigit) && (
              <Button
                variant="ghost"
                className="h-(--control-h-touch)"
                aria-expanded={pad}
                onPress={() => setPad(!pad)}
              >
                Write a number
              </Button>
            )}
          </div>
          {pad && (
            <HandwritingBox
              kind="numbers"
              label="Write a number"
              accepts={(t) => /^\d{1,6}$/.test(t) && !template(i)}
              onUse={(t) => write(i, [...(lines[i] ?? []), t])}
            />
          )}
        </>
      )}
      <DragGhost drag={drag.drag}>
        {(t) => (
          <span className="type-title">
            <Tile tile={t} />
          </span>
        )}
      </DragGhost>
    </div>
  );
}

function Columns({
  table,
  columns,
  onColumns,
  statuses,
  messages,
  off,
}: {
  table: NonNullable<TimesStimulus["table"]>;
  columns: Record<string, number | null>[];
  onColumns: (next: Record<string, number | null>[]) => void;
  statuses?: readonly ItemStatus[];
  messages?: readonly (string | undefined)[];
  off: boolean;
}) {
  const [added, setAdded] = React.useState(0);
  const count = Math.min(12, Math.max(table.own, columns.length) + added);
  const blank = () => Object.fromEntries(table.rows.map((r) => [r, null]));
  const column = (i: number) => ({ ...blank(), ...columns[i] });
  return (
    <div className="grid justify-items-center gap-2">
      <div className="max-w-full overflow-x-auto">
        <table className="border-collapse">
          <tbody>
            {table.rows.map((row) => (
              <tr key={row}>
                <th scope="row" className="border border-border px-3 type-title">
                  <Tile tile={row} />
                </th>
                {table.printed.map((c, i) => (
                  <td key={`p${i}`} className="border border-border bg-muted px-3 text-center type-title tabular-nums">
                    {c[row]}
                  </td>
                ))}
                {Array.from({ length: count }, (_, i) => (
                  <td key={i} className={cn("border border-border p-1", statusClass(statuses?.[i]))}>
                    <DigitBox
                      digits={6}
                      className={(column(i)[row] ?? 0) > 9999 ? "w-24" : undefined}
                      label={`Column ${i + 1}, ${row}`}
                      value={column(i)[row]}
                      disabled={off}
                      onValue={(n) =>
                        onColumns(
                          Array.from({ length: Math.max(columns.length, i + 1) }, (_, k) =>
                            k === i ? { ...column(k), [row]: n } : column(k),
                          ),
                        )
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {messages?.map((m, i) => (m ? <p key={i} className="type-body-sm">{`Column ${i + 1}: ${m}`}</p> : null))}
      {!off && count < 12 && (
        <Button variant="outline" onPress={() => setAdded(added + 1)}>
          Add a column
        </Button>
      )}
    </div>
  );
}

/** A sheet of number sentences with × ÷ brackets and remainders, sign gaps, rules or a table of your own. */
export function TimesComposer({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label,
  className,
}: TimesComposerProps) {
  const [response, set] = useBoardValue<TimesResponse>(
    value,
    () => (s.task === "table" ? { columns: [] } : { lines: s.slots.map(() => []) }),
    onChange,
  );
  const off = disabled || isFinal(verdict);
  const lines = s.slots.map((_, i) => response.lines?.[i] ?? []);
  const statuses = verdict?.item_statuses;
  const messages = verdict?.item_messages;
  return (
    <div role="group" aria-label={label ?? s.instruction} className={cn("flex w-full flex-col gap-4", className)}>
      <BoardPrompt text={s.instruction} speaker="none" small />
      {s.text && <p className="type-body-sm">{s.text}</p>}
      {s.scene && <PictureScene scene={s.scene} alt={s.text ?? "The picture"} disabled />}
      {s.colour_first && (
        <PenCanvas
          stimulus={s.colour_first.canvas}
          value={response.events ? { kind: "canvas", version: 1, events: response.events, submittedAt: 0 } : undefined}
          onChange={(c) => set({ ...response, lines, events: c.events })}
          disabled={off}
          label="Picture to colour"
        />
      )}
      {s.table ? (
        <Columns
          table={s.table}
          columns={response.columns ?? []}
          onColumns={(columns) => set({ columns })}
          statuses={statuses}
          messages={messages}
          off={off}
        />
      ) : (
        <Sentences
          s={s}
          lines={lines}
          onLines={(next) => set({ ...response, lines: next })}
          statuses={statuses}
          messages={messages}
          off={off}
        />
      )}
      <CheckRow
        value={s.table ? response : { ...response, lines, ...(s.colour_first && { events: response.events ?? [] }) }}
        onSubmit={onSubmit}
        disabled={off}
      />
    </div>
  );
}
