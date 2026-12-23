import { Check, Dices, Square } from "lucide-react";
import { MathText } from "./math-text";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { verdictSentence } from "../lib/verdict";
import { useSayOnShow } from "../query/clips";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import { DragGhost } from "./drag-ghost";
import { usePenGuard, useSteps } from "./gesture";
import { GuessBoard, type GuessView, type StampedGuessAction } from "./guess-board";
import { SayAgain } from "./say-again";
import { usePickPlace } from "./use-pick-place";

// The board of a dot-card or dice game (`strata_python.games`, `strata.maths.game_engine@1`). It draws the view the
// server sends and reports what the player did; the rules, the dice and the computer's turns are the server's, so what
// is drawn is always a state the rules produced. Shaped that way because:
// - One view in, one action out: after an action the app calls `games.engine.play` and passes the new view. A board
//   that knew the rules would be a second copy of them, drifting.
// - A counter is moved by dragging it to a space or by tapping the space (`usePickPlace`). Any space can be tried: an
//   illegal try is sent, refused by the server and logged, which is what is being scored. Where the view names the
//   legal targets (`legal`) they glow.
// - "I can't go" is always there after a throw, because knowing there is no move is the answer then.
// - Counters are a player's number in their colour (a tag role), so nothing depends on seeing the colour.
// - A drop within half a space of a space counts (`usePickPlace` `snap`), and the counter is drawn under the finger.
// - A refused move is answered by counting the throw out space by space (`view.recount`); the computer's moves are walked
//   step by step, in two seconds at most. With reduced motion both are shown at their end at once.
// - A turtle game lets the player choose a turtle (their counter's colour); it is looks only, so it is not sent.

/** One space of a game board, at a spot from 0 to 1 across and down. */
export type GameSpace = {
  id: string;
  x: number;
  y: number;
  next?: readonly string[];
  kind?: "start" | "goal" | "arrow";
  effect?: string;
  number?: number;
};

/** The state of a game, as `strata_python.games.engine.Game.view` sends it. */
export type GameView = {
  rules: string;
  variant: string | null;
  board: "track" | "grid" | "slots" | "baskets" | "snails";
  dice: number;
  players: readonly { id: string; colour: string; control: "pupil" | "computer"; misses: boolean }[];
  spaces: readonly GameSpace[];
  fences: readonly (readonly number[])[];
  goals: Readonly<Record<string, string>>;
  pieces: readonly { id: string; player: string; at: string }[];
  turn: string;
  turn_number?: number;
  phase: "draw" | "move" | "over";
  drawn: readonly number[] | null;
  can_move: boolean | null;
  legal: readonly { piece: string; from: string; to: string }[];
  winners: readonly string[];
  over: boolean;
  events: readonly Record<string, unknown>[];
  /** The layout is ours, not the source book's. */
  authored?: boolean;
  /** After a refused action: the spaces each move passes over, to count aloud. */
  recount?: GameRecount | null;
};

/** The throw counted out after a refused action. `short` is a throw too big to use. */
export type GameRecount = {
  turn: number;
  tries: number;
  drawn: readonly number[];
  paths: readonly { piece: string; from: string; spaces: readonly string[]; short: boolean }[];
};

/** What a player did. */
export type GameAction =
  | { type: "draw" }
  | { type: "pass" }
  | { type: "quit" }
  | { type: "move"; to: string; piece?: string };

/** An action as sent: who and which turn it was chosen for, so the server drops a late retry. */
export type StampedGameAction = GameAction & {
  player?: string;
  turn?: number;
  /** What made it, for the move log. */
  input?: "touch" | "pen";
  /** Milliseconds since the board was shown. */
  t?: number;
};

/** `strata.maths.game_engine@1` stimulus payload. */
export type GameEngineStimulus = { kind: "game_engine"; prompt: string; seed: number; view: GameView | GuessView };

