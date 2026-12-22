import * as React from "react";
import { format } from "../lib/format";
import { Button } from "./button";
import { Tiles, TileTarget, useSteps } from "./gesture";
import { DigitBox } from "./rule-parts";
import { usePickPlace } from "./use-pick-place";
import { WriteNumber } from "./write-number";

// The take-away (or adding) chains of `CombinationsBoard`. A row shows only its start and first sign, and boxes are
// added one step at a time, so how long a chain is never shows. After a wrong check each row is walked through with the
// learner's own numbers ("8 take away 2 is 6"); nothing of the answer is known here.

/** One chain's start and first sign. */
export type ChainRow = { start: number; sign: string };

const MINUS = "\u2212";
type Boxes = { steps: string[]; end: string };

function toBoxes(tokens: readonly string[] | undefined, down: boolean): Boxes {
  const t = tokens ?? [];
  const equals = down ? t.lastIndexOf("=") : t.length;
  const steps: string[] = [];
  for (let i = 2; i < (equals < 0 ? t.length : equals); i += 2) steps.push(t[i]!);
  return { steps: steps.length ? steps : [""], end: down && equals >= 0 ? (t[equals + 1] ?? "") : "" };
}

function toTokens(row: ChainRow, b: Boxes, down: boolean): string[] {
  if (b.steps.every((s) => s === "") && b.end === "" && b.steps.length === 1) return [];
  const sign = down ? MINUS : "+";
  return [
    String(row.start),
    down ? MINUS : "=",
    ...b.steps.flatMap((s, i) => (i ? [sign, s] : [s])),
    ...(down ? ["=", b.end] : []),
  ];
}

const count = (text: string) => (text === "" ? null : Number(text));
const text = (n: number | null) => (n === null ? "" : String(n));

/** What the learner's own steps come to, one at a time. */
function Walk({ row, boxes, down }: { row: ChainRow; boxes: Boxes; down: boolean }) {
  const filled = boxes.steps.filter((s) => s !== "").map(Number);
  const shown = useSteps(filled.length, 700, filled.join(" "));
  let total = down ? row.start : 0;
  const said = filled.slice(0, shown).map((n) => {
    const before = total;
    total += down ? -n : n;
    return `${format.integer(before)} ${down ? "take away" : "add"} ${format.integer(n)} is ${format.integer(total)}`;
  });
  if (!said.length) return null;
  return (
    <ol aria-label={`Your steps from ${row.start}`} data-walk className="flex flex-wrap justify-center gap-2">
      {said.map((line, i) => (
        <li key={i} className="enter-moment rounded-control bg-info-subtle px-2 type-body-sm">
          {line}
        </li>
      ))}
    </ol>
  );
}

/** Props of `ChainRows`. */
export type ChainRowsProps = {
  rows: readonly ChainRow[];
  down: boolean;
  chains: readonly (readonly string[])[];
  onChains: (next: string[][]) => void;
  disabled: boolean;
  wrong: boolean;
};

/** The chains of a question, built a box at a time. */
export function ChainRows({ rows, down, chains, onChains, disabled, wrong }: ChainRowsProps) {
  const [chosen, setChosen] = React.useState<{ row: number; at: number | "end" } | null>(null);
  const boxes = rows.map((_, i) => toBoxes(chains[i], down));
  const put = (r: number, next: Boxes) =>
    onChains(rows.map((row, i) => toTokens(row, i === r ? next : boxes[i]!, down)));
  const set = (r: number, at: number | "end", value: string) => {
    const b = boxes[r]!;
    put(r, at === "end" ? { ...b, end: value } : { ...b, steps: b.steps.map((s, i) => (i === at ? value : s)) });
  };
  const pp = usePickPlace({
    locked: disabled,
    onDrop: (tile, target) => {
      const [r, at] = target.split(":") as [string, string];
      setChosen({ row: Number(r), at: at === "end" ? "end" : Number(at) });
      set(Number(r), at === "end" ? "end" : Number(at), tile);
    },
  });
  // Tiles past twelve are typed or written.
  const tiles = Array.from({ length: Math.min(12, Math.max(10, ...rows.map((r) => r.start))) + 1 }, (_, i) =>
    String(i),
  );
  const box = (r: number, at: number | "end", label: string) => (
    <TileTarget id={`${r}:${at}`} pp={pp}>
      <span onFocusCapture={() => setChosen({ row: r, at })}>
        <DigitBox
          label={label}
          value={count(at === "end" ? boxes[r]!.end : boxes[r]!.steps[at]!)}
          disabled={disabled}
          onValue={(n) => set(r, at, text(n))}
        />
      </span>
    </TileTarget>
  );
  const into =
    chosen && (chosen.at === "end" || chosen.at < boxes[chosen.row]!.steps.length)
      ? `the ${chosen.at === "end" ? "number left" : `step ${chosen.at + 1}`} from ${rows[chosen.row]!.start}`
      : null;

  return (
    <div className="grid w-full justify-items-center gap-4">
      {rows.map((row, r) => (
        <div key={r} role="group" aria-label={`From ${row.start}`} className="grid justify-items-center gap-2">
          <div className="flex flex-wrap items-center justify-center gap-2 type-title tabular-nums">
            <span>{row.start}</span>
            <span>{row.sign}</span>
            {boxes[r]!.steps.map((_, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span>{down ? MINUS : "+"}</span>}
                <span className="enter-moment">{box(r, i, `Step ${i + 1} from ${row.start}`)}</span>
              </React.Fragment>
            ))}
            {down && (
              <>
                <span>=</span>
                {box(r, "end", `Left over from ${row.start}`)}
              </>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              aria-label={`Another step from ${row.start}`}
              disabled={disabled || boxes[r]!.steps.length >= 60}
              onPress={() => put(r, { ...boxes[r]!, steps: [...boxes[r]!.steps, ""] })}
            >
              Another step
            </Button>
            <Button
              variant="ghost"
              aria-label={`Take back a step from ${row.start}`}
              disabled={disabled || boxes[r]!.steps.length < 2}
              onPress={() => put(r, { ...boxes[r]!, steps: boxes[r]!.steps.slice(0, -1) })}
            >
              Take back a step
            </Button>
          </div>
          {wrong && <Walk row={row} boxes={boxes[r]!} down={down} />}
        </div>
      ))}
      <Tiles tiles={tiles} pp={pp} disabled={disabled} label="Number tiles" />
      <WriteNumber
        into={into}
        disabled={disabled}
        onUse={(digits) => chosen && into && set(chosen.row, chosen.at, digits)}
      />
    </div>
  );
}
