import { Square } from "lucide-react";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { useSayOnShow } from "../query/clips";
import { Button } from "./button";
import { SayAgain } from "./say-again";
import { usePalmGuard } from "./use-pick-place";
import { gestureBoxes, LiveStroke, useStroke } from "./use-stroke";

// "I am thinking of a number / a shape" (`strata_python.games.guess`, the `guess` rules of `game_engine@1`). It draws
// the view the server sends and sends what the pupil did; the secret and every answer are the server's. Kept apart
// from `GameBoard`, which is spaces, counters and throws: there are none here. Shaped that way because:
// - Questions are chips, not speech: deterministic, and usable with read-aloud by a child who cannot read. "Less than",
//   "more than" and "is it" take a number from the line; the rest take one of a few values.
// - The answer is shown and said (`useSayOnShow`), because it is the whole game.
// - Crossing out is the pupil's work and is never done for them: a tap (or one swipe over several) crosses a candidate
//   off or brings it back, and the whole set is sent. A wrong guess is the only thing the game removes.
// - A guess takes "I know" first and then one tap, so a stray tap while crossing out never guesses.
// - A finger is ignored while a pen is down.

/** A shape of the logic set. */
export type GuessShape = { id: string; shape: string; colour: string; size: string };

/** What `GuessGame.view` sends; `secret` only once the game is over. */
export type GuessView = {
  rules: "guess";
  domain: "number" | "shape";
  questions: readonly GuessQuestion[];
  range?: readonly [number, number];
  shapes?: readonly GuessShape[];
  turn_number: number;
  turn_limit: number;
  crossed: readonly (number | string)[];
  wrong_guesses: readonly (number | string)[];
  solved: boolean;
  over: boolean;
  secret?: number | string;
  events: readonly Record<string, unknown>[];
};

/** A yes/no question the game may offer. */
export type GuessQuestion = "odd" | "even" | "lt" | "gt" | "eq" | "digits" | "shape" | "colour" | "size" | "is";

/** What the pupil did. */
export type GuessAction =
  | { type: "ask"; value: [GuessQuestion] | [GuessQuestion, number | string] }
  | { type: "mark"; value: (number | string)[] }
  | { type: "guess"; value: [number | string] }
  | { type: "quit" };

/** An action as sent: the turn it was chosen for, so the server drops a late one. */
export type StampedGuessAction = GuessAction & { turn?: number; input?: "touch" | "pen"; t?: number };

/** Props of `GuessBoard`. */
export type GuessBoardProps = {
  view: GuessView;
  /** The pupil did something; the app sends it to the server (`games.guess.play`) and passes back the new view. */
  onAction?: (action: StampedGuessAction) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
};

const TINT: Record<string, string> = {
  red: "fill-tag-0",
  blue: "fill-tag-5",
  yellow: "fill-tag-2",
  green: "fill-tag-3",
};

function Shape({ s }: { s: GuessShape }) {
  const r = s.size === "small" ? 9 : 17;
  const cls = cn("stroke-foreground", TINT[s.colour] ?? "fill-muted");
  return (
    <svg viewBox="0 0 40 40" aria-hidden className="size-12">
      {s.shape === "circle" ? (
        <circle cx={20} cy={20} r={r} className={cls} />
      ) : s.shape === "triangle" ? (
        <path d={`M20 ${20 - r}L${20 + r} ${20 + r}H${20 - r}Z`} className={cls} />
      ) : (
        <rect
          x={20 - r}
          y={s.shape === "rectangle" ? 20 - r * 0.6 : 20 - r}
          width={r * 2}
          height={s.shape === "rectangle" ? r * 1.2 : r * 2}
          className={cls}
        />
      )}
    </svg>
  );
}

const WORDS: Record<GuessQuestion, string> = {
  odd: "Is it odd?",
  even: "Is it even?",
  lt: "Is it less than …?",
  gt: "Is it more than …?",
  eq: "Is it …?",
  digits: "How many digits?",
  shape: "Which shape?",
  colour: "Which colour?",
  size: "Which size?",
  is: "Is it this one?",
};
const NEEDS_CANDIDATE: readonly GuessQuestion[] = ["lt", "gt", "eq", "is"];

