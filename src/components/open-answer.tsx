import * as React from "react";
import { X } from "lucide-react";
import { ToggleButton, ToggleButtonGroup } from "react-aria-components";
import { cn } from "../lib/utils";
import type { SceneData } from "../lib/scene";
import { useSayOnShow } from "../query/clips";
import { Button, IconButton } from "./button";
import { Field, Input, NativeSelect } from "./field";
import { PictureScene } from "./picture-scene";
import { scenePatterns, sceneNodeArt } from "./picture-scene-art";
import { SayAgain } from "./say-again";
import { DrawingAnswer, type DrawnStroke } from "./drawing-answer";
import { Status, type Tone } from "./status";
import { useAdopt } from "./use-draft";

// Own-choice and open answers (the `rubric-marker` MEP component, `strata_python.rubric`): choices, a typed or spoken
// answer, a table of numbers, or "I did it". It collects and reports; the server marks. Shaped that way because:
// - The stimulus carries only what to draw, so nothing on screen can give the answer away.
// - Speech recognition is not the board's: the app passes `renderSpeech`, which calls back with the words and how sure it
//   is. Without one, or when the app cannot hear, the pupil types (and `offer_choices` shows the choices again).
// - A spoken answer counts attempts so the server can ask once more before offering choices.
// - A private question's answer is never reported as a draft, only on Check. Whether it is then kept is the app's doing,
//   so "Your answer is not saved" shows only when the app says so (`privacyGuaranteed`).
// - `answered` and `unscored` thank and never judge; `incorrect` is "Not yet", never red.
// - The question is read aloud once and on request. A choice can carry a picture, for a child who cannot read it yet.
// - From the second Check the response says `attempt`, so the server can show one valid answer.
// - A drawing is made on `SketchPad` with pen, finger or mouse, or by joining dots, which works from the keyboard.
// - Where the number of answers is what the pupil must find (`add_rows`), the table starts with one row and grows, so
//   the screen never gives a count away. Every row is sent; the server ignores blank ones and takes at most 30.
// - A sign and a word with `choices` are tapped, not typed. `keys` puts symbols a tablet keyboard hides beside the box.

