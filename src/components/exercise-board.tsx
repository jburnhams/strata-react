import { HeadedContext } from "./board-prompt";
import * as React from "react";
import type { Recording } from "./recorder";
import type { InkRecorder } from "../lib/ink-recording";
import { cn } from "../lib/utils";
import { isUnjudged, unjudgedMessage } from "../lib/verdict";
import { Alert } from "./alert";
import { BarModel } from "./bar-model";
import { Button } from "./button";
import { ColumnSum } from "./column-sum";
import { ComparisonSigns, type ComparisonSign } from "./comparison-signs";
import { EmptyState } from "./data-view";
import { hidesVerdict, mepBoard, type ExerciseGame, type MepBoardStimulus } from "./exercise-mep-boards";
import { FactFamily, type FactFamilyEquation, type FactFamilyOp, type FactFamilySlot } from "./fact-family";
import { Field, Input } from "./field";
import { FractionShading } from "./fraction-shading";
import { MissingEquation, type MissingEquationOp } from "./missing-equation";
import { NumberPyramid } from "./number-pyramid";
import { NumberSequence } from "./number-sequence";
import { OperationChain, type OperationChainOp } from "./operation-chain";

// Unified typed dispatcher mapping `strata_python.maths` / `RoundTemplate` typed `stimulus` payloads
// directly onto `strata-react`'s interactive maths boards. Shaped that way because:
// - Flashtap's legacy `web/play/Board.tsx` switched on hardcoded `round.mode` strings and parsed
//   magic separators. Dispatching on `stimulus.kind` eliminates app-local mode switches and lets any
//   learning app render new server templates without shipping frontend switch cases.
// - Each built-in kind maps 1-to-1 to the JSON `stimulus` and `check()` response contract emitted by
//   `strata_python.maths.*@1`, keeping answer checking and misconceptions strictly on the server.
// - Custom apps can supply a `registry` mapping additional `stimulus.kind` keys to custom board
//   renderers (or override a built-in), and unknown kinds fall back to a clear `EmptyState` rather
//   than crashing or rendering blank space.
// - Slots that rely on external digit entry (`BarModel`, `ColumnSum`, `MissingEquation`,
//   `NumberPyramid`, `NumberSequence`, `OperationChain`) include a compact built-in input bar when
//   interactive (overridable via `renderInput` or suppressed with `showInput={false}`), so the board
//   works out of the box with uniform `onChange` / `onSubmit` / `verdict` props.
// - The picture, pen and game kinds are adapted in `exercise-mep-boards.tsx`; they bring their own Check button.
// - A verdict the server has not decided (`answered`, `review`, `unsure`, `unscored`) is never shown as wrong.

/** `strata.maths.bar_model@1` stimulus payload. */
export type BarModelStimulus = {
  kind: "bar_model";
  whole: number | null;
  parts: readonly (number | null)[];
  equation?: boolean;
};

/** `strata.maths.column_addition@1` stimulus payload. */
export type ColumnAdditionStimulus = {
  kind: "column_addition";
  /** `-` for a take-away: `terms` is then the top number and the one taken from it, and only the answer is entered. */
  op?: "-";
  terms: readonly number[];
  width: number;
  check_carries?: boolean;
};

/** `strata.maths.comparison_signs@1` stimulus payload. */
export type ComparisonSignsStimulus = {
  kind: "comparison_signs";
  values: readonly number[];
};

/** `strata.maths.fact_family@1` stimulus payload. */
export type FactFamilyStimulus = {
  kind: "fact_family";
  numbers: readonly [number, number, number];
  expected_count?: number;
};

/** `strata.maths.fraction_shading@1` stimulus payload. */
export type FractionShadingStimulus = {
  kind: "fraction_shading";
  cells: number;
  numerator: number;
  denominator: number;
  arrangements?: number;
};

/** `strata.maths.missing_equation@1` stimulus payload. */
export type MissingEquationStimulus = {
  kind: "missing_equation";
  left: number | null;
  op: MissingEquationOp;
  right: number | null;
  result: number | null;
  display?: string;
};

/** `strata.maths.number_pyramid@1` stimulus payload. */
export type NumberPyramidStimulus = {
  kind: "number_pyramid";
  rows: readonly (readonly (number | null)[])[];
  hidden: readonly (readonly [number, number])[];
};

/** `strata.maths.number_sequence@1` stimulus payload. */
export type NumberSequenceStimulus = {
  kind: "number_sequence";
  terms: readonly (number | string | null)[];
  hidden_indices: readonly number[];
  use_tenths?: boolean;
};

/** `strata.maths.operation_chain@1` stimulus payload. */
export type OperationChainStimulus = {
  kind: "operation_chain";
  nodes: readonly (number | null)[];
  operations: readonly (readonly [OperationChainOp, number])[];
  hidden_indices: readonly number[];
};

/** Union of all nine built-in `strata_python.maths` stimulus payloads. */
export type MepMathsStimulus =
  | BarModelStimulus
  | ColumnAdditionStimulus
  | ComparisonSignsStimulus
  | FactFamilyStimulus
  | FractionShadingStimulus
  | MissingEquationStimulus
  | NumberPyramidStimulus
  | NumberSequenceStimulus
  | OperationChainStimulus;

/** Extension stimulus shape for custom board registries. */
export type CustomExerciseStimulus = {
  kind: string;
  [key: string]: unknown;
};

/** Any typed stimulus accepted by `ExerciseBoard`. */
export type ExerciseStimulus = MepMathsStimulus | MepBoardStimulus | CustomExerciseStimulus;

/** Response shapes matching `strata_python.maths.*.check()`. */
export type BarModelResponse = { value: number | null };
export type ColumnAdditionResponse = { digits: (number | null)[]; carries?: (number | null)[] };
export type ComparisonSignsResponse = { signs: (ComparisonSign | null)[] };
export type FactFamilyResponse = { equations: FactFamilyEquation[] };
export type FractionShadingResponse = { selections: number[][] };
export type MissingEquationResponse = { value: number | null };
export type NumberPyramidResponse = { values: (number | null)[] };
export type NumberSequenceResponse = { values: (number | string | null)[] };
export type OperationChainResponse = { values: (number | null)[] };

