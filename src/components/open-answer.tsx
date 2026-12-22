import * as React from "react";
import { ToggleButton, ToggleButtonGroup } from "react-aria-components";
import { cn } from "../lib/utils";
import type { SceneData } from "../lib/scene";
import { Button } from "./button";
import { Field, Input, NativeSelect } from "./field";
import { PictureScene } from "./picture-scene";
import { Status, type Tone } from "./status";

// Own-choice and open answers (the `rubric-marker` MEP component, `strata_python.rubric`): choices, a typed or spoken
// answer, a table of numbers, or "I did it". It collects and reports; the server marks. Shaped that way because:
// - The stimulus carries only what to draw, so nothing on screen can give the answer away.
// - Speech recognition is not the board's: the app passes `renderSpeech`, which calls back with the words and how sure it
//   is. Without one, or when the app cannot hear, the pupil types (and `offer_choices` shows the choices again).
// - A spoken answer counts attempts so the server can ask once more before offering choices.
// - A private question says nothing is saved.
// - `answered` and `unscored` thank and never judge; `incorrect` is "Not yet", never red.

/** One blank in a table of numbers or words. */
export type OpenAnswerSlot = { id: string; type?: "int" | "op" | "word"; min?: number; max?: number };
/** `strata.maths.rubric_marker@1` stimulus payload. */
export type RubricStimulus = {
  kind: "rubric";
  instruction: string;
  input: "choice" | "number" | "text" | "speech" | "slots" | "completion";
  choices?: readonly string[];
  multiple?: boolean;
  slots?: readonly OpenAnswerSlot[];
  rows?: number;
  private?: boolean;
  scene?: SceneData;
};
/** A response as `strata_python.rubric.mark` reads it. */
export type RubricResponse =
  | { input: "choice"; selected: string[] }
  | { input: "number" | "text"; text: string }
  | { input: "speech"; text: string; confidence: number; attempt: number }
  | { input: "slots"; rows: Record<string, number | string | null>[] }
  | { input: "completion"; done: boolean; by: "adult" | "pupil" };
/** The server's mark, for feedback. */
export type RubricVerdict = {
  status: "correct" | "incorrect" | "partial" | "answered" | "unsure" | "unscored";
  feedback?: string;
  reason?: string | null;
};
/** Props of `OpenAnswerBoard`. */
export type OpenAnswerBoardProps = {
  stimulus: RubricStimulus;
  /** An answer to start from (a review of a saved one); read once, when the board appears. */
  defaultValue?: RubricResponse;
  onChange?: (response: RubricResponse) => void;
  onSubmit?: (response: RubricResponse) => void;
  verdict?: RubricVerdict | null;
  disabled?: boolean;
  /** The app's microphone control; it calls `heard` with the words and a 0 to 1 confidence. */
  renderSpeech?: (heard: (text: string, confidence: number) => void, disabled: boolean) => React.ReactNode;
  /** Who presses "I did it". */
  completedBy?: "adult" | "pupil";
  className?: string;
};

const WORDS: Record<RubricVerdict["status"], [string, Tone]> = {
  correct: ["Right", "success"],
  partial: ["Some are right", "neutral"],
  incorrect: ["Not yet", "neutral"],
  answered: ["Thank you", "info"],
  unscored: ["Thank you", "info"],
  unsure: ["Not sure", "neutral"],
};

const CHOICE =
  "type-body min-h-12 min-w-12 cursor-pointer rounded-control border-2 border-border bg-card px-4 text-card-foreground outline-offset-2 transition-state press selected:border-info selected:bg-info-subtle selected:ring-2 selected:ring-info disabled:cursor-default disabled:opacity-50";

