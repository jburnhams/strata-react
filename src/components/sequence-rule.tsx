import * as React from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { NumberSequence } from "./number-sequence";
import { CheckRow, DigitBox, statusClass, useBoardValue } from "./rule-parts";
import type { ExerciseVerdict } from "./exercise-board";

// Find or use a step rule (`strata.maths.sequence_rule@1`): continue terms, name the step, label alternating arrows,
// count between two numbers, take away until you cannot, or continue three different ways. The server checks. Shaped
// that way because:
// - A plain list of terms is `NumberSequence` itself, as the family it extends draws it. The others (arrows,
//   sentences, a chain that grows as far as the learner says) need rows it does not have.
// - The rule is never drawn; the empty boxes are. Boxes the learner added but left empty are not answers, so the
//   server drops trailing blanks.
// - `item_statuses` follow the boxes in order (terms, labels or sequences).

/** `strata.maths.sequence_rule@1` stimulus payload. */
export type SequenceRuleStimulus = {
  kind: "sequence_rule";
  mode: "terms" | "alternate" | "between" | "until" | "open";
  display: "list" | "arrows" | "sentences";
  terms?: readonly number[];
  sentences?: readonly (readonly [number, number, number])[];
  start?: number;
  next_subtrahend?: number;
  ask?: number;
  ask_step?: boolean;
  low?: number;
  high?: number;
  sequences?: number;
};

/** A step's sign. */
export type StepSign = "+" | "−" | "×";

/** A `[sign, number]` label, either part still blank. */
export type StepLabel = [StepSign | null, number | null];

/** The response `check()` reads. */
export type SequenceRuleResponse = {
  terms?: (number | null)[];
  step?: StepLabel;
  labels?: StepLabel[];
  count?: number | null;
  sequences?: (number | null)[][];
};