/** Maps each built-in stimulus `kind` to its response payload type. */
export type MepMathsResponseMap = {
  bar_model: BarModelResponse;
  column_addition: ColumnAdditionResponse;
  comparison_signs: ComparisonSignsResponse;
  fact_family: FactFamilyResponse;
  fraction_shading: FractionShadingResponse;
  missing_equation: MissingEquationResponse;
  number_pyramid: NumberPyramidResponse;
  number_sequence: NumberSequenceResponse;
  operation_chain: OperationChainResponse;
};

/** Union of all built-in MEP maths response payloads. */
export type MepMathsResponse = MepMathsResponseMap[keyof MepMathsResponseMap];

/** Server-judged feedback matching `strata_python.exercises.Verdict`, with optional per-item UI detail. */
export type ExerciseVerdict = {
  correct: boolean;
  score: number;
  reason?: string | null;
  /** Optional per-slot, per-row, or per-arrangement statuses (`"correct"` / `"wrong"`). */
  item_statuses?: readonly ("correct" | "wrong" | undefined)[];
  /** A story to act out after a wrong answer (`word_problem_story.act_out`). */
  act_out?: unknown;
  /** Optional per-row or per-arrangement messages (used by `FactFamily` and `FractionShading`). */
  item_messages?: readonly (string | undefined)[];
  /** Optional per-column carry statuses (used by `ColumnSum`). */
  carry_statuses?: readonly ("correct" | "wrong" | undefined)[];
  /** Optional human-readable feedback sentence shown inline. */
  feedback?: string | null;
  /** Ids of the things to point out: `maths_feedback`'s, or `picture_scene` node ids to ring. */
  highlight?: readonly string[];
  /** One correct item to show after a second miss, as `maths_feedback` gives it. */
  demo?: unknown;
  /** `picture_scene`: node ids to number one after another (count along). */
  numbered?: readonly string[];
};

/** Props passed to a custom board renderer inside `ExerciseBoard`'s `registry`. */
export type ExerciseBoardRendererProps<S extends ExerciseStimulus = ExerciseStimulus, R = unknown> = {
  stimulus: S;
  value: R | undefined;
  onChange?: (next: R) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
};

/** A registry entry rendering a custom `stimulus.kind`. */
export type ExerciseBoardRenderer = {
  (props: ExerciseBoardRendererProps<CustomExerciseStimulus, unknown>): React.ReactNode;
};

/** Extensible map of `stimulus.kind` → custom board renderer. Overrides built-ins when keys match. */
export type ExerciseBoardRegistry = Readonly<Record<string, ExerciseBoardRenderer>>;

/** Context passed to `renderInput` when a host app provides its own numeric keypad for slot-based boards. */
export type ExerciseInputContext = {
  label: string;
  value: number | string | null;
  allowDecimal: boolean;
  singleDigit: boolean;
  onValue: (next: number | string | null) => void;
};

/** Props for `ExerciseBoard`. */
export type ExerciseBoardProps = {
  /** Typed `stimulus` payload from a built round (e.g. `strata_python.maths.*@1`). */
  stimulus: ExerciseStimulus;
  /** Controlled draft response payload matching `stimulus.kind`. */
  value?: unknown;
  /** Uncontrolled initial response payload when `value` is omitted. */
  defaultValue?: unknown;
  /** Called with the updated response payload whenever the learner edits the board. */
  onChange?: (next: unknown) => void;
  /** Called when the learner presses the Check/Submit button. Omit to hide the submit button. */
  onSubmit?: (response: unknown) => void;
  /** Label for the submit button of the nine slot boards, custom boards and `picture_scene`. Default `"Check"`; the
   * other boards name their own button. */
  submitLabel?: string;
  /** Server-judged `Verdict` feedback applied to the board and rendered inline. */
  verdict?: ExerciseVerdict | null;
  /** Disables interaction (for locked, review, or worked-example views). */
  disabled?: boolean;
  /** Show the built-in numeric/digit input controls for slot-based boards (default `true`). */
  showInput?: boolean;
  /** Custom keypad/input replacement for slot-based boards. */
  renderInput?: (ctx: ExerciseInputContext) => React.ReactNode;
  /** Plays a `game_engine` round: the server's latest view and where an action goes. Without it the board is read-only. */
  game?: ExerciseGame;
  /** The app promises not to keep or log a private `rubric` answer, so the board may say it is not saved. */
  privacyGuaranteed?: boolean;
  /** What the learner typed in other boxes on the screen, by id, for a `pen_canvas` object labelled `labelFrom`. */
  values?: Readonly<Record<string, string>>;
  /** Turns a `spoken_answer` take into words; without it an adult confirms each turn. */
  recognise?: (recording: Recording) => Promise<{ text: string; confidence: number } | null>;
  /** Where the picture of a `pen_canvas` object's `art` id is. */
  art?: (id: string) => string | undefined;
  /** Keeps the raw pen recording of a `pen_canvas` sheet (`createInkRecorder`); reset it for each new round. */
  recorder?: InkRecorder;
  /** Sound cannot be made here (`heard_count`), so the app should skip the round. */
  onUnavailable?: () => void;
  /** Optional custom board registry extending or overriding built-in `stimulus.kind` renderers. */
  registry?: ExerciseBoardRegistry;
  /** Custom fallback rendered when `stimulus.kind` is not in the registry or built-ins. */
  fallback?: (stimulus: ExerciseStimulus) => React.ReactNode;
  /** The question as the app already shows and says it above the board: a board whose own prompt is these words leaves it out. */
  headed?: string;
  /** Optional explicit reset key for uncontrolled draft state (e.g. round seed or attempt id). */
  resetKey?: string | number;
  /** Optional accessible label forwarded to the active board. */
  label?: string;
  /** Layout classes at the call site. */
  className?: string;
};

