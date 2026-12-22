import * as React from "react";
import { cn } from "../lib/utils";
import { useSayOnShow } from "../query/clips";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { PictureScene } from "./picture-scene";
import { CheckRow, DigitBox, statusClass } from "./rule-parts";
import { SayAgain } from "./say-again";
import { useAdopt } from "./use-draft";

// A short read-aloud number story (`strata.maths.word_problem_story@1`). Shaped that way because:
// - Every sentence has its own `SayAgain`, and the story is read once when it appears; nothing is printed that answers it.
// - Counters are a thinking aid only: they are never part of the response.
// - A part-filled answer is kept here and only finished steps and columns are reported, so blank stays different from 0.
//   A `value` the board did not report itself replaces the draft.

/** `strata.maths.word_problem_story@1` stimulus payload. */
export type WordProblemStoryStimulus = {
  kind: "word_problem_story";
  story: "join" | "take" | "missing" | "steps" | "split" | "equation_choice" | "count_model";
  text: readonly string[];
  scene: readonly { kind: string; count: number }[];
  unit: string;
  instruction: string;
  follow_up: boolean;
  asked?: readonly { id: string; form: "answer" | "sentence"; operands?: number }[];
  split?: { total: number; fields: readonly string[]; columns: number };
  choices?: readonly string[];
};

/** One step's answer. */
export type WordProblemStepAnswer = { answer: number } | { left: number[]; op: "+" | "−"; result: number };

/** The response `check()` reads. */
export type WordProblemStoryResponse = {
  steps?: Record<string, WordProblemStepAnswer>;
  columns?: Record<string, number>[];
  choice?: number;
};