/** `strata.maths.game_engine@1` response. */
export type GameEngineResponse = {
  rules: string;
  seed: number;
  events: readonly Record<string, unknown>[];
  finished: boolean;
};

const SUPPLY = "supply";

// A colour name to its tag role; an unknown name falls back to the neutral counter.
const COLOURS: Record<string, string> = {
  red: "border-tag-0 bg-tag-0-subtle",
  orange: "border-tag-1 bg-tag-1-subtle",
  yellow: "border-tag-2 bg-tag-2-subtle",
  green: "border-tag-3 bg-tag-3-subtle",
  blue: "border-tag-5 bg-tag-5-subtle",
  purple: "border-tag-6 bg-tag-6-subtle",
  pink: "border-tag-7 bg-tag-7-subtle",
};
const TURTLES = ["red", "blue", "green", "yellow", "purple"] as const;
const STEP_MS = 600;
const MOVE_MS = 350;
const COMPUTER_MS = 2000;

type Piece = GameView["pieces"][number];

/** The spaces from one to another along `next`, or just the end where the board has no links (grids, ring homes). */
function route(view: GameView, from: string, to: string): string[] {
  const at = new Map(view.spaces.map((s) => [s.id, s]));
  const ways: string[][] = [[from]];
  const seen = new Set([from]);
  while (ways.length) {
    const way = ways.shift()!;
    for (const n of at.get(way[way.length - 1]!)?.next ?? []) {
      if (n === to) return [...way.slice(1), n];
      if (!seen.has(n)) {
        seen.add(n);
        ways.push([...way, n]);
      }
    }
  }
  return [to];
}

/** Where every counter is at each step of the new events, ending as the view has them. */
export function moveFrames(before: readonly Piece[], view: GameView, events: GameView["events"]): Piece[][] {
  let pieces = [...before];
  const frames: Piece[][] = [];
  for (const e of events) {
    const { piece, from, to, player } = e as { piece?: string; from?: string; to?: string; player?: string };
    if ((e.type !== "move" && e.type !== "effect") || !piece || !to) continue;
    const found = pieces.find((p) => p.id === piece);
    const path = found && from ? route(view, found.at, to) : [to];
    for (const at of path) {
      pieces = found
        ? pieces.map((p) => (p.id === piece ? { ...p, at } : p))
        : [...pieces.filter((p) => p.id !== piece), { id: piece, player: player ?? "", at }];
      frames.push(pieces);
    }
  }
  return frames;
}

/** A thrown die or a dot card. */
function Face({ value, die }: { value: number; die: boolean }) {
  const spots: readonly (readonly [number, number])[][] = [
    [],
    [[2, 2]],
    [
      [1, 1],
      [3, 3],
    ],
    [
      [1, 1],
      [2, 2],
      [3, 3],
    ],
    [
      [1, 1],
      [1, 3],
      [3, 1],
      [3, 3],
    ],
    [
      [1, 1],
      [1, 3],
      [2, 2],
      [3, 1],
      [3, 3],
    ],
    [
      [1, 1],
      [1, 2],
      [1, 3],
      [3, 1],
      [3, 2],
      [3, 3],
    ],
  ];
  return (
    <svg
      viewBox="0 0 40 40"
      data-face={value}
      aria-hidden
      className={cn(
        "enter-moment size-12 border-2 border-foreground bg-card",
        die ? "rounded-control" : "rounded-surface",
      )}
    >
      {(spots[value] ?? []).map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x * 10} cy={y * 10} r={4} className="fill-foreground" />
      ))}
    </svg>
  );
}

function who(view: GameView, id: string): string {
  const i = view.players.findIndex((p) => p.id === id);
  const p = view.players[i];
  return p ? `${p.control === "computer" ? "Computer" : `Player ${i + 1}`} (${p.colour})` : id;
}