type MepMathsBoardVariant<K extends keyof MepMathsResponseMap> = {
  stimulus: Extract<MepMathsStimulus, { kind: K }>;
  value?: MepMathsResponseMap[K];
  defaultValue?: MepMathsResponseMap[K];
  onChange?: (next: MepMathsResponseMap[K]) => void;
  onSubmit?: (response: MepMathsResponseMap[K]) => void;
};

/** Type-narrowed props for `MepMathsBoard`. */
export type MepMathsBoardProps<K extends keyof MepMathsResponseMap = keyof MepMathsResponseMap> = Omit<
  ExerciseBoardProps,
  "stimulus" | "value" | "defaultValue" | "onChange" | "onSubmit"
> &
  { [P in K]: MepMathsBoardVariant<P> }[K];

const EMPTY_FACT_ROW: FactFamilyEquation = { left: null, op: null, right: null, result: null };
const NUMBER_SLOTS: readonly ("left" | "right" | "result")[] = ["left", "right", "result"];
const DIGITS: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function defaultFactCount(numbers: readonly [number, number, number]): number {
  return numbers[0] === numbers[1] ? 2 : 4;
}

function defaultResponse(stimulus: ExerciseStimulus): unknown {
  switch (stimulus.kind) {
    case "bar_model":
    case "missing_equation":
      return { value: null } satisfies BarModelResponse;
    case "column_addition": {
      const s = stimulus as ColumnAdditionStimulus;
      const cols = columnCount(s);
      return {
        digits: Array.from({ length: cols }, () => null),
        ...(s.check_carries === false || s.op === "-" ? {} : { carries: Array.from({ length: cols }, () => null) }),
      } satisfies ColumnAdditionResponse;
    }
    case "comparison_signs": {
      const s = stimulus as ComparisonSignsStimulus;
      return {
        signs: Array.from({ length: Math.max(0, s.values.length - 1) }, () => null),
      } satisfies ComparisonSignsResponse;
    }
    case "fact_family": {
      const s = stimulus as FactFamilyStimulus;
      const count = s.expected_count ?? defaultFactCount(s.numbers);
      return {
        equations: Array.from({ length: count }, () => ({ ...EMPTY_FACT_ROW })),
      } satisfies FactFamilyResponse;
    }
    case "fraction_shading": {
      const s = stimulus as FractionShadingStimulus;
      const count = s.arrangements ?? 1;
      return {
        selections: Array.from({ length: count }, () => []),
      } satisfies FractionShadingResponse;
    }
    case "number_pyramid": {
      const s = stimulus as NumberPyramidStimulus;
      return {
        values: s.hidden.map(() => null),
      } satisfies NumberPyramidResponse;
    }
    case "number_sequence": {
      const s = stimulus as NumberSequenceStimulus;
      return {
        values: s.hidden_indices.map(() => null),
      } satisfies NumberSequenceResponse;
    }
    case "operation_chain": {
      const s = stimulus as OperationChainStimulus;
      return {
        values: s.hidden_indices.map(() => null),
      } satisfies OperationChainResponse;
    }
    default:
      return undefined;
  }
}

function formatReason(reason: string): string {
  return reason.replaceAll("_", " ");
}

function lookupRegistry(registry: ExerciseBoardRegistry | undefined, kind: string): ExerciseBoardRenderer | undefined {
  if (!registry || !Object.hasOwn(registry, kind)) return undefined;
  const entry = registry[kind];
  return typeof entry === "function" ? entry : undefined;
}

function stableStimulusKey(stimulus: ExerciseStimulus, resetKey?: string | number): string | ExerciseStimulus {
  if (resetKey !== undefined) return `reset:${String(resetKey)}:${stimulus.kind}`;
  try {
    return `${stimulus.kind}:${JSON.stringify(stimulus)}`;
  } catch {
    return stimulus;
  }
}

function NumericSlotInput({
  label,
  value,
  allowDecimal,
  disabled,
  onValue,
  onValidChange,
}: {
  label: string;
  value: number | string | null;
  allowDecimal: boolean;
  disabled: boolean;
  onValue: (next: number | string | null) => void;
  onValidChange?: (valid: boolean) => void;
}) {
  const [text, setText] = React.useState(value === null || value === undefined ? "" : String(value));
  const [invalidMessage, setInvalidMessage] = React.useState<string | undefined>();
  const lastCommittedRef = React.useRef<number | string | null>(value);

  React.useEffect(() => {
    if (value !== lastCommittedRef.current) {
      lastCommittedRef.current = value;
      setText(value === null || value === undefined ? "" : String(value));
      setInvalidMessage(undefined);
      onValidChange?.(true);
    }
  }, [value, onValidChange]);

  React.useEffect(() => () => onValidChange?.(true), [onValidChange]);

  const handleChange = (raw: string) => {
    setText(raw);
    const trimmed = raw.trim();
    if (trimmed === "") {
      setInvalidMessage(undefined);
      onValidChange?.(true);
      lastCommittedRef.current = null;
      onValue(null);
      return;
    }
    if (allowDecimal) {
      if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
        setInvalidMessage(undefined);
        onValidChange?.(true);
        lastCommittedRef.current = trimmed;
        onValue(trimmed);
      } else {
        setInvalidMessage("Enter a valid number.");
        onValidChange?.(false);
        if (lastCommittedRef.current !== null) {
          lastCommittedRef.current = null;
          onValue(null);
        }
      }
      return;
    }
    if (/^-?\d+$/.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 10);
      if (Number.isSafeInteger(parsed)) {
        setInvalidMessage(undefined);
        onValidChange?.(true);
        lastCommittedRef.current = parsed;
        onValue(parsed);
        return;
      }
    }
    setInvalidMessage("Enter a whole number.");
    onValidChange?.(false);
    if (lastCommittedRef.current !== null) {
      lastCommittedRef.current = null;
      onValue(null);
    }
  };

  return (
    <div className="flex justify-center">
      <Field
        label={label}
        error={invalidMessage}
        className="w-64"
        action={
          <Button
            variant="outline"
            disabled={disabled || text === ""}
            onPress={() => {
              setText("");
              setInvalidMessage(undefined);
              onValidChange?.(true);
              lastCommittedRef.current = null;
              onValue(null);
            }}
          >
            Clear
          </Button>
        }
      >
        <Input
          type="text"
          inputMode={allowDecimal ? "decimal" : "numeric"}
          value={text}
          disabled={disabled}
          onChange={(e) => handleChange(e.target.value)}
          className="text-center font-mono tabular-nums"
        />
      </Field>
    </div>
  );
}

