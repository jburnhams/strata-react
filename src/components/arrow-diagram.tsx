import { ArrowRight } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { CheckRow, DigitBox, statusClass, useBoardValue } from "./rule-parts";
import type { ExerciseVerdict } from "./exercise-board";

// Arrow diagrams and function machines (`strata.maths.arrow_diagram@1`): numbers joined by arrows that carry a sign and
// a number, either of them missing. The server checks. Shaped that way because:
// - `OperationChain` was considered: it is one straight chain with every arrow given. Here arrows branch, go back
//   (an inverse arrow) and have blank labels, so each arrow is its own row: number, label, number. That reads at 390px
//   where a drawn graph would not, and a screen reader hears each arrow as a sentence.
// - A missing number has one box, at its first appearance; later rows show what was typed.
// - Only the round's signs are offered (`ops`), as Year 1 items offer + and − alone.
// - `item_statuses` follow the missing numbers, then the blank labels.

/** An arrow's sign. */
export type ArrowSign = "+" | "−" | "×" | "÷";

/** `strata.maths.arrow_diagram@1` stimulus payload. */
export type ArrowDiagramStimulus = {
  kind: "arrow_diagram";
  numbers: readonly (number | null)[];
  arrows: readonly (readonly [number, number, ArrowSign | null, number | null])[];
  ops: readonly ArrowSign[];
};

/** The response `check()` reads: missing numbers in node order, blank labels in arrow order. */
export type ArrowDiagramResponse = {
  values: (number | null)[];
  labels: [ArrowSign | null, number | null][];
};

/** Props of `ArrowDiagramBoard`. */
export type ArrowDiagramBoardProps = {
  stimulus: ArrowDiagramStimulus;
  value?: ArrowDiagramResponse;
  onChange?: (next: ArrowDiagramResponse) => void;
  onSubmit?: (response: ArrowDiagramResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const SIGN_WORD: Record<ArrowSign, string> = { "+": "add", "−": "take away", "×": "times", "÷": "divide by" };

/** The empty response of a stimulus. */
export function emptyArrowDiagramResponse(s: ArrowDiagramStimulus): ArrowDiagramResponse {
  return {
    values: s.numbers.filter((n) => n === null).map(() => null),
    labels: s.arrows.filter((a) => a[2] === null).map(() => [null, null]),
  };
}

function Question({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict = null,
  disabled = false,
  label,
  className,
}: ArrowDiagramBoardProps) {
  const [response, setResponse] = useBoardValue(value, () => emptyArrowDiagramResponse(s), onChange);
  const blankNodes = s.numbers.flatMap((n, i) => (n === null ? [i] : []));
  const blankArrows = s.arrows.flatMap((a, i) => (a[2] === null ? [i] : []));
  const off = disabled || !!verdict;
  const statuses = verdict?.item_statuses;
  const seen = new Set<number>();

  const node = (i: number) => {
    const given = s.numbers[i] ?? null;
    if (given !== null)
      return (
        <span className="flex h-12 min-w-12 items-center justify-center rounded-pill border border-border bg-muted px-3 type-title tabular-nums">
          {given}
        </span>
      );
    const slot = blankNodes.indexOf(i);
    const entered = response.values[slot];
    if (seen.has(i))
      return (
        <span className="flex h-12 min-w-12 items-center justify-center rounded-pill border-2 border-dashed border-foreground px-3 type-title tabular-nums">
          {entered ?? "?"}
        </span>
      );
    seen.add(i);
    return (
      <DigitBox
        label={`Missing number ${slot + 1}`}
        value={entered}
        status={statuses?.[slot]}
        disabled={off}
        onValue={(n) => setResponse({ ...response, values: response.values.map((v, j) => (j === slot ? n : v)) })}
      />
    );
  };

  const arrowLabel = (i: number) => {
    const [, , op, n] = s.arrows[i]!;
    if (op !== null) return <span className="type-title tabular-nums">{`${op} ${n}`}</span>;
    const slot = blankArrows.indexOf(i);
    const [sign, num] = response.labels[slot] ?? [null, null];
    const status = statuses?.[blankNodes.length + slot];
    const update = (next: [ArrowSign | null, number | null]) =>
      setResponse({ ...response, labels: response.labels.map((x, j) => (j === slot ? next : x)) });
    const name = `Arrow ${i + 1}`;
    return (
      <span
        role="group"
        aria-label={`${name} label${status ? `, ${status}` : ""}`}
        className={cn("flex flex-wrap items-center gap-1 rounded-control p-1", statusClass(status))}
      >
        {s.ops.map((o) => (
          <Button
            key={o}
            variant={sign === o ? "secondary" : "outline"}
            size="lg"
            aria-label={`${name}: ${SIGN_WORD[o]}`}
            aria-pressed={sign === o}
            disabled={off}
            onPress={() => update([o, num])}
          >
            {o}
          </Button>
        ))}
        <DigitBox label={`${name}: number`} value={num} disabled={off} onValue={(v) => update([sign, v])} />
      </span>
    );
  };

  return (
    <div
      role="group"
      aria-label={label ?? "Arrow diagram"}
      className={cn("grid justify-items-center gap-3", className)}
    >
      <ol className="grid gap-3">
        {s.arrows.map(([from, to], i) => (
          <li key={i} className="flex flex-wrap items-center justify-center gap-2">
            {node(from)}
            <span className="flex items-center gap-1">
              {arrowLabel(i)}
              <ArrowRight aria-label="gives" role="img" className="size-5 text-muted-foreground" />
            </span>
            {node(to)}
          </li>
        ))}
      </ol>
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Arrows between numbers with the blanks to fill; reports a response and never judges it. */
export function ArrowDiagramBoard(props: ArrowDiagramBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
