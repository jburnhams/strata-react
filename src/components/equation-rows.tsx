import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { HandwritingBox } from "./handwriting-box";
import { MathText } from "./math-text";
import { statusClass, type ItemStatus } from "./rule-parts";
import { usePickPlace } from "./use-pick-place";

// Rows of number sentence tiles, shared by the equation-from-picture and part-whole fact boards. Shaped that way because:
// - Choose a row, tap tiles to fill it, "Remove last tile" to take one back; or drag a tile onto a row, and drag one
//   off the rows to take it out. (`RuleRewriteBoard`'s row is not reused: five fixed boxes, no printed tiles.)
// - A template with a printed tile fixes the row's length and those tiles; a template of blanks grows as tiles are added;
//   a template with no blank is a printed worked example and cannot be changed.
// - Where tiles are numbers, a number can also be written by hand (`HandwritingBox`); what is read goes in the row
//   as that tile would.
// - A row that has nothing entered reports `[]`, and unfilled blanks report `"_"`, which the server rejects as unfinished.

const TILE_WORD: Record<string, string> = {
  "+": "plus",
  "−": "take away",
  "=": "equals",
  "<": "is less than",
  ">": "is more than",
  "≤": "is at most",
  "≥": "is at least",
  "≠": "is not equal to",
  _: "blank",
};

/** Says a tile for a screen reader. */
export function tileWord(tile: string): string {
  return TILE_WORD[tile] ?? tile;
}

/** Props of `EquationRows`. */
export type EquationRowsProps = {
  /** One template per row: `"_"` is a blank, anything else is printed. */
  templates: readonly (readonly string[])[];
  /** The sentence in each row, printed tiles included; `[]` for an empty row. */
  values: readonly (readonly string[])[];
  tiles: readonly string[];
  onChange: (next: string[][]) => void;
  statuses?: readonly ItemStatus[];
  messages?: readonly (string | undefined)[];
  /** The most tiles a free row takes. */
  maxTiles?: number;
  /** Printed after every row, such as `["=", "12"]`; not part of what the row reports. */
  suffix?: readonly string[];
  /** Tiles printed before and after each row, row by row; not part of what the row reports. */
  frames?: readonly { prefix: readonly string[]; suffix: readonly string[] }[];
  /** Tiles are single digits: neighbours sit together as one number, and a written number is put as its digits. */
  runDigits?: boolean;
  disabled?: boolean;
  /** Offer a box to write number tiles in by hand. */
  writing?: boolean;
  className?: string;
};

const isFree = (template: readonly string[]) => template.every((t) => t === "_");
const isExample = (template: readonly string[]) => !template.includes("_");

/** The row's blanks in template order (`"_"` when unfilled), or the tiles of a free row. */
function entered(template: readonly string[], value: readonly string[]): string[] {
  if (isFree(template)) return [...value];
  return template.flatMap((t, i) => (t === "_" ? [value[i] ?? "_"] : []));
}

function sentence(template: readonly string[], tiles: readonly string[]): string[] {
  if (isFree(template)) return [...tiles];
  if (tiles.every((t) => t === "_")) return [];
  let next = 0;
  return template.map((t) => (t === "_" ? (tiles[next++] ?? "_") : t));
}

const filled = (tiles: readonly string[]) => tiles.filter((t) => t !== "_").length;

/** A tile goes in the first empty blank, or on the end of a free row. */
function withTile(template: readonly string[], mine: readonly string[], tile: string): string[] {
  if (isFree(template)) return [...mine, tile];
  const at = mine.indexOf("_");
  return mine.map((t, i) => (i === at ? tile : t));
}

/** The last filled blank is emptied, or the last tile of a free row goes. */
function withoutLast(template: readonly string[], mine: readonly string[]): string[] {
  if (isFree(template)) return mine.slice(0, -1);
  const at = mine.findLastIndex((t) => t !== "_");
  return mine.map((t, i) => (i === at ? "_" : t));
}