function DigitPad({
  label,
  value,
  disabled,
  onValue,
}: {
  label: string;
  value: number | null;
  disabled: boolean;
  onValue: (next: number | null) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center justify-center gap-1.5">
      {DIGITS.map((d) => (
        <Button
          key={d}
          size="sm"
          variant={value === d ? "secondary" : "outline"}
          aria-pressed={value === d}
          disabled={disabled}
          onPress={() => onValue(d)}
          className="min-w-9 tabular-nums"
        >
          {String(d)}
        </Button>
      ))}
      <Button size="sm" variant="outline" disabled={disabled || value === null} onPress={() => onValue(null)}>
        Clear
      </Button>
    </div>
  );
}

function VerdictNotice({ verdict }: { verdict: ExerciseVerdict }) {
  const unjudged = isUnjudged(verdict);
  const text =
    verdict.feedback ??
    (verdict.correct
      ? "Correct."
      : unjudged
        ? unjudgedMessage(verdict.reason)
        : verdict.reason
          ? `Not quite (${formatReason(verdict.reason)}).`
          : "Not quite. Check your answer and try again.");
  return (
    <Alert
      tone={verdict.correct ? "success" : unjudged ? "info" : "danger"}
      announce
      className="mx-auto w-full max-w-lg"
    >
      {text}
    </Alert>
  );
}

function columnCount(s: ColumnAdditionStimulus): number {
  if (s.op === "-") return String(s.terms[0]).length;
  const total = s.terms.reduce((acc, n) => acc + n, 0);
  return Math.max(...s.terms.map((t) => String(t).length), String(total).length);
}

function BarModelBoard({
  stimulus,
  value,
  onChange,
  onValidChange,
  resetToken,
  verdict,
  disabled,
  showInput,
  renderInput,
  label,
}: {
  stimulus: BarModelStimulus;
  value: BarModelResponse;
  onChange: (next: BarModelResponse) => void;
  onValidChange?: (valid: boolean) => void;
  resetToken?: string;
  verdict?: ExerciseVerdict | null;
  disabled: boolean;
  showInput: boolean;
  renderInput?: (ctx: ExerciseInputContext) => React.ReactNode;
  label?: string;
}) {
  const [active, setActive] = React.useState(true);
  const status = verdict ? (verdict.item_statuses?.[0] ?? (verdict.correct ? "correct" : "wrong")) : undefined;
  const interactive = !disabled;
  const handleValue = (next: number | string | null) => onChange({ value: typeof next === "number" ? next : null });
  return (
    <div className="grid justify-items-center gap-4">
      <BarModel
        whole={stimulus.whole}
        parts={stimulus.parts}
        equation={stimulus.equation ?? true}
        value={value.value}
        status={status}
        active={interactive && active}
        disabled={disabled}
        onSelectMissing={interactive ? () => setActive(true) : undefined}
        label={label}
        className="max-w-lg"
      />
      {interactive &&
        showInput &&
        (renderInput ? (
          renderInput({
            label: stimulus.whole === null ? "Missing whole" : "Missing part",
            value: value.value,
            allowDecimal: false,
            singleDigit: false,
            onValue: handleValue,
          })
        ) : (
          <NumericSlotInput
            key={resetToken}
            label={stimulus.whole === null ? "Missing whole" : "Missing part"}
            value={value.value}
            allowDecimal={false}
            disabled={disabled}
            onValue={handleValue}
            onValidChange={onValidChange}
          />
        ))}
    </div>
  );
}