/** Props of `WordProblemStoryBoard`. */
export type WordProblemStoryBoardProps = {
  stimulus: WordProblemStoryStimulus;
  value?: WordProblemStoryResponse;
  onChange?: (next: WordProblemStoryResponse) => void;
  onSubmit?: (response: WordProblemStoryResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

type StepDraft = { answer: number | null; left: (number | null)[]; op: "+" | "−" | null; result: number | null };
type Draft = { steps: Record<string, StepDraft>; columns: Record<string, number | null>[]; choice: number | null };

const MAX_COUNTERS = 30;

function start(s: WordProblemStoryStimulus, value: WordProblemStoryResponse | undefined): Draft {
  return {
    steps: Object.fromEntries(
      (s.asked ?? []).map((step) => {
        const given = value?.steps?.[step.id];
        const size = step.operands ?? 2;
        const draft: StepDraft = { answer: null, left: Array(size).fill(null), op: null, result: null };
        if (given && "answer" in given) draft.answer = given.answer;
        else if (given) Object.assign(draft, { left: [...given.left], op: given.op, result: given.result });
        return [step.id, draft];
      }),
    ),
    columns: Array.from({ length: s.split?.columns ?? 0 }, (_, i) =>
      Object.fromEntries((s.split?.fields ?? []).map((f) => [f, value?.columns?.[i]?.[f] ?? null])),
    ),
    choice: value?.choice ?? null,
  };
}

const finished = (column: Record<string, number | null>) => Object.values(column).every((n) => n !== null);

/** The finished parts of a draft, in the shape `check()` reads. */
function report(s: WordProblemStoryStimulus, d: Draft): WordProblemStoryResponse {
  if (s.split)
    return {
      columns: d.columns.filter(finished) as Record<string, number>[],
    };
  if (s.choices) return d.choice === null ? {} : { choice: d.choice };
  const steps: Record<string, WordProblemStepAnswer> = {};
  for (const step of s.asked ?? []) {
    const x = d.steps[step.id]!;
    if (step.form === "answer") {
      if (x.answer !== null) steps[step.id] = { answer: x.answer };
    } else if (x.op !== null && x.result !== null && x.left.every((n) => n !== null))
      steps[step.id] = { left: x.left as number[], op: x.op, result: x.result };
  }
  return { steps };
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
}: WordProblemStoryBoardProps) {
  const [draft, setDraft] = React.useState(() => start(s, value));
  const [counters, setCounters] = React.useState(0);
  const off = disabled || !!verdict;
  const statuses = verdict?.item_statuses;
  useSayOnShow(s.text.join(" "));
  const adopted = useAdopt(value, (next) => setDraft(start(s, next)));
  const update = (next: Draft) => {
    setDraft(next);
    const made = report(s, next);
    adopted(made);
    onChange?.(made);
  };
  const step = (id: string, patch: Partial<StepDraft>) =>
    update({ ...draft, steps: { ...draft.steps, [id]: { ...draft.steps[id]!, ...patch } } });

  let body: React.ReactNode;
  if (s.split) {
    // Only finished columns are sent, so a status counts among those.
    const sent = draft.columns.flatMap((c, i) => (finished(c) ? [i] : []));
    body = (
      <ol aria-label="Ways to share" className="flex flex-col gap-3">
        {draft.columns.map((column, i) => (
          <li
            key={i}
            className={cn(
              "flex flex-wrap justify-center gap-3 rounded-surface p-2",
              statusClass(statuses?.[sent.indexOf(i)]),
            )}
          >
            {s.split!.fields.map((field) => (
              <label key={field} className="flex flex-col items-center gap-1 type-label capitalize">
                {field}
                <DigitBox
                  label={`Way ${i + 1}, ${field}`}
                  value={column[field]}
                  disabled={off}
                  onValue={(n) =>
                    update({ ...draft, columns: draft.columns.map((c, j) => (j === i ? { ...c, [field]: n } : c)) })
                  }
                />
              </label>
            ))}
          </li>
        ))}
      </ol>
    );
  } else if (s.choices) {
    body = (
      <div role="group" aria-label="Sums" className="flex flex-col items-center gap-2">
        {s.choices.map((choice, i) => (
          <Button
            key={choice}
            variant="outline"
            aria-pressed={draft.choice === i}
            disabled={off}
            className={cn(
              "h-(--control-h-touch) min-w-48 type-title tabular-nums",
              draft.choice === i && "border-2 border-primary bg-info-subtle",
              draft.choice === i && verdict && statusClass(verdict.correct ? "correct" : "wrong"),
            )}
            onPress={() => update({ ...draft, choice: i })}
          >
            {choice}
          </Button>
        ))}
      </div>
    );
  } else {
    const many = (s.asked?.length ?? 0) > 1;
    body = (
      <ol aria-label="Answers" className="flex flex-col gap-3">
        {(s.asked ?? []).map((asked, i) => {
          const d = draft.steps[asked.id]!;
          const name = many ? `Step ${i + 1}` : "Answer";
          return (
            <li
              key={asked.id}
              className={cn(
                "flex flex-wrap items-center justify-center gap-2 rounded-surface p-2",
                statusClass(statuses?.[i]),
              )}
            >
              {many ? <span className="type-label">{name}</span> : null}
              {asked.form === "answer" ? (
                <>
                  <DigitBox
                    label={name}
                    value={d.answer}
                    disabled={off}
                    onValue={(n) => step(asked.id, { answer: n })}
                  />
                  <span className="type-label">{s.unit}</span>
                </>
              ) : (
                <>
                  {d.left.map((n, k) => (
                    <React.Fragment key={k}>
                      {k > 0 ? <span className="type-title">{d.op ?? "?"}</span> : null}
                      <DigitBox
                        label={`${name}, number ${k + 1}`}
                        value={n}
                        disabled={off}
                        onValue={(x) => step(asked.id, { left: d.left.map((y, j) => (j === k ? x : y)) })}
                      />
                    </React.Fragment>
                  ))}
                  <span aria-hidden className="type-title">
                    =
                  </span>
                  <DigitBox
                    label={`${name}, total`}
                    value={d.result}
                    disabled={off}
                    onValue={(n) => step(asked.id, { result: n })}
                  />
                  <span role="group" aria-label={`${name}, sign`} className="flex gap-1">
                    {(["+", "−"] as const).map((op) => (
                      <Button
                        key={op}
                        variant="outline"
                        aria-label={op === "+" ? "add" : "take away"}
                        aria-pressed={d.op === op}
                        disabled={off}
                        className={cn(
                          "h-(--control-h-touch) min-w-(--control-h-touch) type-title",
                          d.op === op && "border-2 border-primary bg-info-subtle",
                        )}
                        onPress={() => step(asked.id, { op })}
                      >
                        {op}
                      </Button>
                    ))}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <div role="group" aria-label={label ?? s.instruction} className={cn("flex w-full flex-col gap-4", className)}>
      <p className="type-body-sm">{s.instruction}</p>
      <ul aria-label="Story" className="flex flex-col gap-2">
        {s.text.map((line, i) => (
          <li key={i} className="flex items-center gap-2">
            <SayAgain text={line} />
            <span className="type-body">{line}</span>
          </li>
        ))}
      </ul>
      {s.scene.length ? (
        <PictureScene
          scene={s.scene.map((g) => ({ kind: g.kind, items: g.count }))}
          alt={`Picture for the story: ${s.scene.map((g) => g.kind).join(", ")}`}
          disabled
        />
      ) : null}
      {body}
      {s.choices ? null : (
        <div role="group" aria-label="Counters" className="flex flex-col items-center gap-2">
          <div aria-hidden className="flex max-w-xs flex-wrap justify-center gap-1">
            {Array.from({ length: counters }, (_, i) => (
              <span key={i} className="size-6 rounded-pill bg-primary" />
            ))}
          </div>
          <span className="type-body-sm" aria-live="polite">
            {counters === 1 ? "1 counter" : `${counters} counters`}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="h-(--control-h-touch)"
              disabled={off || counters >= MAX_COUNTERS}
              onPress={() => setCounters(counters + 1)}
            >
              Add a counter
            </Button>
            <Button
              variant="outline"
              className="h-(--control-h-touch)"
              disabled={off || counters === 0}
              onPress={() => setCounters(counters - 1)}
            >
              Take a counter away
            </Button>
          </div>
        </div>
      )}
      <CheckRow value={report(s, draft)} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** A story read aloud, with boxes, sum choices or sharing columns to answer it. */
export function WordProblemStoryBoard(props: WordProblemStoryBoardProps) {
  // Keyed by the question: the draft and what is picked up must not carry into the next one.
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
