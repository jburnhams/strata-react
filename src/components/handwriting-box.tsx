import * as React from "react";
import { BRUSHES } from "../lib/drawing";
import { LINES, read, written } from "../lib/handwriting/letters";
import { type Model, type PackedModel, unpack } from "../lib/handwriting/model";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { useDrawing } from "./drawing";
import { SketchPad } from "./sketch-pad";

// A box to print a number or a word in by hand, and use what was read. Shaped that way because:
// - The reading happens on the device (no server, nothing sent), and is shown before it is used, so a misreading is the
//   child's to see and put right, never a silent wrong answer.
// - A character the reader is not sure of is a "?", and nothing with one in it can be used.
// - The weights are a chunk of their own, fetched when the first box appears.
// - It reads printed characters with a gap between them; it has no signs and no dictionary.

const SHEET = { width: 800, height: 400, strokes: [] };

let loading: Promise<Model> | undefined;
/** The reader's weights, unpacked once for the page. */
function loadReader(): Promise<Model> {
  loading ??= import("../lib/handwriting/letters.json").then(
    (file) => unpack(file.default as unknown as PackedModel),
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  );
  return loading;
}

/** Props of `HandwritingBox`. */
export type HandwritingBoxProps = {
  /** Whether a number or a word was asked for; the other's characters are never read. */
  kind: "numbers" | "letters";
  /** Names the box: "Write the missing number". */
  label: string;
  /** Takes what was read, once the child presses to use it. */
  onUse: (text: string) => void;
  /** Says whether a reading can be used here, such as a number that is one of the tiles. */
  accepts?: (text: string) => boolean;
  disabled?: boolean;
  className?: string;
};

/** A box to write a number or word in by hand, read on the device. */
export function HandwritingBox({ kind, label, onUse, accepts, disabled = false, className }: HandwritingBoxProps) {
  const [model, setModel] = React.useState<Model | null>(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    loadReader().then(
      (m) => live && setModel(m),
      () => live && setFailed(true),
    );
    return () => void (live = false);
  }, []);
  const state = useDrawing({ initial: SHEET });
  const strokes = state.drawing.strokes;
  const found = React.useMemo(
    () =>
      model
        ? read(
            model,
            strokes.map((s) => s.points),
            { kind, lines: LINES },
          )
        : [],
    [model, strokes, kind],
  );
  const text = found.length ? written(found) : "";
  const sure = text !== "" && !text.includes("?");
  const fits = sure && (accepts?.(text) ?? true);
  const { base, unit } = LINES;
  const clear = () => state.clear("start again");

  return (
    <div className={cn("flex w-full max-w-md flex-col items-center gap-2", className)}>
      {/* A locked box takes no ink either, by pointer or keys, and looks it. */}
      <div
        inert={disabled}
        className={cn("h-40 w-full rounded-surface border border-border bg-muted", disabled && "opacity-50")}
      >
        <SketchPad
          state={state}
          label={label}
          brush={{ ...BRUSHES.marker, colour: "#1b1b1f", width: 8 }}
          fixedSize
          keepAllPoints
          rubber="strokes"
          underlay={
            <svg viewBox={`0 0 ${SHEET.width} ${SHEET.height}`} className="size-full text-muted-foreground" aria-hidden>
              <line
                x1={0}
                x2={SHEET.width}
                y1={base - unit}
                y2={base - unit}
                stroke="currentColor"
                strokeDasharray="12 10"
              />
              <line x1={0} x2={SHEET.width} y1={base} y2={base} stroke="currentColor" strokeWidth={2} />
            </svg>
          }
        />
      </div>
      <p role="status" className="type-body-sm min-h-6">
        {failed
          ? "Writing cannot be read here. Use the tiles instead."
          : text === ""
            ? model
              ? "Write here, with a small gap between characters."
              : "Getting ready to read…"
            : sure
              ? fits
                ? `I read ${text}.`
                : `I read ${text}, which does not go here.`
              : `I cannot read all of that: ${text}.`}
      </p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          className="h-12"
          disabled={disabled || !fits}
          onPress={() => {
            onUse(text);
            clear();
          }}
        >
          {fits ? `Use ${text}` : "Use"}
        </Button>
        <Button variant="ghost" className="h-12" disabled={strokes.length === 0} onPress={clear}>
          Clear writing
        </Button>
      </div>
    </div>
  );
}