function ColumnAdditionBoard({
  stimulus,
  value,
  onChange,
  verdict,
  disabled,
  showInput,
  renderInput,
  label,
}: {
  stimulus: ColumnAdditionStimulus;
  value: ColumnAdditionResponse;
  onChange: (next: ColumnAdditionResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled: boolean;
  showInput: boolean;
  renderInput?: (ctx: ExerciseInputContext) => React.ReactNode;
  label?: string;
}) {
  const cols = columnCount(stimulus);
  const checkCarries = stimulus.check_carries !== false && stimulus.op !== "-";
  const [target, setTarget] = React.useState<{ row: "answer" | "carry"; col: number }>({
    row: "answer",
    col: cols - 1,
  });
  const safeTarget: { row: "answer" | "carry"; col: number } = {
    row: target.row === "carry" && !checkCarries ? "answer" : target.row,
    col: Math.min(Math.max(target.col, 0), Math.max(0, cols - 1)),
  };

  const answer = Array.from({ length: cols }, (_, i) => value.digits[i] ?? null);
  const carries = checkCarries ? Array.from({ length: cols }, (_, i) => value.carries?.[i] ?? null) : undefined;
  const answerStatuses =
    verdict?.item_statuses && verdict.item_statuses.length === cols
      ? verdict.item_statuses
      : verdict
        ? Array.from({ length: cols }, () => (verdict.correct ? "correct" : "wrong"))
        : undefined;
  const carryStatuses =
    checkCarries && verdict?.carry_statuses && verdict.carry_statuses.length === cols
      ? verdict.carry_statuses
      : undefined;

  const interactive = !disabled;
  const currentCellValue =
    safeTarget.row === "carry" && carries ? (carries[safeTarget.col] ?? null) : (answer[safeTarget.col] ?? null);
  const setDigit = (next: number | string | null) => {
    const digit = typeof next === "number" && Number.isInteger(next) && next >= 0 && next <= 9 ? next : null;
    if (safeTarget.row === "carry" && carries) {
      const nextCarries = [...carries];
      nextCarries[safeTarget.col] = digit;
      onChange({ digits: answer, carries: nextCarries });
      return;
    }
    const nextDigits = [...answer];
    nextDigits[safeTarget.col] = digit;
    onChange({
      digits: nextDigits,
      ...(checkCarries ? { carries } : {}),
    });
  };

  return (
    <div className="grid justify-items-center gap-4">
      <ColumnSum
        {...(stimulus.op === "-"
          ? { top: stimulus.terms[0] ?? 0, bottom: stimulus.terms[1] ?? 0, op: stimulus.op }
          : { terms: stimulus.terms })}
        answer={answer}
        carries={carries}
        answerStatuses={answerStatuses}
        carryStatuses={carryStatuses}
        active={interactive && safeTarget.row === "answer" ? safeTarget.col : undefined}
        activeCarry={interactive && checkCarries && safeTarget.row === "carry" ? safeTarget.col : undefined}
        onSelectAnswer={interactive ? (col) => setTarget({ row: "answer", col }) : undefined}
        onSelectCarry={interactive && checkCarries ? (col) => setTarget({ row: "carry", col }) : undefined}
        disabled={disabled}
        label={label}
      />
      {interactive &&
        showInput &&
        (renderInput ? (
          renderInput({
            label: `${safeTarget.row === "carry" ? "Carry" : "Answer"} column ${safeTarget.col + 1}`,
            value: currentCellValue,
            allowDecimal: false,
            singleDigit: true,
            onValue: setDigit,
          })
        ) : (
          <DigitPad
            label={`Digits for ${safeTarget.row === "carry" ? "carry" : "answer"} column ${safeTarget.col + 1}`}
            value={currentCellValue}
            disabled={disabled}
            onValue={setDigit}
          />
        ))}
    </div>
  );
}

function MissingEquationBoard({
  stimulus,
  value,
  onChange,
  onValidChange,
  resetToken,
  verdict,
  disabled,
  showInput,
  renderInput,
  label,
}: {
  stimulus: MissingEquationStimulus;
  value: MissingEquationResponse;
  onChange: (next: MissingEquationResponse) => void;
  onValidChange?: (valid: boolean) => void;
  resetToken?: string;
  verdict?: ExerciseVerdict | null;
  disabled: boolean;
  showInput: boolean;
  renderInput?: (ctx: ExerciseInputContext) => React.ReactNode;
  label?: string;
}) {
  const [active, setActive] = React.useState(true);
  const status = verdict ? (verdict.item_statuses?.[0] ?? (verdict.correct ? "correct" : "wrong")) : undefined;
  const interactive = !disabled;
  const handleValue = (next: number | string | null) => onChange({ value: typeof next === "number" ? next : null });
  return (
    <div className="grid justify-items-center gap-4">
      <MissingEquation
        left={stimulus.left}
        op={stimulus.op}
        right={stimulus.right}
        result={stimulus.result}
        value={value.value}
        status={status}
        active={interactive && active}
        disabled={disabled}
        onSelectMissing={interactive ? () => setActive(true) : undefined}
        label={label}
      />
      {interactive &&
        showInput &&
        (renderInput ? (
          renderInput({
            label: "Missing number",
            value: value.value,
            allowDecimal: false,
            singleDigit: false,
            onValue: handleValue,
          })
        ) : (
          <NumericSlotInput
            key={resetToken}
            label="Missing number"
            value={value.value}
            allowDecimal={false}
            disabled={disabled}
            onValue={handleValue}
            onValidChange={onValidChange}
          />
        ))}
    </div>
  );
}

function FactFamilyBoard({
  stimulus,
  value,
  onChange,
  verdict,
  disabled,
  label,
}: {
  stimulus: FactFamilyStimulus;
  value: FactFamilyResponse;
  onChange: (next: FactFamilyResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled: boolean;
  label?: string;
}) {
  const count = stimulus.expected_count ?? defaultFactCount(stimulus.numbers);
  const equations = Array.from({ length: count }, (_, i) => value.equations[i] ?? { ...EMPTY_FACT_ROW });
  const [active, setActive] = React.useState<[number, FactFamilySlot] | null>([0, "left"]);
  const safeActive: [number, FactFamilySlot] | null =
    active !== null ? [Math.min(Math.max(active[0], 0), Math.max(0, count - 1)), active[1]] : null;
  const interactive = !disabled;

  const updateRow = (row: number, patch: Partial<FactFamilyEquation>) => {
    const next = equations.map((eq, i) => (i === row ? { ...eq, ...patch } : eq));
    onChange({ equations: next });
  };

  const handlePickNumber = (num: number) => {
    const targetRow = safeActive?.[0] ?? 0;
    const targetSlot: "left" | "right" | "result" = safeActive && safeActive[1] !== "op" ? safeActive[1] : "left";
    const updated = equations.map((eq, i) => (i === targetRow ? { ...eq, [targetSlot]: num } : eq));
    onChange({ equations: updated });

    // Advance focus to the next empty number slot so composing a full family takes one tap per number.
    const slotOrder = NUMBER_SLOTS;
    let nextActive: [number, FactFamilySlot] | null = null;
    for (let r = targetRow; r < count && !nextActive; r++) {
      const startIdx = r === targetRow ? slotOrder.indexOf(targetSlot) + 1 : 0;
      for (let s = startIdx; s < slotOrder.length; s++) {
        const slot = slotOrder[s]!;
        if (updated[r]![slot] === null) {
          nextActive = [r, slot];
          break;
        }
      }
    }
    setActive(nextActive ?? [targetRow, targetSlot]);
  };

  return (
    <FactFamily
      numbers={stimulus.numbers}
      expectedCount={count}
      equations={equations}
      statuses={verdict?.item_statuses}
      messages={verdict?.item_messages}
      active={interactive ? safeActive : null}
      disabled={disabled}
      onSelectSlot={interactive ? (row, slot) => setActive([row, slot]) : undefined}
      onOpChange={interactive ? (row, op: FactFamilyOp) => updateRow(row, { op }) : undefined}
      onPickNumber={interactive ? handlePickNumber : undefined}
      label={label}
    />
  );
}

function NumberPyramidBoard({
  stimulus,
  value,
  onChange,
  onValidChange,
  resetToken,
  verdict,
  disabled,
  showInput,
  renderInput,
  label,
}: {
  stimulus: NumberPyramidStimulus;
  value: NumberPyramidResponse;
  onChange: (next: NumberPyramidResponse) => void;
  onValidChange?: (valid: boolean) => void;
  resetToken?: string;
  verdict?: ExerciseVerdict | null;
  disabled: boolean;
  showInput: boolean;
  renderInput?: (ctx: ExerciseInputContext) => React.ReactNode;
  label?: string;
}) {
  const hidden = stimulus.hidden;
  const [activeIdx, setActiveIdx] = React.useState(0);
  const clampedIdx = hidden.length > 0 ? Math.min(activeIdx, hidden.length - 1) : -1;
  const activeCoord = clampedIdx >= 0 ? hidden[clampedIdx]! : null;
  const interactive = !disabled && hidden.length > 0;

  const valueMap: Record<string, number | null | undefined> = {};
  const statusMap: Record<string, "correct" | "wrong"> = {};
  hidden.forEach(([r, c], i) => {
    const key = `${r},${c}`;
    valueMap[key] = value.values[i] ?? null;
    const itemStatus = verdict?.item_statuses?.[i];
    if (itemStatus) statusMap[key] = itemStatus;
  });

  const handleValue = (next: number | string | null) => {
    if (clampedIdx < 0) return;
    const nextVals = hidden.map((_, i) => value.values[i] ?? null);
    nextVals[clampedIdx] = typeof next === "number" ? next : null;
    onChange({ values: nextVals });
  };

  return (
    <div className="grid justify-items-center gap-4">
      <NumberPyramid
        rows={stimulus.rows}
        values={valueMap}
        statuses={Object.keys(statusMap).length > 0 ? statusMap : undefined}
        active={interactive ? activeCoord : null}
        onSelectCell={
          interactive
            ? (row, col) => {
                const idx = hidden.findIndex(([r, c]) => r === row && c === col);
                if (idx >= 0) setActiveIdx(idx);
              }
            : undefined
        }
        label={label}
      />
      {interactive &&
        showInput &&
        activeCoord &&
        (renderInput ? (
          renderInput({
            label: `Row ${activeCoord[0] + 1}, brick ${activeCoord[1] + 1}`,
            value: value.values[clampedIdx] ?? null,
            allowDecimal: false,
            singleDigit: false,
            onValue: handleValue,
          })
        ) : (
          <NumericSlotInput
            key={`${resetToken ?? ""}:${activeCoord[0]},${activeCoord[1]}`}
            label={`Row ${activeCoord[0] + 1}, brick ${activeCoord[1] + 1}`}
            value={value.values[clampedIdx] ?? null}
            allowDecimal={false}
            disabled={disabled}
            onValue={handleValue}
            onValidChange={onValidChange}
          />
        ))}
    </div>
  );
}

function NumberSequenceBoard({
  stimulus,
  value,
  onChange,
  onValidChange,
  resetToken,
  verdict,
  disabled,
  showInput,
  renderInput,
  label,
}: {
  stimulus: NumberSequenceStimulus;
  value: NumberSequenceResponse;
  onChange: (next: NumberSequenceResponse) => void;
  onValidChange?: (valid: boolean) => void;
  resetToken?: string;
  verdict?: ExerciseVerdict | null;
  disabled: boolean;
  showInput: boolean;
  renderInput?: (ctx: ExerciseInputContext) => React.ReactNode;
  label?: string;
}) {
  const hidden = stimulus.hidden_indices;
  const useTenths = Boolean(stimulus.use_tenths);
  const [activeIdx, setActiveIdx] = React.useState(0);
  const clampedIdx = hidden.length > 0 ? Math.min(activeIdx, hidden.length - 1) : -1;
  const activeTerm = clampedIdx >= 0 ? hidden[clampedIdx]! : null;
  const interactive = !disabled && hidden.length > 0;

  const valueMap: Record<number, number | string | null | undefined> = {};
  const statusMap: Record<number, "correct" | "wrong"> = {};
  hidden.forEach((termIndex, i) => {
    valueMap[termIndex] = value.values[i] ?? null;
    const itemStatus = verdict?.item_statuses?.[i];
    if (itemStatus) statusMap[termIndex] = itemStatus;
  });

  const handleValue = (next: number | string | null) => {
    if (clampedIdx < 0) return;
    const nextVals = hidden.map((_, i) => value.values[i] ?? null);
    nextVals[clampedIdx] = next;
    onChange({ values: nextVals });
  };

  return (
    <div className="grid justify-items-center gap-4">
      <NumberSequence
        terms={stimulus.terms}
        values={valueMap}
        statuses={Object.keys(statusMap).length > 0 ? statusMap : undefined}
        active={interactive ? activeTerm : null}
        useTenths={useTenths}
        disabled={disabled}
        onSelectTerm={
          interactive
            ? (termIndex) => {
                const idx = hidden.indexOf(termIndex);
                if (idx >= 0) setActiveIdx(idx);
              }
            : undefined
        }
        label={label}
      />
      {interactive &&
        showInput &&
        activeTerm !== null &&
        (renderInput ? (
          renderInput({
            label: `Term ${activeTerm + 1}`,
            value: value.values[clampedIdx] ?? null,
            allowDecimal: useTenths,
            singleDigit: false,
            onValue: handleValue,
          })
        ) : (
          <NumericSlotInput
            key={`${resetToken ?? ""}:${activeTerm}`}
            label={`Term ${activeTerm + 1}`}
            value={value.values[clampedIdx] ?? null}
            allowDecimal={useTenths}
            disabled={disabled}
            onValue={handleValue}
            onValidChange={onValidChange}
          />
        ))}
    </div>
  );
}

function OperationChainBoard({
  stimulus,
  value,
  onChange,
  onValidChange,
  resetToken,
  verdict,
  disabled,
  showInput,
  renderInput,
  label,
}: {
  stimulus: OperationChainStimulus;
  value: OperationChainResponse;
  onChange: (next: OperationChainResponse) => void;
  onValidChange?: (valid: boolean) => void;
  resetToken?: string;
  verdict?: ExerciseVerdict | null;
  disabled: boolean;
  showInput: boolean;
  renderInput?: (ctx: ExerciseInputContext) => React.ReactNode;
  label?: string;
}) {
  const hidden = stimulus.hidden_indices;
  const [activeIdx, setActiveIdx] = React.useState(0);
  const clampedIdx = hidden.length > 0 ? Math.min(activeIdx, hidden.length - 1) : -1;
  const activeNode = clampedIdx >= 0 ? hidden[clampedIdx]! : null;
  const interactive = !disabled && hidden.length > 0;

  const valueMap: Record<number, number | null | undefined> = {};
  const statusMap: Record<number, "correct" | "wrong"> = {};
  hidden.forEach((nodeIndex, i) => {
    valueMap[nodeIndex] = value.values[i] ?? null;
    const itemStatus = verdict?.item_statuses?.[i];
    if (itemStatus) statusMap[nodeIndex] = itemStatus;
  });

  const handleValue = (next: number | string | null) => {
    if (clampedIdx < 0) return;
    const nextVals = hidden.map((_, i) => value.values[i] ?? null);
    nextVals[clampedIdx] = typeof next === "number" ? next : null;
    onChange({ values: nextVals });
  };

  return (
    <div className="grid justify-items-center gap-4">
      <OperationChain
        nodes={stimulus.nodes}
        operations={stimulus.operations}
        values={valueMap}
        statuses={Object.keys(statusMap).length > 0 ? statusMap : undefined}
        active={interactive ? activeNode : null}
        disabled={disabled}
        onSelectNode={
          interactive
            ? (nodeIndex) => {
                const idx = hidden.indexOf(nodeIndex);
                if (idx >= 0) setActiveIdx(idx);
              }
            : undefined
        }
        label={label}
      />
      {interactive &&
        showInput &&
        activeNode !== null &&
        (renderInput ? (
          renderInput({
            label: `Box ${activeNode + 1}`,
            value: value.values[clampedIdx] ?? null,
            allowDecimal: false,
            singleDigit: false,
            onValue: handleValue,
          })
        ) : (
          <NumericSlotInput
            key={`${resetToken ?? ""}:${activeNode}`}
            label={`Box ${activeNode + 1}`}
            value={value.values[clampedIdx] ?? null}
            allowDecimal={false}
            disabled={disabled}
            onValue={handleValue}
            onValidChange={onValidChange}
          />
        ))}
    </div>
  );
}

/** Dispatches a typed `RoundTemplate` / `strata_python.maths` `stimulus` payload onto the matching interactive board with uniform `onChange`, `onSubmit`, and `verdict` props. */
export function ExerciseBoard({
  stimulus,
  value,
  defaultValue,
  onChange,
  onSubmit,
  submitLabel = "Check",
  verdict = null,
  disabled = false,
  showInput = true,
  renderInput,
  registry,
  fallback,
  resetKey,
  label,
  game,
  privacyGuaranteed,
  recognise,
  values,
  art,
  recorder,
  onUnavailable,
  headed,
  className,
}: ExerciseBoardProps) {
  const Custom = lookupRegistry(registry, stimulus.kind);
  const Mep = Custom ? undefined : mepBoard(stimulus.kind);
  const key = stableStimulusKey(stimulus, resetKey);
  const resetToken = typeof key === "string" ? key : undefined;
  const resolveDefault = () => defaultValue ?? (Custom || Mep ? undefined : defaultResponse(stimulus));

  const [draftState, setDraftState] = React.useState<{ key: string | ExerciseStimulus; draft: unknown }>(() => ({
    key,
    draft: resolveDefault(),
  }));
  const [inputValid, setInputValid] = React.useState(true);
  const handleValidChange = React.useCallback((valid: boolean) => setInputValid(valid), []);

  const internal = draftState.key === key ? draftState.draft : resolveDefault();
  const current = value !== undefined ? value : internal;
  const update = (next: unknown) => {
    if (value === undefined) setDraftState({ key, draft: next });
    onChange?.(next);
  };

  // An unjudged answer is finished but not wrong: the board is locked without marks and the notice below says so.
  const hidden = hidesVerdict(stimulus.kind, verdict);
  const boardVerdict = hidden ? null : verdict;
  const boardDisabled = disabled || hidden;

  let board: React.ReactNode;

  if (Mep) {
    board = (
      // Keyed by round: these boards hold their own draft, which must not carry into the next one.
      <React.Fragment key={typeof key === "string" ? key : stimulus.kind}>
        {Mep.render({
          stimulus,
          value: current,
          onChange: update,
          onSubmit,
          submitLabel,
          verdict: boardVerdict,
          disabled: boardDisabled,
          game,
          label,
          privacyGuaranteed,
          recognise,
          values,
          art,
          recorder,
          onUnavailable,
        })}
      </React.Fragment>
    );
  } else if (Custom) {
    board = (
      <Custom
        stimulus={stimulus as CustomExerciseStimulus}
        value={current}
        // An app's own renderer keeps the verdict and decides about another try itself.
        onChange={disabled ? undefined : update}
        verdict={verdict}
        disabled={disabled}
        label={label}
      />
    );
  } else {
    switch (stimulus.kind) {
      case "bar_model":
        board = (
          <BarModelBoard
            stimulus={stimulus as BarModelStimulus}
            value={(current as BarModelResponse | undefined) ?? (defaultResponse(stimulus) as BarModelResponse)}
            onChange={update}
            onValidChange={handleValidChange}
            resetToken={resetToken}
            verdict={boardVerdict}
            disabled={boardDisabled}
            showInput={showInput}
            renderInput={renderInput}
            label={label}
          />
        );
        break;
      case "column_addition":
        board = (
          <ColumnAdditionBoard
            stimulus={stimulus as ColumnAdditionStimulus}
            value={
              (current as ColumnAdditionResponse | undefined) ?? (defaultResponse(stimulus) as ColumnAdditionResponse)
            }
            onChange={update}
            verdict={boardVerdict}
            disabled={boardDisabled}
            showInput={showInput}
            renderInput={renderInput}
            label={label}
          />
        );
        break;
      case "comparison_signs": {
        const s = stimulus as ComparisonSignsStimulus;
        const v =
          (current as ComparisonSignsResponse | undefined) ?? (defaultResponse(stimulus) as ComparisonSignsResponse);
        board = (
          <ComparisonSigns
            values={s.values}
            signs={v.signs}
            statuses={boardVerdict?.item_statuses}
            onChange={boardDisabled ? undefined : (signs) => update({ signs } satisfies ComparisonSignsResponse)}
            disabled={boardDisabled}
            label={label}
          />
        );
        break;
      }
      case "fact_family":
        board = (
          <FactFamilyBoard
            stimulus={stimulus as FactFamilyStimulus}
            value={(current as FactFamilyResponse | undefined) ?? (defaultResponse(stimulus) as FactFamilyResponse)}
            onChange={update}
            verdict={boardVerdict}
            disabled={boardDisabled}
            label={label}
          />
        );
        break;
      case "fraction_shading": {
        const s = stimulus as FractionShadingStimulus;
        const v =
          (current as FractionShadingResponse | undefined) ?? (defaultResponse(stimulus) as FractionShadingResponse);
        board = (
          <FractionShading
            cells={s.cells}
            numerator={s.numerator}
            denominator={s.denominator}
            arrangements={s.arrangements ?? 1}
            selections={v.selections}
            statuses={boardVerdict?.item_statuses}
            messages={boardVerdict?.item_messages}
            onChange={
              boardDisabled ? undefined : (selections) => update({ selections } satisfies FractionShadingResponse)
            }
            disabled={boardDisabled}
            label={label}
          />
        );
        break;
      }
      case "missing_equation":
        board = (
          <MissingEquationBoard
            stimulus={stimulus as MissingEquationStimulus}
            value={
              (current as MissingEquationResponse | undefined) ?? (defaultResponse(stimulus) as MissingEquationResponse)
            }
            onChange={update}
            onValidChange={handleValidChange}
            resetToken={resetToken}
            verdict={boardVerdict}
            disabled={boardDisabled}
            showInput={showInput}
            renderInput={renderInput}
            label={label}
          />
        );
        break;
      case "number_pyramid":
        board = (
          <NumberPyramidBoard
            stimulus={stimulus as NumberPyramidStimulus}
            value={
              (current as NumberPyramidResponse | undefined) ?? (defaultResponse(stimulus) as NumberPyramidResponse)
            }
            onChange={update}
            onValidChange={handleValidChange}
            resetToken={resetToken}
            verdict={boardVerdict}
            disabled={boardDisabled}
            showInput={showInput}
            renderInput={renderInput}
            label={label}
          />
        );
        break;
      case "number_sequence":
        board = (
          <NumberSequenceBoard
            stimulus={stimulus as NumberSequenceStimulus}
            value={
              (current as NumberSequenceResponse | undefined) ?? (defaultResponse(stimulus) as NumberSequenceResponse)
            }
            onChange={update}
            onValidChange={handleValidChange}
            resetToken={resetToken}
            verdict={boardVerdict}
            disabled={boardDisabled}
            showInput={showInput}
            renderInput={renderInput}
            label={label}
          />
        );
        break;
      case "operation_chain":
        board = (
          <OperationChainBoard
            stimulus={stimulus as OperationChainStimulus}
            value={
              (current as OperationChainResponse | undefined) ?? (defaultResponse(stimulus) as OperationChainResponse)
            }
            onChange={update}
            onValidChange={handleValidChange}
            resetToken={resetToken}
            verdict={boardVerdict}
            disabled={boardDisabled}
            showInput={showInput}
            renderInput={renderInput}
            label={label}
          />
        );
        break;
      default:
        board = fallback ? (
          fallback(stimulus)
        ) : (
          <EmptyState title="Unsupported exercise">
            {`No board is registered for stimulus kind “${stimulus.kind}”.`}
          </EmptyState>
        );
    }
  }

  return (
    <div data-stimulus-kind={stimulus.kind} className={cn("grid w-full gap-4", className)}>
      <HeadedContext.Provider value={headed}>{board}</HeadedContext.Provider>
      {verdict && (!Mep?.saysVerdict || hidden) && <VerdictNotice verdict={verdict} />}
      {onSubmit && (Custom || BUILT_IN_STIMULUS_KINDS.includes(stimulus.kind as MepMathsStimulus["kind"])) && (
        <div className="flex justify-center">
          <Button
            variant="default"
            size="lg"
            disabled={(Custom ? disabled : boardDisabled) || !inputValid}
            onPress={() => onSubmit(current)}
          >
            {submitLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Narrowly typed alias of `ExerciseBoard` covering all nine built-in `strata_python.maths` stimulus kinds. */
export function MepMathsBoard<K extends keyof MepMathsResponseMap = keyof MepMathsResponseMap>(
  props: MepMathsBoardProps<K>,
) {
  return (
    <ExerciseBoard
      {...(props as unknown as ExerciseBoardProps)}
      stimulus={props.stimulus}
      value={props.value}
      defaultValue={props.defaultValue}
      onChange={props.onChange as ((next: unknown) => void) | undefined}
      onSubmit={props.onSubmit as ((response: unknown) => void) | undefined}
    />
  );
}

/** The nine slot-board `strata_python.maths` kinds `MepMathsBoard` is typed for; `MEP_BOARD_KINDS` lists the rest. */
export const BUILT_IN_STIMULUS_KINDS: readonly MepMathsStimulus["kind"][] = [
  "bar_model",
  "column_addition",
  "comparison_signs",
  "fact_family",
  "fraction_shading",
  "missing_equation",
  "number_pyramid",
  "number_sequence",
  "operation_chain",
];