function spaceName(view: GameView, s: GameSpace): string {
  if (view.board === "grid") {
    const [x, y] = s.id.slice(1).split("_").map(Number);
    return `column ${x! + 1}, row ${y! + 1}`;
  }
  if (view.board === "baskets") return `basket ${Number(s.id.slice(1)) + 1}, ${s.number} raspberries`;
  if (view.board === "snails") return `snail ${Number(s.id.slice(1)) + 1}, ${s.number} places`;
  if (view.board === "slots") return `${who(view, s.id.split(":")[0]!)} circle ${s.number}`;
  if (s.id.startsWith("home:")) return `${who(view, s.id.slice(5))} home`;
  const kind = s.kind === "goal" ? ", goal" : s.effect ? ", arrow" : "";
  return `space ${view.spaces.indexOf(s) + 1}${kind}`;
}

/** Props of `GameBoard`. */
export type GameBoardProps = {
  view: GameView;
  /** The player did something; the app sends it to the server and passes back the new view. */
  onAction?: (action: StampedGameAction) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
};

/** The board, counters, throw button and turn indicator of one game view. */
export function GameBoard({ view, onAction, disabled = false, label = "Game board", className }: GameBoardProps) {
  const mine = view.players.find((p) => p.id === view.turn)?.control === "pupil";
  const off = disabled || view.over || !onAction || !mine;
  const shown = React.useRef(Date.now());
  const input = React.useRef<"touch" | "pen">("touch");
  const board = React.useRef<HTMLDivElement>(null);
  const guard = usePenGuard();
  const [turtle, setTurtle] = React.useState<string | null>(null);
  const send = (action: GameAction) => {
    const stamped = { ...action, input: input.current, t: Date.now() - shown.current };
    onAction?.(view.turn_number === undefined ? stamped : { ...stamped, player: view.turn, turn: view.turn_number });
  };
  // Walk the counters through whatever happened since the last view.
  const [anim, setAnim] = React.useState(() => ({
    count: view.events.length,
    pieces: view.pieces,
    frames: [] as Piece[][],
    run: 0,
  }));
  if (view.events.length !== anim.count)
    setAnim({
      count: view.events.length,
      pieces: view.pieces,
      frames: view.events.length > anim.count ? moveFrames(anim.pieces, view, view.events.slice(anim.count)) : [],
      run: anim.run + 1,
    });
  const step = useSteps(anim.frames.length, Math.min(MOVE_MS, COMPUTER_MS / Math.max(1, anim.frames.length)), anim.run);
  const walking = step < anim.frames.length;
  const pieces = walking ? anim.frames[step]! : view.pieces;
  const recount = view.recount ?? null;
  const longest = Math.max(0, ...(recount?.paths.map((p) => p.spaces.length) ?? []));
  const counted = useSteps(longest, STEP_MS, recount ? `${recount.turn}-${recount.tries}` : "");
  const numbers = new Map<string, number>();
  for (const p of recount?.paths ?? []) p.spaces.slice(0, counted).forEach((s, i) => numbers.set(s, i + 1));
  const supplied = view.board === "baskets" || view.board === "snails";
  const move = (to: string, from?: string | null) => {
    const chosen = from && from !== SUPPLY ? from : undefined;
    send(chosen ? { type: "move", to, piece: chosen } : { type: "move", to });
  };
  // Half the distance between the two nearest spaces: how far off a drop may be.
  const snap = () => {
    const width = board.current?.getBoundingClientRect().width ?? 0;
    let near = Infinity;
    for (const a of view.spaces)
      for (const b of view.spaces) if (a !== b) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y));
    return Number.isFinite(near) ? (near * width) / 2 : 0;
  };
  const pp = usePickPlace({
    locked: off || view.phase !== "move",
    accepts: () => true,
    onDrop: (s, t) => move(t, s),
    snap,
  });
  const glow = new Set(view.legal.map((m) => m.to));
  const links = view.board === "track" ? view.spaces.flatMap((s) => (s.next ?? []).map((n) => [s, n] as const)) : [];
  const at = new Map(view.spaces.map((s) => [s.id, s]));
  const drawn = view.drawn?.join(" and ");
  const winners = view.winners.map((w) => who(view, w)).join(" and ");
  const me = view.players.find((p) => p.control === "pupil");
  const colourOf = (id: string) => {
    const p = view.players.find((q) => q.id === id);
    return (p && COLOURS[p.id === me?.id && turtle ? turtle : p.colour]) || "border-foreground bg-card";
  };
  const choosing = view.rules === "turtles" && view.events.length === 0 && !off;
  return (
    <section
      aria-label={label}
      className={cn("grid min-w-0 justify-items-center gap-3", className)}
      {...guard}
      onPointerDownCapture={(e) => {
        input.current = e.pointerType === "pen" ? "pen" : "touch";
        guard.onPointerDownCapture(e);
      }}
      onKeyDownCapture={() => {
        input.current = "touch";
        guard.onKeyDownCapture();
      }}
    >
      <p role="status" className="type-heading">
        {view.over
          ? winners
            ? `${winners} won. Well played, everyone.`
            : "Game over. Well played, everyone."
          : `${who(view, view.turn)}'s turn`}
      </p>
      {view.over && (
        <p aria-hidden data-celebrate className="enter-moment flex gap-3 type-figure">
          {[0, 1, 2].map((i) => (
            <span key={i} className="beckon inline-block">
              <MathText>★</MathText>
            </span>
          ))}
        </p>
      )}
      {choosing && (
        <div role="group" aria-label="Choose your turtle" className="flex flex-wrap items-center justify-center gap-2">
          <span className="type-label">Choose your turtle</span>
          {TURTLES.filter((c) => view.players.every((p) => p.id === me?.id || p.colour !== c)).map((c) => (
            <AriaButton
              key={c}
              aria-pressed={(turtle ?? me?.colour) === c}
              onPress={() => setTurtle(c)}
              className={cn(
                "press min-h-(--control-h-touch) cursor-pointer rounded-pill border-2 px-3 type-label aria-pressed:ring-2 aria-pressed:ring-ring",
                COLOURS[c],
              )}
            >
              {c}
            </AriaButton>
          ))}
        </div>
      )}
      <ul aria-label="Players" className="flex flex-wrap justify-center gap-2 type-caption">
        {view.players.map((p) => (
          <li
            key={p.id}
            aria-current={p.id === view.turn || undefined}
            className={cn(
              "rounded-pill border border-border px-2 py-1",
              p.id === view.turn && "border-primary bg-info-subtle",
            )}
          >
            {who(view, p.id)}
            {p.misses ? ", misses a turn" : ""}
          </li>
        ))}
      </ul>
      <div
        ref={board}
        className="relative aspect-square w-full max-w-md overflow-visible rounded-surface border border-border bg-surface-sunken"
      >
        <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 size-full">
          {links.map(([s, n]) => (
            <line
              key={`${s.id}-${n}`}
              x1={s.x * 100}
              y1={s.y * 100}
              x2={at.get(n)!.x * 100}
              y2={at.get(n)!.y * 100}
              className="stroke-border"
              strokeWidth={1.5}
            />
          ))}
          {view.fences.map((f, i) => (
            <line
              key={i}
              data-fence
              x1={f[0]! * 100}
              y1={f[1]! * 100}
              x2={f[2]! * 100}
              y2={f[3]! * 100}
              className="stroke-foreground"
              strokeWidth={2}
            />
          ))}
        </svg>
        {view.spaces.map((s) => {
          const here = pieces.filter((p) => p.at === s.id);
          const goalOf = view.board === "grid" ? Object.keys(view.goals).filter((p) => view.goals[p] === s.id) : [];
          const filled =
            view.board === "slots" &&
            pieces.some(
              (p) =>
                p.at.startsWith(`${s.id.split(":")[0]}:`) && Number(p.at.split(":")[1]) >= s.number! && s.number! > 0,
            );
          const t = pp.target(s.id);
          const name = [
            spaceName(view, s),
            ...here.map((p) => `${who(view, p.player)} counter`),
            goalOf.length ? "goal" : "",
            glow.has(s.id) ? "you can go here" : "",
            numbers.has(s.id) ? `count ${numbers.get(s.id)}` : "",
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <AriaButton
              key={s.id}
              ref={t.ref}
              data-space={s.id}
              data-legal={glow.has(s.id) || undefined}
              data-over={t["data-over"]}
              aria-label={name}
              isDisabled={off || view.phase !== "move"}
              onClick={() => (pp.held !== null ? t.onClick() : move(s.id))}
              style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}
              className={cn(
                "absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-pill border border-border bg-card type-caption tabular-nums",
                "size-12",
                view.board === "grid" && "rounded-control",
                glow.has(s.id) && "border-2 border-primary ring-4 ring-primary",
                filled && "bg-info-subtle",
                "data-[over]:ring-4 data-[over]:ring-primary",
                numbers.has(s.id) && "border-2 border-warning bg-warning-subtle",
              )}
            >
              <span aria-hidden>
                <MathText>
                  {view.board === "baskets" || view.board === "snails"
                    ? `${s.number}`
                    : s.kind === "goal" || goalOf.length
                      ? "★"
                      : s.effect
                        ? "↷"
                        : ""}
                </MathText>
                {view.board === "snails" && here.length > 0 ? ` (${here.length})` : ""}
              </span>
              {numbers.has(s.id) && (
                <span
                  aria-hidden
                  data-count={numbers.get(s.id)}
                  className="enter-moment absolute -top-3 -right-1 rounded-pill border border-foreground bg-card px-1 type-label"
                >
                  {numbers.get(s.id)}
                </span>
              )}
            </AriaButton>
          );
        })}
        {view.board !== "slots" &&
          view.board !== "snails" &&
          pieces.map((p) => {
            const s = at.get(p.at);
            // A counter mid-walk can be on a space the view no longer draws.
            if (!s) return null;
            const n = view.players.findIndex((q) => q.id === p.player);
            const same = pieces.filter((q) => q.at === p.at).indexOf(p);
            const src = pp.source(p.id);
            const own = !off && p.player === view.turn && view.board !== "baskets";
            const style = {
              left: `calc(${s.x * 100}% + ${same * 10 - 5}px)`,
              top: `calc(${s.y * 100}% - ${same * 4}px)`,
            };
            const cls = cn(
              "absolute flex size-7 touch-none after:absolute after:-inset-2.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-pill border-2 type-caption text-foreground motion-safe:transition-[left,top] motion-safe:duration-300",
              !own && "pointer-events-none",
              colourOf(p.player),
              pp.drag?.id === p.id && "opacity-40",
              pp.held === p.id && "ring-4 ring-ring",
            );
            const counter = `${who(view, p.player)} counter${p.id.includes(":") ? ` ${p.id.split(":")[1]}` : ""}`;
            // A counter that is not yours to move is a picture, not a control.
            if (!own)
              return (
                <span key={p.id} aria-hidden aria-label={counter} style={style} className={cls}>
                  {n + 1}
                </span>
              );
            // The press is read on a wrapper: React Aria's Button does not pass `onPointerDown` through.
            return (
              <span key={p.id} onPointerDownCapture={src.onPointerDown}>
                <AriaButton
                  onClick={src.onClick}
                  aria-label={counter}
                  aria-pressed={pp.held === p.id}
                  style={style}
                  className={cls}
                >
                  {n + 1}
                </AriaButton>
              </span>
            );
          })}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {supplied && !off && view.phase === "move" && (
          <span onPointerDownCapture={pp.source(SUPPLY).onPointerDown} className="touch-none">
            <AriaButton
              onClick={pp.source(SUPPLY).onClick}
              aria-pressed={pp.held === SUPPLY}
              className={cn("press size-12 cursor-pointer rounded-pill border-2", colourOf(view.turn))}
            >
              <span className="sr-only">Your counter</span>
            </AriaButton>
          </span>
        )}
        <Button
          variant={view.over ? "outline" : "default"}
          size="lg"
          disabled={off || walking || view.phase !== "draw"}
          onPress={() => send({ type: "draw" })}
        >
          <Dices aria-hidden />
          {view.dice ? "Throw" : "Take a card"}
        </Button>
        <Button size="lg" disabled={off || walking || view.phase !== "move"} onPress={() => send({ type: "pass" })}>
          I can't go
        </Button>
        {!view.over && onAction && (
          <Button variant="ghost" size="lg" disabled={off} onPress={() => send({ type: "quit" })}>
            <Square aria-hidden />
            Stop the game
          </Button>
        )}
      </div>
      {view.drawn && (
        <div key={view.turn_number} className="flex gap-2">
          {view.drawn.map((v, i) => (
            <Face key={i} value={v} die={view.dice > 0} />
          ))}
        </div>
      )}
      <p role="status" className="type-figure tabular-nums">
        {drawn === undefined ? "" : `${view.dice ? "You threw" : "Your card is"} ${drawn}`}
      </p>
      {recount && (
        <p role="status" data-recount className="type-body">
          {`Not there. Count with me: ${Array.from({ length: counted }, (_, i) => i + 1).join(", ")}`}
          {counted >= longest && recount.paths.some((p) => p.short) ? ". That is too far: it must stop exactly." : ""}
        </p>
      )}
      <DragGhost drag={pp.drag}>
        {() => <span className={cn("block size-9 rounded-pill border-2", colourOf(view.turn))} />}
      </DragGhost>
    </section>
  );
}