/** A question in words, as asked. */
export function guessQuestionText(view: GuessView, value: readonly unknown[]): string {
  const [q, v] = value as [GuessQuestion, unknown];
  const shape = view.shapes?.find((s) => s.id === v);
  const thing = shape ? `the ${shape.size} ${shape.colour} ${shape.shape}` : String(v);
  switch (q) {
    case "odd":
    case "even":
      return `Is it ${q}?`;
    case "lt":
      return `Is it less than ${thing}?`;
    case "gt":
      return `Is it more than ${thing}?`;
    case "eq":
    case "is":
      return `Is it ${thing}?`;
    case "digits":
      return `Does it have ${thing} ${v === 1 ? "digit" : "digits"}?`;
    case "colour":
      return `Is it ${thing}?`;
    case "shape":
      return `Is it a ${thing}?`;
    case "size":
      return `Is it ${thing}?`;
  }
}

/** The number line or the logic set, with the questions that can be asked about it. */
export function GuessBoard({ view, onAction, disabled = false, label = "Guessing game", className }: GuessBoardProps) {
  const off = disabled || view.over || !onAction;
  const [picking, setPicking] = React.useState<GuessQuestion | null>(null);
  const [knowing, setKnowing] = React.useState(false);
  const shown = React.useRef<number | null>(null);
  React.useEffect(() => {
    shown.current ??= performance.now();
  }, []);
  const input = React.useRef<"touch" | "pen">("touch");
  const send = (action: GuessAction) =>
    onAction?.({
      ...action,
      turn: view.turn_number,
      input: input.current,
      t: Math.max(0, Math.round(performance.now() - (shown.current ?? performance.now()))),
    });
  const candidates: (number | string)[] = view.range
    ? Array.from({ length: view.range[1] - view.range[0] + 1 }, (_, i) => view.range![0] + i)
    : (view.shapes ?? []).map((s) => s.id);
  const nameOf = (c: number | string) => {
    const s = view.shapes?.find((x) => x.id === c);
    return s ? `${s.size} ${s.colour} ${s.shape}` : String(c);
  };
  // A second crossing-out sent before the server answers the first must carry both: the set replaces the set.
  const [pending, setPending] = React.useState<{ from: GuessView["crossed"]; next: (number | string)[] } | null>(null);
  const palm = usePalmGuard();
  const marks = pending?.from === view.crossed ? pending.next : view.crossed;
  const crossed = new Set(marks);
  // A question about one of them is waiting for a tap; the others are answered by their own buttons.
  const pointing = !!picking && NEEDS_CANDIDATE.includes(picking);
  const wrong = new Set(view.wrong_guesses);
  const ask = (value: [GuessQuestion] | [GuessQuestion, number | string]) => {
    setPicking(null);
    setKnowing(false);
    send({ type: "ask", value });
  };
  const toggle = (ids: readonly (number | string)[], on: boolean) => {
    const next = candidates.filter((c) => (ids.includes(c) ? on : crossed.has(c)));
    if (next.length === marks.length && next.every((c) => crossed.has(c))) return;
    setPending({ from: view.crossed, next });
    send({ type: "mark", value: next });
  };
  const tap = (c: number | string) => {
    if (pointing) return ask([picking, c]);
    if (knowing) {
      setKnowing(false);
      return send({ type: "guess", value: [c] });
    }
    toggle([c], !crossed.has(c));
  };
  // One swipe crosses off (or brings back) everything it passes, as the first one it touched goes.
  const swipe = useStroke(
    (points, _pointer, surface) => {
      const boxes = gestureBoxes(surface);
      const hit: (number | string)[] = [];
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1]!;
        const [bx, by] = points[i]!;
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 8));
        for (let k = 0; k <= steps; k++) {
          const x = ax + ((bx - ax) * k) / steps;
          const y = ay + ((by - ay) * k) / steps;
          const box = boxes.find((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom);
          const c = box && candidates.find((v) => `cand:${v}` === box.id);
          if (c !== undefined && !hit.includes(c) && !wrong.has(c)) hit.push(c);
        }
      }
      if (hit.length) toggle(hit, !crossed.has(hit[0]!));
    },
    off || pointing || knowing,
  );
  const asked = view.events.filter((e) => e["type"] === "ask" || e["type"] === "guess");
  const sentence = (e: Record<string, unknown>) => {
    const v = e["value"] as unknown[];
    return e["type"] === "guess"
      ? `Is it ${nameOf(v[0] as number | string)}? ${e["answer"] ? "Yes, that is it." : "No."}`
      : `${guessQuestionText(view, v)} ${e["answer"] ? "Yes." : "No."}`;
  };
  const last = asked.length ? sentence(asked[asked.length - 1]!) : "";
  useSayOnShow(last);
  const values = (q: GuessQuestion): (number | string)[] =>
    q === "digits" ? [1, 2] : [...new Set((view.shapes ?? []).map((s) => s[q as "shape" | "colour" | "size"]))];
  return (
    <section
      aria-label={label}
      className={cn("grid min-w-0 justify-items-center gap-3", className)}
      onClickCapture={palm.onClickCapture}
      onPointerDownCapture={(e) => {
        if (palm.onPointerDownCapture(e)) return;
        input.current = e.pointerType === "pen" ? "pen" : "touch";
      }}
    >
      <p role="status" className="type-heading">
        {view.over
          ? view.solved
            ? `You found it: ${nameOf(view.secret!)}.`
            : `It was ${view.secret === undefined ? "hidden" : nameOf(view.secret)}.`
          : `Turn ${view.turn_number} of ${view.turn_limit}`}
      </p>
      {view.over && view.solved && (
        <p aria-hidden data-celebrate className="enter-moment type-figure">
          ★ ★ ★
        </p>
      )}
      {last && (
        <div key={asked.length} className="enter-moment flex items-center gap-2">
          <p role="status" data-answer className="type-title">
            {last}
          </p>
          <SayAgain text={last} />
        </div>
      )}
      <div
        role="group"
        aria-label={view.domain === "number" ? "Numbers" : "Shapes"}
        {...swipe.handlers}
        className={"relative flex w-full max-w-xl touch-none flex-wrap justify-center gap-1 select-none"}
      >
        {candidates.map((c) => {
          const out = crossed.has(c);
          const gone = wrong.has(c);
          const shape = view.shapes?.find((s) => s.id === c);
          return (
            <span key={c} data-gesture={`cand:${c}`} className="inline-flex">
              <AriaButton
                isDisabled={off || gone}
                aria-label={`${nameOf(c)}${out ? ", crossed out" : ""}${gone ? ", not it" : ""}`}
                aria-pressed={out}
                onPress={() => {
                  if (!swipe.dragged()) tap(c);
                }}
                className={cn(
                  "press relative flex min-h-(--control-h-touch) min-w-(--control-h-touch) cursor-pointer items-center justify-center rounded-control border border-border bg-card type-title tabular-nums disabled:cursor-default",
                  (out || gone) && "opacity-50",
                  gone && "border-danger",
                  (pointing || knowing) && "border-2 border-primary",
                  view.secret === c && view.over && "border-2 border-success bg-success-subtle",
                )}
              >
                {shape ? <Shape s={shape} /> : c}
                {(out || gone) && (
                  <svg aria-hidden viewBox="0 0 10 10" className="absolute inset-0 size-full">
                    <path d="M2 2L8 8M8 2L2 8" pathLength={1} className="draw-on stroke-foreground" />
                  </svg>
                )}
              </AriaButton>
            </span>
          );
        })}
        <LiveStroke points={swipe.live} />
      </div>
      {!view.over && (
        <>
          <div role="group" aria-label="Questions" className="flex flex-wrap justify-center gap-2">
            {view.questions.map((q) => (
              <Button
                key={q}
                size="lg"
                variant={picking === q ? "secondary" : "outline"}
                aria-pressed={picking === q}
                disabled={off}
                onPress={() => {
                  setKnowing(false);
                  if (q === "odd" || q === "even") return ask([q]);
                  setPicking(picking === q ? null : q);
                }}
              >
                {WORDS[q]}
              </Button>
            ))}
          </div>
          {picking && !pointing && (
            <div role="group" aria-label={WORDS[picking]} className="flex flex-wrap justify-center gap-2">
              {values(picking).map((v) => (
                <Button key={v} size="lg" variant="outline" disabled={off} onPress={() => ask([picking, v])}>
                  {guessQuestionText(view, [picking, v])}
                </Button>
              ))}
            </div>
          )}
          <p role="status" className="type-caption">
            {pointing
              ? `Now tap the ${view.domain === "number" ? "number" : "shape"} to ask about.`
              : knowing
                ? "Tap the one you think it is."
                : ""}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              size="lg"
              variant={knowing ? "secondary" : "default"}
              aria-pressed={knowing}
              disabled={off}
              onPress={() => {
                setPicking(null);
                setKnowing(!knowing);
              }}
            >
              I know
            </Button>
            {onAction && (
              <Button variant="ghost" size="lg" disabled={off} onPress={() => send({ type: "quit" })}>
                <Square aria-hidden />
                Stop the game
              </Button>
            )}
          </div>
        </>
      )}
      {asked.length > 1 && (
        <ol aria-label="Questions so far" className="grid gap-1 type-body-sm">
          {asked.slice(0, -1).map((e, i) => (
            <li key={i}>{sentence(e)}</li>
          ))}
        </ol>
      )}
    </section>
  );
}