/** A question with a free or chosen answer: choices, typing, speech, a table of blanks or "I did it". */
export function OpenAnswerBoard({
  stimulus,
  defaultValue,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  renderSpeech,
  completedBy = "pupil",
  className,
}: OpenAnswerBoardProps) {
  const locked = disabled || verdict?.status === "correct" || verdict?.status === "answered";
  const signature = JSON.stringify(stimulus);
  const [picked, setPicked] = React.useState<string[]>(() =>
    defaultValue?.input === "choice" ? defaultValue.selected : [],
  );
  const [text, setText] = React.useState(() =>
    defaultValue?.input === "number" || defaultValue?.input === "text" ? defaultValue.text : "",
  );
  const [cells, setCells] = React.useState<Record<string, string>>(() =>
    defaultValue?.input === "slots"
      ? Object.fromEntries(
          defaultValue.rows.flatMap((row, r) =>
            Object.entries(row).map(([id, v]) => [`${r}:${id}`, v === null ? "" : String(v)]),
          ),
        )
      : {},
  );
  const [said, setSaid] = React.useState<{ text: string; confidence: number; attempt: number } | null>(() =>
    defaultValue?.input === "speech" ? defaultValue : null,
  );
  const attempts = React.useRef(0);
  const shownFor = React.useRef(signature);
  React.useEffect(() => {
    if (shownFor.current === signature) return;
    shownFor.current = signature;
    setPicked([]);
    setText("");
    setCells({});
    setSaid(null);
    attempts.current = 0;
  }, [signature]);

  const rows = Math.max(1, Math.min(30, stimulus.rows ?? 1));
  const slots = stimulus.slots ?? [];
  const showChoices =
    !!stimulus.choices?.length && (stimulus.input === "choice" || verdict?.reason === "offer_choices");

  const rowsFrom = (values: Record<string, string>) =>
    Array.from({ length: rows }, (_, r) =>
      Object.fromEntries(
        slots.map((s) => {
          const raw = (values[`${r}:${s.id}`] ?? "").trim();
          const value = raw === "" ? null : s.type !== "word" && /^-?\d{1,6}$/.test(raw) ? Number(raw) : raw;
          return [s.id, value];
        }),
      ),
    );

  const build = (
    next: { picked?: string[]; text?: string; cells?: Record<string, string> } = {},
  ): RubricResponse | null => {
    const chosen = next.picked ?? picked;
    const typed = next.text ?? text;
    if (showChoices && chosen.length) return { input: "choice", selected: chosen };
    if (stimulus.input === "slots") {
      const values = next.cells ?? cells;
      return Object.values(values).some((v) => v.trim()) ? { input: "slots", rows: rowsFrom(values) } : null;
    }
    if (stimulus.input === "speech" && said && next.text === undefined && !typed) return { input: "speech", ...said };
    if (typed.trim()) return { input: stimulus.input === "number" ? "number" : "text", text: typed };
    return null;
  };
  const changed = (next: Parameters<typeof build>[0]) => {
    // Clearing is an edit too: the parent must not go on holding what was rubbed out.
    onChange?.(build(next) ?? blank(next?.cells ?? cells));
  };
  const blank = (values: Record<string, string>): RubricResponse => {
    if (showChoices && stimulus.input === "choice") return { input: "choice", selected: [] };
    if (stimulus.input === "slots") return { input: "slots", rows: rowsFrom(values) };
    return { input: stimulus.input === "number" ? "number" : "text", text: "" };
  };
  const heard = (words: string, confidence: number) => {
    attempts.current += 1;
    const next = { text: words.slice(0, 500), confidence, attempt: attempts.current };
    setSaid(next);
    setText("");
    onChange?.({ input: "speech", ...next });
  };
  const response = build();
  const typing =
    !showChoices && (stimulus.input === "text" || stimulus.input === "number" || stimulus.input === "speech");

  return (
    <div className={cn("grid w-full min-w-0 gap-4", className)}>
      <p className="type-body">{stimulus.instruction}</p>
      {stimulus.scene && <PictureScene scene={stimulus.scene} alt="Picture for the question" disabled />}
      {showChoices && (
        <ToggleButtonGroup
          aria-label="Choices"
          selectionMode={stimulus.multiple ? "multiple" : "single"}
          selectedKeys={picked}
          isDisabled={locked}
          onSelectionChange={(keys) => {
            const next = [...keys].map(String);
            setPicked(next);
            changed({ picked: next });
          }}
          className="flex flex-wrap gap-2"
        >
          {stimulus.choices!.map((c) => (
            <ToggleButton key={c} id={c} className={CHOICE}>
              {c}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      )}
      {stimulus.input === "speech" && renderSpeech?.(heard, locked)}
      {said && (
        <p role="status" className="type-body">
          I heard: {said.text}
        </p>
      )}
      {typing && (
        <Field label={stimulus.input === "speech" ? "Or type your answer" : "Your answer"}>
          <Input
            value={text}
            disabled={locked}
            inputMode={stimulus.input === "number" ? "numeric" : "text"}
            maxLength={500}
            autoComplete="off"
            className="h-12"
            onChange={(e) => {
              setText(e.target.value);
              setSaid(null);
              changed({ text: e.target.value });
            }}
          />
        </Field>
      )}
      {stimulus.input === "slots" && (
        <div className="grid gap-3">
          {Array.from({ length: rows }, (_, r) => (
            <div key={r} role="group" aria-label={`Answer ${r + 1}`} className="flex flex-wrap items-end gap-2">
              {slots.map((s) => {
                const key = `${r}:${s.id}`;
                const set = (v: string) => {
                  const next = { ...cells, [key]: v };
                  setCells(next);
                  changed({ cells: next });
                };
                return (
                  <Field key={s.id} label={rows > 1 ? `${s.id} ${r + 1}` : s.id} className="w-24">
                    {s.type === "op" ? (
                      <NativeSelect value={cells[key] ?? ""} disabled={locked} onChange={(e) => set(e.target.value)}>
                        <option value="">…</option>
                        <option value="+">+</option>
                        <option value="-">−</option>
                      </NativeSelect>
                    ) : (
                      <Input
                        value={cells[key] ?? ""}
                        disabled={locked}
                        inputMode={s.type === "word" ? "text" : "numeric"}
                        maxLength={40}
                        className="h-12"
                        onChange={(e) => set(e.target.value)}
                      />
                    )}
                  </Field>
                );
              })}
            </div>
          ))}
        </div>
      )}
      {stimulus.input === "completion" && (
        <Button
          size="lg"
          variant="default"
          className="justify-self-start"
          disabled={locked}
          onClick={() => {
            const done: RubricResponse = { input: "completion", done: true, by: completedBy };
            onChange?.(done);
            onSubmit?.(done);
          }}
        >
          I did it
        </Button>
      )}
      {stimulus.private && <p className="type-body-sm text-muted-foreground">Your answer is not saved.</p>}
      {verdict && (
        <div role="status" className="grid justify-items-start gap-1">
          <Status tone={WORDS[verdict.status][1]}>{WORDS[verdict.status][0]}</Status>
          {verdict.feedback && <p className="type-body">{verdict.feedback}</p>}
        </div>
      )}
      {onSubmit && stimulus.input !== "completion" && (
        <Button
          variant="default"
          size="lg"
          className="justify-self-start"
          disabled={locked || !response}
          onClick={() => response && onSubmit(response)}
        >
          Check
        </Button>
      )}
    </div>
  );
}