/** Props of `SequenceRuleBoard`. */
export type SequenceRuleBoardProps = {
  stimulus: SequenceRuleStimulus;
  value?: SequenceRuleResponse;
  onChange?: (next: SequenceRuleResponse) => void;
  onSubmit?: (response: SequenceRuleResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const SIGN_WORD: Record<StepSign, string> = { "+": "add", "−": "take away", "×": "times" };
const MAX_EXTRA = 10;

/** The empty response of a stimulus. */
export function emptySequenceRuleResponse(s: SequenceRuleStimulus): SequenceRuleResponse {
  if (s.mode === "alternate")
    return {
      labels: [
        [null, null],
        [null, null],
      ],
    };
  if (s.mode === "between") return { count: null };
  if (s.mode === "until") return { terms: [null] };
  if (s.mode === "open")
    return { sequences: Array.from({ length: s.sequences ?? 3 }, () => [...(s.terms ?? []), null, null]) };
  const blank = Array.from({ length: s.ask ?? 1 }, () => null);
  return { terms: blank, ...(s.ask_step ? { step: [null, null] as StepLabel } : {}) };
}

function StepPicker({
  name,
  step,
  onStep,
  disabled,
  signs,
}: {
  name: string;
  step: StepLabel;
  onStep: (next: StepLabel) => void;
  disabled: boolean;
  signs: readonly StepSign[];
}) {
  return (
    <div role="group" aria-label={name} className="flex flex-wrap items-center justify-center gap-2">
      <span className="type-label">{name}</span>
      {signs.map((sign) => (
        <Button
          key={sign}
          variant={step[0] === sign ? "secondary" : "outline"}
          size="lg"
          aria-label={`${name}: ${SIGN_WORD[sign]}`}
          aria-pressed={step[0] === sign}
          disabled={disabled}
          onPress={() => onStep([sign, step[1]])}
        >
          {sign}
        </Button>
      ))}
      <DigitBox label={`${name}: number`} value={step[1]} disabled={disabled} onValue={(n) => onStep([step[0], n])} />
    </div>
  );
}

function Chain({ terms }: { terms: readonly React.ReactNode[] }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {terms.map((term, i) => (
        <React.Fragment key={i}>
          {i > 0 && <ArrowRight aria-hidden className="size-4 text-muted-foreground" />}
          {term}
        </React.Fragment>
      ))}
    </div>
  );
}

const Tile = ({ n }: { n: number }) => (
  <span className="flex h-(--control-h-touch) min-w-(--control-h-touch) items-center justify-center rounded-control border border-border bg-muted px-3 type-title tabular-nums">
    {n}
  </span>
);

function Question({
  stimulus: s,
  value,
  onChange,
  onSubmit,
  verdict = null,
  disabled = false,
  label,
  className,
}: SequenceRuleBoardProps) {
  const [response, setResponse] = useBoardValue(value, () => emptySequenceRuleResponse(s), onChange);
  const [active, setActive] = React.useState<number | null>(null);
  const off = disabled || !!verdict;
  const statuses = verdict?.item_statuses;
  const terms = response.terms ?? [];
  const shown = s.terms ?? [];
  const set = (patch: SequenceRuleResponse) => setResponse({ ...response, ...patch });
  const setTerm = (i: number, n: number | null) => set({ terms: terms.map((t, j) => (j === i ? n : t)) });
  const box = (i: number, name: string) => (
    <DigitBox
      key={i}
      label={name}
      value={terms[i]}
      status={statuses?.[i]}
      disabled={off}
      onValue={(n) => setTerm(i, n)}
    />
  );

  // The list display is NumberSequence: shown terms then blanks, one box for whichever blank is chosen.
  const asList = s.mode === "terms" && s.display === "list" && shown.length >= 2;
  const chosen = active ?? 0;
  const listValues = Object.fromEntries(terms.map((t, i) => [shown.length + i, t]));
  const listStatuses = Object.fromEntries(
    (statuses ?? []).flatMap((x, i) => (x ? [[shown.length + i, x] as const] : [])),
  );

  return (
    <div role="group" aria-label={label ?? "Step rule"} className={cn("grid justify-items-center gap-4", className)}>
      {asList && (
        <>
          <NumberSequence
            terms={[...shown, ...terms.map(() => null)]}
            values={listValues}
            statuses={listStatuses}
            active={shown.length + chosen}
            disabled={off}
            onSelectTerm={(i) => setActive(i - shown.length)}
          />
          {box(chosen, `Term ${shown.length + chosen + 1} value`)}
        </>
      )}
      {s.mode === "terms" && !asList && s.display !== "sentences" && (
        <Chain
          terms={[
            ...shown.map((n) => <Tile n={n} />),
            ...terms.map((_, i) => box(i, `Term ${shown.length + i + 1} value`)),
          ]}
        />
      )}
      {s.display === "sentences" && (
        <ol className="grid gap-2 type-title tabular-nums">
          {(s.sentences ?? []).map(([a, b, c]) => (
            <li key={b}>{`${a} − ${b} = ${c}`}</li>
          ))}
          {terms.map((_, i) => {
            const take = (s.next_subtrahend ?? 0) + i;
            return (
              <li key={take} className="flex items-center gap-2">
                <span>{`${s.start} − ${take} =`}</span>
                {box(i, `${s.start} take away ${take}`)}
              </li>
            );
          })}
        </ol>
      )}
      {s.ask_step && response.step && (
        <StepPicker
          name="Step"
          step={response.step}
          signs={["+", "−", "×"]}
          disabled={off}
          onStep={(step) => set({ step })}
        />
      )}
      {s.mode === "alternate" && (
        <>
          <Chain
            terms={shown.map((n, i) => (
              <Tile key={i} n={n} />
            ))}
          />
          {(response.labels ?? []).map((step, i) => (
            <div key={i} className={cn("rounded-control p-1", statusClass(statuses?.[i]))}>
              <StepPicker
                name={i === 0 ? "First step" : "Second step"}
                step={step}
                signs={["+", "−"]}
                disabled={off}
                onStep={(next) => set({ labels: (response.labels ?? []).map((x, j) => (j === i ? next : x)) })}
              />
            </div>
          ))}
        </>
      )}
      {s.mode === "between" && (
        <>
          <Chain
            terms={shown.map((n, i) => (
              <Tile key={i} n={n} />
            ))}
          />
          <p className="type-body">{`Between ${s.low} and ${s.high}, not counting either`}</p>
          <DigitBox
            label="How many"
            value={response.count}
            status={statuses?.[0]}
            disabled={off}
            onValue={(count) => set({ count })}
          />
        </>
      )}
      {s.mode === "until" && (
        <>
          <Chain
            terms={[...shown.map((n) => <Tile n={n} />), ...terms.map((_, i) => box(i, `Step ${i + 1} result`))]}
          />
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              variant="outline"
              size="lg"
              disabled={off || terms.length >= 40}
              onPress={() => set({ terms: [...terms, null] })}
            >
              Add step
            </Button>
            <Button
              variant="outline"
              size="lg"
              disabled={off || terms.length === 0}
              onPress={() => set({ terms: terms.slice(0, -1) })}
            >
              Remove last step
            </Button>
          </div>
        </>
      )}
      {s.mode === "open" &&
        (response.sequences ?? []).map((seq, row) => {
          const update = (next: (number | null)[]) =>
            set({ sequences: (response.sequences ?? []).map((x, j) => (j === row ? next : x)) });
          return (
            <div
              key={row}
              role="group"
              aria-label={`Way ${row + 1}${statuses?.[row] ? `, ${statuses[row]}` : ""}`}
              className={cn("grid justify-items-center gap-2 rounded-surface p-2", statusClass(statuses?.[row]))}
            >
              <Chain
                terms={[
                  ...shown.map((n, i) => <Tile key={i} n={n} />),
                  ...seq.slice(shown.length).map((n, k) => {
                    const i = shown.length + k;
                    return (
                      <DigitBox
                        key={i}
                        label={`Way ${row + 1}, number ${i + 1}`}
                        value={n}
                        disabled={off}
                        onValue={(next) => update(seq.map((x, j) => (j === i ? next : x)))}
                      />
                    );
                  }),
                ]}
              />
              <Button
                variant="outline"
                size="lg"
                aria-label={`Add a number to way ${row + 1}`}
                disabled={off || seq.length >= shown.length + MAX_EXTRA}
                onPress={() => update([...seq, null])}
              >
                Add number
              </Button>
            </div>
          );
        })}
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** A step-rule question: boxes for the terms, steps or counts; reports a response and never judges it. */
export function SequenceRuleBoard(props: SequenceRuleBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
