import * as React from "react";
import { Check } from "lucide-react";
import { Radio, RadioGroup } from "react-aria-components";
import { cn } from "../lib/utils";
import { FeelingFace, type Feeling } from "./feeling-face";

// "How was that one?" with three faces, for a child to say how they found something (issue #531, Flashtap's rating faces,
// spec on the issue 2026-12-11). Checked first: `ChoiceGrid` with `picked` is the pick of a picture with no answer key (#306),
// but it closes once a tile is picked (its `over`, in `choice-grid.tsx`), so a child who taps the wrong face cannot change
// it, and a rating is a value the app keeps and may be changed until the round moves on; `SelectableGrid` keeps a set for
// a bulk action. So this is a radio group, which is what a one-of-three that can be changed is, and React Aria's
// `RadioGroup` gives it: arrow keys move and choose, Tab enters and leaves the group once, a screen reader hears "radio
// button, 2 of 3, checked". The tile is drawn as a `ChoiceGrid` tile so it looks like the picture choices around it.
// Shaped that way because:
// - A scale, not an answer: the value is a number the app stores (`1`, `0`, `-1` for Flashtap) and is never right or wrong,
//   so the chosen face has the primary border on the sunken surface and a tick, never the success tint (as `picked`).
// - Three steps, in the order given, drawn `happy`, `neutral`, `sad` from the first to the last: the app names what each
//   means and what it is stored as (`steps`), so the same faces serve "liked it" to "did not like it" or any other three.
//   Five steps would need two more faces and a spec for them; not built until asked.
// - Each step has its word, drawn under the face (an adult sees what it means) and given as the tile's name; the app
//   says the group's prompt and the words through its own speech seam (`onHover`, as `ChoiceGrid`).
// - Optional by nature: `value` is `null` until a face is tapped and nothing here makes a choice necessary.
// - `saving` and `disabled` are props: a tap that is being stored keeps the chosen face drawn and the group busy, and a
//   round that is over leaves the faces still and named.

/** One step of a `FaceScale`: what the app stores for it and the word for it. */
export type FaceStep = {
  /** What the app stores when this face is chosen (`1`, `0`, `-1`). */
  value: number;
  /** The word for the step, drawn under the face and said by a screen reader: "Liked it". */
  word: string;
};

const FACES: readonly Feeling[] = ["happy", "neutral", "sad"];

/** Props of `FaceScale`. */
export type FaceScaleProps = {
  /** Names the group, the question itself: "How was that one?". */
  label: string;
  /** The three steps, from the happiest face to the saddest, each with the value it stores. */
  steps: readonly [FaceStep, FaceStep, FaceStep];
  /** The chosen step's value, or `null` while none is. */
  value: number | null;
  /** A face was chosen (or another one after it): the step's value. */
  onChange: (value: number) => void;
  /** The pointer came over a face (a mouse or pen, never a touch): say its word. */
  onHover?: (step: FaceStep) => void;
  /** The choice is being stored: the chosen face stays drawn, the faces cannot be pressed and the group is busy. */
  saving?: boolean;
  /** Nothing can be chosen. */
  disabled?: boolean;
  className?: string;
};

/** Three plain faces, happy, all right and sad, for a child to rate how something was; one tap picks, another face changes it, and it is never right or wrong. */
export function FaceScale({
  label,
  steps,
  value,
  onChange,
  onHover,
  saving = false,
  disabled = false,
  className,
}: FaceScaleProps) {
  if (steps.length !== 3) throw new RangeError("a `FaceScale` has three steps");
  if (!steps.every((s) => Number.isFinite(s.value))) throw new RangeError("every step needs a finite value");
  if (new Set(steps.map((s) => s.value)).size !== 3) throw new RangeError("the steps need three different values");
  if (value !== null && !steps.some((s) => s.value === value)) throw new RangeError(`no step has the value ${value}`);
  const chosen = value === null ? null : String(value);
  // React Aria's group passes no `aria-busy` on to its element (checked in the rendered DOM), so it is set here.
  const group = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (saving) group.current?.setAttribute("aria-busy", "true");
    else group.current?.removeAttribute("aria-busy");
  }, [saving]);
  return (
    <RadioGroup
      aria-label={label}
      orientation="horizontal"
      value={chosen}
      onChange={(v) => onChange(Number(v))}
      isDisabled={disabled || saving}
      ref={group}
      className={cn("grid min-w-0 grid-cols-3 gap-4", className)}
    >
      {steps.map((step, i) => {
        const on = step.value === value;
        return (
          <Radio
            key={step.value}
            value={String(step.value)}
            aria-label={step.word}
            data-step={step.value}
            // Pointer events, not React Aria's hover: a group that is saving is disabled, and a word can still be heard.
            onPointerEnter={onHover && ((e) => e.pointerType !== "touch" && onHover(step))}
            className={cn(
              "@container relative flex aspect-square min-w-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-overlay border-2 border-border bg-card p-3 text-card-foreground select-none outline-offset-2 transition-state press",
              "hover:border-primary focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:hover:border-border",
              on && "border-4 border-primary bg-surface-sunken disabled:hover:border-primary",
            )}
          >
            <span aria-hidden className="block w-3/5">
              <FeelingFace feeling={FACES[i]!} label="" />
            </span>
            <span aria-hidden className="type-body max-w-full text-center font-medium">
              {step.word}
            </span>
            {on && <Check aria-hidden className="absolute top-2 right-2 size-5 text-primary" />}
          </Radio>
        );
      })}
    </RadioGroup>
  );
}
