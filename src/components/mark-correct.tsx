import { BoardPrompt } from "./board-prompt";
import { Check, X } from "lucide-react";
import * as React from "react";
import { cn } from "../lib/utils";
import { Chip } from "./answer-chips";
import { judged, MARKED, type ListBoardProps } from "./list-parts";
import { MathText } from "./math-text";
import { CheckRow, DigitBox, useBoardValue } from "./rule-parts";
import { WriteNumber } from "./write-number";

// Tick or cross each statement and put the crossed ones right (`strata.maths.mark_correct@1`, MEP
// `other-interactions`). Every crossed statement gets the same editor, true or not, so the editor gives nothing away.
// The left side and the unit cannot be changed.

/** One printed statement. */
export type MarkStatement = {
  id: string;
  left: readonly [number, "+" | "-", number];
  sign: "<" | ">" | "=";
  right: number;
  unit?: string;
};

/** `strata.maths.mark_correct@1` stimulus payload. */
export type MarkCorrectStimulus = { kind: "mark_correct"; statements: readonly MarkStatement[]; prompt: string };

/** The response `check()` reads: a mark for each statement and, for a cross, the corrected sign and number. */
export type MarkCorrectResponse = Record<
  string,
  { mark: "tick" | "cross"; sign?: "<" | ">" | "="; right?: number | null }
>;

type Props = ListBoardProps<MarkCorrectStimulus, MarkCorrectResponse>;

function Board({ stimulus: s, value, onChange, onSubmit, verdict, disabled = false, label, className }: Props) {
  const [response, set] = useBoardValue<MarkCorrectResponse>(value, () => ({}), onChange);
  const [active, setActive] = React.useState<string | null>(null);
  const { marked, off } = judged(verdict, disabled);
  const put = (id: string, next: MarkCorrectResponse[string]) => set({ ...response, [id]: next });
  return (
    <div
      role="group"
      aria-label={label ?? s.prompt}
      className={cn("flex w-full flex-col items-center gap-4", className)}
    >
      <BoardPrompt text={s.prompt} speaker="none" small />
      <ol className="grid gap-3">
        {s.statements.map((st, i) => {
          const mine = response[st.id];
          const unit = st.unit ? ` ${st.unit}` : "";
          const left = `${st.left[0]}${unit} ${st.left[1] === "-" ? "−" : "+"} ${st.left[2]}${unit}`;
          const words = `${left} ${st.sign} ${st.right}${unit}`;
          const sign = mine?.sign ?? st.sign;
          const right = mine && "right" in mine ? mine.right : st.right;
          return (
            <li
              key={st.id}
              className={cn("grid justify-items-center gap-2 rounded-surface p-2", marked.has(st.id) && MARKED)}
            >
              <div className="flex flex-wrap items-center justify-center gap-3">
                <p className={cn("type-title tabular-nums", mine?.mark === "cross" && "line-through")}>
                  <MathText>{words}</MathText>
                </p>
                <Chip
                  on={mine?.mark === "tick"}
                  disabled={off}
                  label={`Tick ${words}`}
                  onPress={() => put(st.id, { mark: "tick" })}
                >
                  <Check aria-hidden />
                </Chip>
                <Chip
                  on={mine?.mark === "cross"}
                  disabled={off}
                  label={`Cross ${words}`}
                  onPress={() => put(st.id, { mark: "cross", sign: st.sign, right: st.right })}
                >
                  <X aria-hidden />
                </Chip>
              </div>
              {mine?.mark === "cross" && (
                <div
                  role="group"
                  aria-label={`Correct statement ${i + 1}`}
                  className="flex flex-wrap items-center justify-center gap-2 enter-moment"
                >
                  <span className="type-title tabular-nums">
                    <MathText>{left}</MathText>
                  </span>
                  {(["<", ">", "="] as const).map((op) => (
                    <Chip
                      key={op}
                      on={sign === op}
                      disabled={off}
                      label={`Statement ${i + 1}: ${op === "<" ? "is less than" : op === ">" ? "is more than" : "equals"}`}
                      onPress={() => put(st.id, { mark: "cross", sign: op, right })}
                    >
                      <MathText>{op}</MathText>
                    </Chip>
                  ))}
                  <span onFocus={() => setActive(st.id)}>
                    <DigitBox
                      label={`Statement ${i + 1}: new number`}
                      value={right}
                      disabled={off}
                      onValue={(n) => put(st.id, { mark: "cross", sign, right: n })}
                    />
                  </span>
                  <span className="type-title">{st.unit}</span>
                  {active === st.id && (
                    <WriteNumber
                      into={`Statement ${i + 1}`}
                      disabled={off}
                      onUse={(digits) => put(st.id, { mark: "cross", sign, right: Number(digits) })}
                    />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <CheckRow value={response} onSubmit={onSubmit} disabled={off} />
    </div>
  );
}

/** Tick the true statements, cross and correct the others. */
export function MarkCorrectBoard(props: Props) {
  return <Board key={JSON.stringify(props.stimulus)} {...props} />;
}