function boxes(template: readonly string[], value: readonly string[], max: number): { text: string; blank: boolean }[] {
  if (isFree(template)) {
    const shown = value.map((text) => ({ text, blank: true }));
    return value.length < max ? [...shown, { text: "", blank: true }] : shown;
  }
  const mine = entered(template, value);
  let next = 0;
  return template.map((t) => {
    if (t !== "_") return { text: t, blank: false };
    const tile = mine[next++]!;
    return { text: tile === "_" ? "" : tile, blank: true };
  });
}

const isDigitTile = (t: string | undefined) => !!t && /^[0-9.]$/.test(t);

/** The boxes' places, a number's digits together when they run; other boxes each alone. */
function runs(shown: readonly { text: string }[], together: boolean): number[][] {
  const out: number[][] = [];
  shown.forEach((b, k) => {
    if (together && isDigitTile(b.text) && isDigitTile(shown[k - 1]?.text)) out.at(-1)!.push(k);
    else out.push([k]);
  });
  return out;
}

function Printed({ text }: { text: string }) {
  return (
    <span
      aria-hidden
      className="flex h-12 min-w-10 items-center justify-center rounded-control bg-muted px-1 type-title"
    >
      <MathText>{String(text)}</MathText>
    </span>
  );
}

/** Number sentence rows filled from tiles. */
export function EquationRows({
  templates,
  values,
  tiles,
  onChange,
  statuses,
  messages,
  maxTiles = 9,
  suffix = [],
  frames,
  runDigits = false,
  disabled = false,
  writing = false,
  className,
}: EquationRowsProps) {
  const [pad, setPad] = React.useState(false);
  const numbers = tiles.filter((t) => /^\d+$/.test(t));
  const first = Math.max(
    0,
    templates.findIndex((t) => !isExample(t)),
  );
  const [active, setActive] = React.useState(first);
  const template = templates[active] ?? [];
  const mine = entered(template, values[active] ?? []);
  const room = isFree(template) ? maxTiles : template.filter((t) => t === "_").length;
  const set = (tileRow: string[]) =>
    onChange(templates.map((_, i) => (i === active ? sentence(template, tileRow) : [...(values[i] ?? [])])));
  const change = (i: number, tileRow: string[]) =>
    onChange(templates.map((t, k) => (k === i ? sentence(t, tileRow) : [...(values[k] ?? [])])));
  // Sources are `tile:<text>` in the tray and `at:<row>:<box>` in a row.
  const drag = usePickPlace({
    locked: disabled,
    onDrop: (source, target) => {
      const i = Number(target);
      const row = templates[i];
      if (!source.startsWith("tile:") || !row || isExample(row)) return;
      const now = entered(row, values[i] ?? []);
      setActive(i);
      if (filled(now) < (isFree(row) ? maxTiles : row.filter((t) => t === "_").length))
        change(i, withTile(row, now, source.slice(5)));
    },
    onMiss: (source) => {
      const [kind, i, k] = source.split(":");
      const row = templates[Number(i)];
      if (kind !== "at" || !row) return;
      const now = entered(row, values[Number(i)] ?? []);
      // A box of a template row is counted among its blanks only.
      const at = isFree(row) ? Number(k) : row.slice(0, Number(k)).filter((t) => t === "_").length;
      change(Number(i), isFree(row) ? now.filter((_, j) => j !== at) : now.map((t, j) => (j === at ? "_" : t)));
    },
  });

  return (
    <div className={cn("flex w-full flex-col items-center gap-3", className)}>
      <ol aria-label="Number sentences" className="flex w-full flex-col items-center gap-2">
        {templates.map((t, i) => {
          const value = values[i] ?? [];
          const status = statuses?.[i];
          const message = messages?.[i];
          const shown = isExample(t) ? t.map((text) => ({ text, blank: false })) : boxes(t, value, maxTiles);
          const before = frames?.[i]?.prefix ?? [];
          const after = frames?.[i]?.suffix ?? suffix;
          const words = [
            ...before.map(tileWord),
            ...shown.map((b) => (b.text ? tileWord(b.text) : "blank")),
            ...after.map(tileWord),
          ].join(" ");
          return (
            <li key={i} ref={drag.target(String(i)).ref} className="flex max-w-full flex-col items-center gap-1">
              <AriaButton
                isDisabled={disabled || isExample(t)}
                aria-pressed={active === i && !isExample(t)}
                aria-label={`${isExample(t) ? "Example" : `Sentence ${i + 1}`}: ${words}${status ? `, ${status}` : ""}`}
                onClick={() => !drag.dragged() && setActive(i)}
                className={cn(
                  "flex min-h-12 max-w-full flex-wrap justify-center gap-1 rounded-surface border border-border p-2",
                  active === i && !disabled && !isExample(t) && "ring-2 ring-primary",
                  statusClass(status),
                )}
              >
                {before.map((text, k) => (
                  <Printed key={`p${k}`} text={text} />
                ))}
                {runs(shown, runDigits).map((run) => {
                  const drawn = run.map((k) => {
                    const b = shown[k]!;
                    return (
                      <span
                        key={k}
                        aria-hidden
                        onPointerDownCapture={b.blank && b.text ? drag.source(`at:${i}:${k}`).onPointerDown : undefined}
                        className={cn(
                          b.blank && b.text && "touch-none",
                          "flex h-12 min-w-10 items-center justify-center rounded-control px-1 type-title tabular-nums",
                          b.blank ? "border-2 border-dashed border-foreground" : "bg-muted",
                        )}
                      >
                        <MathText>{String(b.text)}</MathText>
                      </span>
                    );
                  });
                  // A number's digits stay on one line.
                  return run.length === 1 ? (
                    drawn
                  ) : (
                    <span key={`n${run[0]}`} className="flex">
                      {drawn}
                    </span>
                  );
                })}
                {after.map((text, k) => (
                  <Printed key={`s${k}`} text={text} />
                ))}
              </AriaButton>
              {message ? <p className="type-body-sm text-center">{message}</p> : null}
            </li>
          );
        })}
      </ol>
      <div role="group" aria-label="Tiles" className="flex flex-wrap justify-center gap-2">
        {tiles.map((tile) => (
          <span key={tile} onPointerDownCapture={drag.source(`tile:${tile}`).onPointerDown} className="flex touch-none">
            <Button
              variant="outline"
              aria-label={`Tile ${tileWord(tile)}`}
              className="h-12 min-w-12 type-title [&_svg]:size-5"
              disabled={disabled || isExample(template) || filled(mine) >= room}
              onPress={() => !drag.dragged() && set(withTile(template, mine, tile))}
            >
              <MathText>{String(tile)}</MathText>
            </Button>
          </span>
        ))}
        <Button
          variant="outline"
          className="h-12"
          disabled={disabled || filled(mine) === 0}
          onPress={() => set(withoutLast(template, mine))}
        >
          Remove last tile
        </Button>
        {writing && numbers.length > 0 ? (
          <Button variant="ghost" className="h-12" aria-expanded={pad} disabled={disabled} onPress={() => setPad(!pad)}>
            Write a number
          </Button>
        ) : null}
      </div>
      {writing && pad ? (
        <HandwritingBox
          kind="numbers"
          label="Write a number"
          disabled={disabled || isExample(template) || filled(mine) >= room}
          accepts={(text) => (runDigits ? /^\d{1,6}$/.test(text) : numbers.includes(text))}
          onUse={(text) =>
            set(
              runDigits
                ? [...text].reduce((row, d) => withTile(template, row, d), mine)
                : withTile(template, mine, text),
            )
          }
        />
      ) : null}
    </div>
  );
}