/** One blank in a table of numbers or words. */
export type OpenAnswerSlot = {
  id: string;
  /** `op` picks + or −, `sign` picks <, > or =. */
  type?: "int" | "op" | "word" | "sign";
  min?: number;
  max?: number;
  /** A `word` blank tapped from these rather than typed. */
  choices?: readonly string[];
};
/** `strata.maths.rubric_marker@1` stimulus payload. */
export type RubricStimulus = {
  kind: "rubric";
  instruction: string;
  input: "choice" | "number" | "text" | "speech" | "slots" | "completion" | "drawing";
  choices?: readonly string[];
  /** A picture-scene object kind for a choice. */
  choice_pictures?: Readonly<Record<string, string>>;
  multiple?: boolean;
  slots?: readonly OpenAnswerSlot[];
  rows?: number;
  /** In place of `rows`: one row to start, and the pupil adds more. */
  add_rows?: boolean;
  /** Symbol keys beside the text box; the answer is then at most 120 characters. */
  keys?: readonly string[];
  private?: boolean;
  scene?: SceneData;
};
/** A response as `strata_python.rubric.mark` reads it. */
export type RubricResponse = (
  | { input: "choice"; selected: string[] }
  | { input: "number" | "text"; text: string }
  | { input: "speech"; text: string; confidence: number; attempt: number }
  | { input: "slots"; rows: Record<string, number | string | null>[] }
  | { input: "completion"; done: boolean; by: "adult" | "pupil" }
  | { input: "drawing"; strokes: DrawnStroke[] }
) & { attempt?: number };
/** The server's mark, for feedback. */
export type RubricVerdict = {
  status: "correct" | "incorrect" | "partial" | "answered" | "unsure" | "unscored";
  feedback?: string;
  reason?: string | null;
};
/** Props of `OpenAnswerBoard`. */
export type OpenAnswerBoardProps = {
  stimulus: RubricStimulus;
  /** The answer shown, when the app holds it: a change the board did not report replaces what is on screen. */
  value?: RubricResponse;
  /** An answer to start from (a review of a saved one); read once, when the board appears. */
  defaultValue?: RubricResponse;
  /** The app promises to neither keep nor log a private answer; only then does the board tell the pupil so. */
  privacyGuaranteed?: boolean;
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
  "type-body min-h-(--control-h-touch) min-w-(--control-h-touch) cursor-pointer rounded-control border-2 border-border bg-card px-4 text-card-foreground outline-offset-2 transition-state press selected:border-info selected:bg-info-subtle selected:ring-2 selected:ring-info disabled:cursor-default disabled:opacity-50";

function ChoicePicture({ kind }: { kind: string }) {
  const prefix = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const node = { id: "n", type: "object" as const, at: [0, 0] as const, size: 80, props: { kind } };
  return (
    <svg viewBox="-45 -45 90 90" aria-hidden data-picture={kind} className="block size-16">
      {scenePatterns(prefix)}
      {sceneNodeArt({ nodes: [node] }, node, prefix)}
    </svg>
  );
}

const SIGNS = ["<", ">", "="] as const;
const SYMBOL_NAMES: Record<string, string> = {
  ".": "full stop",
  ",": "comma",
  "+": "plus",
  "-": "minus",
  "×": "times",
  "÷": "divided by",
  "<": "less than",
  ">": "greater than",
  "=": "equals",
};
const MAX_ROWS = 30;
const MAX_KEYED = 120;

/** One blank tapped rather than typed. Tapping the chosen one again clears it. */
function Picker({
  label,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid min-w-0 gap-1">
      <span aria-hidden className="type-label">
        {label}
      </span>
      <ToggleButtonGroup
        aria-label={label}
        selectionMode="single"
        selectedKeys={options.includes(value) ? [value] : []}
        isDisabled={disabled}
        onSelectionChange={(keys) => onChange(String([...keys][0] ?? ""))}
        className="flex flex-wrap gap-2"
      >
        {options.map((o) => (
          <ToggleButton key={o} id={o} aria-label={SYMBOL_NAMES[o]} className={CHOICE}>
            {o}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </div>
  );
}

const rowCountOf = (r: RubricResponse | undefined) =>
  r?.input === "slots" ? Math.max(1, Math.min(MAX_ROWS, r.rows.length)) : 1;
const strokesOf = (r: RubricResponse | undefined) => (r?.input === "drawing" ? r.strokes : []);
const pickedOf = (r: RubricResponse | undefined) => (r?.input === "choice" ? r.selected : []);
const textOf = (r: RubricResponse | undefined) => (r?.input === "number" || r?.input === "text" ? r.text : "");
const saidOf = (r: RubricResponse | undefined) =>
  r?.input === "speech" ? { text: r.text, confidence: r.confidence, attempt: r.attempt } : null;
const cellsOf = (r: RubricResponse | undefined): Record<string, string> =>
  r?.input === "slots"
    ? Object.fromEntries(
        r.rows.flatMap((row, i) => Object.entries(row).map(([id, v]) => [`${i}:${id}`, v === null ? "" : String(v)])),
      )
    : {};

/** A question with a free or chosen answer: choices, typing, speech, a table of blanks or "I did it". */
export function OpenAnswerBoard({
  stimulus,
  value,
  defaultValue,
  privacyGuaranteed = false,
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
  const [start] = React.useState(() => value ?? defaultValue);
  const [picked, setPicked] = React.useState(() => pickedOf(start));
  const [text, setText] = React.useState(() => textOf(start));
  const [cells, setCells] = React.useState(() => cellsOf(start));
  const [added, setAdded] = React.useState(() => rowCountOf(start));
  const box = React.useRef<HTMLInputElement>(null);
  const caret = React.useRef<number | null>(null);
  // The row to move to once the table has changed: a removed or vanished button must not drop focus to the page.
  const moveTo = React.useRef<number | null>(null);
  const table = React.useRef<HTMLDivElement>(null);
  const [notice, setNotice] = React.useState("");
  React.useLayoutEffect(() => {
    if (moveTo.current === null) return;
    const row = table.current?.querySelectorAll("[data-row]")[moveTo.current];
    row?.querySelector<HTMLElement>("input, select, button")?.focus();
    moveTo.current = null;
  });
  React.useLayoutEffect(() => {
    if (caret.current === null) return;
    box.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });
  const [said, setSaid] = React.useState(() => saidOf(start));
  const [strokes, setStrokes] = React.useState<DrawnStroke[]>(() => strokesOf(start));
  // Counts the times the drawing was replaced from outside, so the pad starts again from the new lines.
  const [sheet, setSheet] = React.useState(0);
  const checks = React.useRef(0);
  useSayOnShow(stimulus.instruction);
  const adopted = useAdopt(value, (next) => {
    setPicked(pickedOf(next));
    setText(textOf(next));
    setCells(cellsOf(next));
    setAdded(rowCountOf(next));
    setSaid(saidOf(next));
    setStrokes(strokesOf(next));
    setSheet((n) => n + 1);
  });
  // A private answer leaves the board only when the pupil presses Check or "I did it": never as a draft.
  const report = (next: RubricResponse) => {
    if (stimulus.private) return;
    adopted(next);
    onChange?.(next);
  };
  const attempts = React.useRef(0);
  const shownFor = React.useRef(signature);
  React.useEffect(() => {
    if (shownFor.current === signature) return;
    shownFor.current = signature;
    setPicked([]);
    setText("");
    setCells({});
    setAdded(1);
    setSaid(null);
    setStrokes([]);
    setSheet((n) => n + 1);
    attempts.current = 0;
    checks.current = 0;
  }, [signature]);

  const rows = stimulus.add_rows ? added : Math.max(1, Math.min(MAX_ROWS, stimulus.rows ?? 1));
  const slots = stimulus.slots ?? [];
  const showChoices =
    !!stimulus.choices?.length && (stimulus.input === "choice" || verdict?.reason === "offer_choices");

  const rowsFrom = (values: Record<string, string>, count = rows) =>
    Array.from({ length: count }, (_, r) =>
      Object.fromEntries(
        slots.map((s) => {
          const raw = (values[`${r}:${s.id}`] ?? "").trim();
          const value = raw === "" ? null : s.type !== "word" && /^-?\d{1,6}$/.test(raw) ? Number(raw) : raw;
          return [s.id, value];
        }),
      ),
    );

  const build = (
    next: { picked?: string[]; text?: string; cells?: Record<string, string>; count?: number } = {},
  ): RubricResponse | null => {
    const chosen = next.picked ?? picked;
    const typed = next.text ?? text;
    if (stimulus.input === "drawing") return strokes.length ? { input: "drawing", strokes } : null;
    if (showChoices && chosen.length) return { input: "choice", selected: chosen };
    if (stimulus.input === "slots") {
      const values = next.cells ?? cells;
      return Object.values(values).some((v) => v.trim())
        ? { input: "slots", rows: rowsFrom(values, next.count) }
        : null;
    }
    if (stimulus.input === "speech" && said && next.text === undefined && !typed) return { input: "speech", ...said };
    if (typed.trim()) return { input: stimulus.input === "number" ? "number" : "text", text: typed };
    return null;
  };
  const changed = (next: Parameters<typeof build>[0]) => {
    // Clearing is an edit too: the parent must not go on holding what was rubbed out.
    report(build(next) ?? blank(next?.cells ?? cells, next?.count));
  };
  const blank = (values: Record<string, string>, count?: number): RubricResponse => {
    if (showChoices && stimulus.input === "choice") return { input: "choice", selected: [] };
    if (stimulus.input === "slots") return { input: "slots", rows: rowsFrom(values, count) };
    return { input: stimulus.input === "number" ? "number" : "text", text: "" };
  };
  const heard = (words: string, confidence: number) => {
    attempts.current += 1;
    const next = { text: words.slice(0, 500), confidence, attempt: attempts.current };
    setSaid(next);
    setText("");
    report({ input: "speech", ...next });
  };
  const type = (value: string) => {
    setText(value);
    setSaid(null);
    changed({ text: value });
  };
  // A symbol key writes where the cursor is, over anything selected, and leaves the cursor after it.
  const press = (symbol: string, pointer: string) => {
    const from = box.current?.selectionStart ?? text.length;
    const to = box.current?.selectionEnd ?? from;
    const next = text.slice(0, from) + symbol + text.slice(to);
    if (next.length > MAX_KEYED) return;
    // A finger or mouse goes back to the box, so a tablet keeps its keyboard up; a key user stays on the symbol.
    if (pointer !== "keyboard" && pointer !== "virtual") box.current?.focus();
    else setNotice(`${SYMBOL_NAMES[symbol] ?? symbol} added`);
    if (next === text) return box.current?.setSelectionRange(from + symbol.length, from + symbol.length);
    caret.current = from + symbol.length;
    type(next);
  };
  const removeRow = (gone: number) => {
    const next: Record<string, string> = {};
    for (const [key, v] of Object.entries(cells)) {
      const at = key.indexOf(":");
      const r = Number(key.slice(0, at));
      if (r !== gone) next[`${r > gone ? r - 1 : r}${key.slice(at)}`] = v;
    }
    setCells(next);
    setAdded(rows - 1);
    setNotice(`Answer ${gone + 1} removed`);
    moveTo.current = Math.min(gone, rows - 2);
    changed({ cells: next, count: rows - 1 });
  };
  const response = build();
  const typing =
    !showChoices && (stimulus.input === "text" || stimulus.input === "number" || stimulus.input === "speech");

  return (
    <div className={cn("grid w-full min-w-0 gap-4", className)}>
      <div className="flex items-center gap-2">
        <SayAgain text={stimulus.instruction} />
        <p className="type-body">{stimulus.instruction}</p>
      </div>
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
              {stimulus.choice_pictures?.[c] ? (
                <span className="grid justify-items-center gap-1 py-2">
                  <ChoicePicture kind={stimulus.choice_pictures[c]} />
                  {c}
                </span>
              ) : (
                c
              )}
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
        <div className="grid gap-2">
          <Field label={stimulus.input === "speech" ? "Or type your answer" : "Your answer"}>
            <Input
              ref={box}
              value={text}
              disabled={locked}
              inputMode={stimulus.input === "number" ? "numeric" : "text"}
              maxLength={stimulus.keys ? MAX_KEYED : 500}
              autoComplete="off"
              className="h-(--control-h-touch)"
              onChange={(e) => type(e.target.value)}
            />
          </Field>
          {!!stimulus.keys?.length && (
            <div role="group" aria-label="Symbols" className="flex flex-wrap gap-2">
              {stimulus.keys.map((k) => (
                <Button
                  key={k}
                  aria-label={SYMBOL_NAMES[k] ?? k}
                  disabled={locked}
                  className="type-body h-(--control-h-touch) min-w-(--control-h-touch)"
                  onPress={(e) => press(k, e.pointerType)}
                >
                  {k}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
      {stimulus.input === "slots" && (
        <div ref={table} className="grid gap-3">
          {Array.from({ length: rows }, (_, r) => (
            <div
              key={r}
              data-row
              role="group"
              aria-label={`Answer ${r + 1}`}
              className="flex flex-wrap items-end gap-2"
            >
              {slots.map((s) => {
                const key = `${r}:${s.id}`;
                const label = rows > 1 ? `${s.id} ${r + 1}` : s.id;
                const set = (v: string) => {
                  const next = { ...cells, [key]: v };
                  setCells(next);
                  changed({ cells: next });
                };
                const options = s.type === "sign" ? SIGNS : s.type === "word" ? s.choices : undefined;
                if (options)
                  return (
                    <Picker
                      key={s.id}
                      label={label}
                      options={options}
                      value={cells[key] ?? ""}
                      disabled={locked}
                      onChange={set}
                    />
                  );
                return (
                  <Field key={s.id} label={label} className="w-24">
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
                        className="h-(--control-h-touch)"
                        onChange={(e) => set(e.target.value)}
                      />
                    )}
                  </Field>
                );
              })}
              {stimulus.add_rows && rows > 1 && (
                <IconButton
                  icon={X}
                  label={`Remove answer ${r + 1}`}
                  className="size-(--control-h-touch)"
                  disabled={locked}
                  onClick={() => removeRow(r)}
                />
              )}
            </div>
          ))}
          {stimulus.add_rows && rows < MAX_ROWS && (
            <Button
              className="h-(--control-h-touch) justify-self-start"
              disabled={locked}
              onClick={() => {
                setAdded(rows + 1);
                setNotice(`Answer ${rows + 1} added`);
                // At the last row the button goes, so focus moves into the new row.
                if (rows + 1 === MAX_ROWS) moveTo.current = rows;
                changed({ count: rows + 1 });
              }}
            >
              Add another
            </Button>
          )}
        </div>
      )}
      {(stimulus.add_rows || !!stimulus.keys?.length) && (
        <span aria-live="polite" className="sr-only">
          {notice}
        </span>
      )}
      {stimulus.input === "drawing" && (
        <DrawingAnswer
          key={sheet}
          strokes={strokes}
          disabled={locked}
          onChange={(next) => {
            setStrokes(next);
            report({ input: "drawing", strokes: next });
          }}
        />
      )}
      {stimulus.input === "completion" && (
        <Button
          size="lg"
          variant="default"
          className="justify-self-start"
          disabled={locked}
          onClick={() => {
            const done: RubricResponse = { input: "completion", done: true, by: completedBy };
            report(done);
            onSubmit?.(done);
          }}
        >
          I did it
        </Button>
      )}
      {stimulus.private && privacyGuaranteed && (
        <p className="type-body-sm text-muted-foreground">Your answer is not saved.</p>
      )}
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
          onClick={() => {
            if (!response) return;
            checks.current += 1;
            // Speech counts its own attempts; a first Check says nothing.
            const again = checks.current > 1 && response.input !== "speech";
            onSubmit(again ? { ...response, attempt: checks.current } : response);
          }}
        >
          Check
        </Button>
      )}
    </div>
  );
}
