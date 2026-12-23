import * as React from "react";
import { cn } from "../lib/utils";
import { NumberKeys } from "./answer-chips";
import { judged, type ListBoardProps } from "./list-parts";
import { CheckRow, DigitBox, useBoardValue } from "./rule-parts";
import { SayAgain } from "./say-again";
import { WriteNumber } from "./write-number";

// A small number crossword (`strata.maths.number_crossword@1`, MEP `other-interactions`). Shaped that way because:
// - One digit a square, typed, tapped on the number keys or written by hand; a shared square is one value.
// - Each clue can be heard, and the verdict lights the squares of the clues that fail, never one square alone.

/** One across or down entry and its clue. */
export type CrosswordEntry = { label: string; dir: "across" | "down"; cells: readonly number[]; text: string };

/** `strata.maths.number_crossword@1` stimulus payload. */
export type CrosswordStimulus = {
  kind: "number_crossword";
  cells: readonly (readonly [number, number])[];
  entries: readonly CrosswordEntry[];
  prompt: string;
};

/** The response `check()` reads: a digit or `null` for each square. */
export type CrosswordResponse = { cells: (number | null)[] };

type Props = ListBoardProps<CrosswordStimulus, CrosswordResponse>;

function Board({ stimulus: s, value, onChange, onSubmit, verdict, disabled = false, label, className }: Props) {
  const [response, set] = useBoardValue<CrosswordResponse>(value, () => ({ cells: s.cells.map(() => null) }), onChange);
  const [active, setActive] = React.useState(0);
  const { marked, off } = judged(verdict, disabled);
  const digits = s.cells.map((_, i) => response.cells[i] ?? null);
  const put = (i: number, d: number | null) => set({ cells: digits.map((x, k) => (k === i ? d : x)) });
  const failed = new Set(s.entries.filter((e) => marked.has(`${e.label} ${e.dir}`)).flatMap((e) => e.cells));
  const [top, left] = [Math.min(...s.cells.map((c) => c[0])), Math.min(...s.cells.map((c) => c[1]))];
  const name = (i: number) => `Square ${i + 1}, row ${s.cells[i]![0] - top + 1}, column ${s.cells[i]![1] - left + 1}`;
  return (
    <div
      role="group"
      aria-label={label ?? s.prompt}
      className={cn("flex w-full flex-col items-center gap-4", className)}
    >
      <p className="type-body">{s.prompt}</p>
      <div className="grid gap-1" style={{ gridAutoColumns: "3.5rem", gridAutoRows: "3.5rem" }}>
        {s.cells.map(([row, col], i) => (
          <div
            key={i}
            className="relative"
            style={{ gridRow: row - top + 1, gridColumn: col - left + 1 }}
            onFocus={() => setActive(i)}
          >
            <span aria-hidden className="absolute top-0.5 left-1 type-caption">
              {[...new Set(s.entries.filter((e) => e.cells[0] === i).map((e) => e.label))].join(",")}
            </span>
            <DigitBox
              label={name(i)}
              value={digits[i]}
              disabled={off}
              status={failed.has(i) ? "wrong" : undefined}
              // The last key typed wins, so a square is overtyped without erasing.
              onValue={(n) => put(i, n === null ? null : n % 10)}
              className="h-14 w-14"
            />
          </div>
        ))}
      </div>
      {(["across", "down"] as const).map((dir) => (
        <section key={dir} aria-label={`${dir === "across" ? "Across" : "Down"} clues`} className="w-full max-w-md">
          <h3 className="type-label">{dir === "across" ? "Across" : "Down"}</h3>
          <ul className="grid gap-1">
            {s.entries
              .filter((e) => e.dir === dir)
              .map((e) => (
                <li
                  key={e.label}
                  className={cn(
                    "flex items-center gap-2 rounded-control p-1",
                    marked.has(`${e.label} ${e.dir}`) && "bg-danger-subtle",
                  )}
                >
                  <SayAgain text={e.text} />
                  <p className="type-body">
                    <span className="type-label">{e.label}</span> {e.text}
                  </p>
                </li>
              ))}
          </ul>
        </section>
      ))}
      {!off && (
        <>
          <NumberKeys label={name(active)} max={9} value={digits[active]} onValue={(n) => put(active, n)} />
          <WriteNumber into={name(active)} disabled={off} onUse={(d) => put(active, Number(d.slice(-1)))} />
        </>
      )}
      <CheckRow value={{ cells: digits }} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Fill a grid from across and down clues. */
export function NumberCrosswordBoard(props: Props) {
  return <Board key={JSON.stringify(props.stimulus)} {...props} />;
}