/** Props of `GameEngineBoard`. */
export type GameEngineBoardProps = {
  stimulus: GameEngineStimulus;
  /** The view after the last action; the opening one from the stimulus until then. */
  view?: GameView | GuessView;
  /**
   * Sends an action to the server (`games.engine.play`, or `games.guess.play` for the `guess` rules), which answers
   * with the next `view`.
   */
  onAction?: (action: StampedGameAction | StampedGuessAction) => void;
  onChange?: (next: GameEngineResponse) => void;
  onSubmit?: (response: GameEngineResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

/** The response a view stands for: its log, and whether someone has won. */
export function gameResponse(stimulus: GameEngineStimulus, view: GameView | GuessView): GameEngineResponse {
  const finished = "winners" in view ? view.winners.length > 0 : view.solved;
  return { rules: view.rules, seed: stimulus.seed, events: view.events, finished };
}

/** A game as a round: the board, and the log reported whenever the view changes. */
export function GameEngineBoard({
  stimulus,
  view = stimulus.view,
  onAction,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label,
  className,
}: GameEngineBoardProps) {
  const report = React.useRef(onChange);
  report.current = onChange;
  const count = React.useRef(view.events.length);
  useSayOnShow(stimulus.prompt);
  React.useEffect(() => {
    if (view.events.length === count.current) return;
    count.current = view.events.length;
    report.current?.(gameResponse(stimulus, view));
  }, [stimulus, view]);
  return (
    <div className={cn("grid justify-items-center gap-3", className)}>
      <div className="flex items-center gap-2">
        <p className="type-label">{stimulus.prompt}</p>
        <SayAgain text={stimulus.prompt} />
      </div>
      {"winners" in view ? (
        <GameBoard view={view} onAction={onAction} disabled={disabled || !!verdict} label={label} />
      ) : (
        <GuessBoard view={view} onAction={onAction} disabled={disabled || !!verdict} label={label} />
      )}
      {verdict && <p role="status">{verdictSentence(verdict)}</p>}
      {onSubmit && (
        <Button
          variant={view.over ? "default" : "outline"}
          size="lg"
          disabled={disabled || !!verdict || !view.over}
          onPress={() => onSubmit(gameResponse(stimulus, view))}
        >
          <Check aria-hidden />
          Check
        </Button>
      )}
    </div>
  );
}
