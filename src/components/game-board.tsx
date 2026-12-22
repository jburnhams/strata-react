import { Check, Dices } from "lucide-react";
import { MathText } from "./math-text";
import * as React from "react";
import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";
import { verdictSentence } from "../lib/verdict";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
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
// - Counters are a player's number on a ring of their colour name, so nothing depends on seeing the colour.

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
};

/** What a player did. */
export type GameAction =
  | { type: "draw" }
  | { type: "pass" }
  | { type: "quit" }
  | { type: "move"; to: string; piece?: string };

/** An action as sent: who and which turn it was chosen for, so the server drops a late retry. */
export type StampedGameAction = GameAction & { player?: string; turn?: number };

/** `strata.maths.game_engine@1` stimulus payload. */
export type GameEngineStimulus = { kind: "game_engine"; prompt: string; seed: number; view: GameView };

/** `strata.maths.game_engine@1` response. */
export type GameEngineResponse = {
  rules: string;
  seed: number;
  events: readonly Record<string, unknown>[];
  finished: boolean;
};

const SUPPLY = "supply";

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
  const send = (action: GameAction) =>
    onAction?.(view.turn_number === undefined ? action : { ...action, player: view.turn, turn: view.turn_number });
  const supplied = view.board === "baskets" || view.board === "snails";
  const move = (to: string, from?: string | null) => {
    const chosen = from && from !== SUPPLY ? from : undefined;
    send(chosen ? { type: "move", to, piece: chosen } : { type: "move", to });
  };
  const pp = usePickPlace({ locked: off || view.phase !== "move", accepts: () => true, onDrop: (s, t) => move(t, s) });
  const glow = new Set(view.legal.map((m) => m.to));
  const links = view.board === "track" ? view.spaces.flatMap((s) => (s.next ?? []).map((n) => [s, n] as const)) : [];
  const at = new Map(view.spaces.map((s) => [s.id, s]));
  const drawn = view.drawn?.join(" and ");
  const winners = view.winners.map((w) => who(view, w)).join(" and ");
  return (
    <section aria-label={label} className={cn("grid min-w-0 justify-items-center gap-3", className)}>
      <p role="status" className="type-heading">
        {view.over
          ? winners
            ? `${winners} won. Well played, everyone.`
            : "Game over. Well played, everyone."
          : `${who(view, view.turn)}'s turn`}
      </p>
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
      <div className="relative aspect-square w-full max-w-md overflow-visible rounded-surface border border-border bg-surface-sunken">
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
          const here = view.pieces.filter((p) => p.at === s.id);
          const goalOf = view.board === "grid" ? Object.keys(view.goals).filter((p) => view.goals[p] === s.id) : [];
          const filled =
            view.board === "slots" &&
            view.pieces.some(
              (p) =>
                p.at.startsWith(`${s.id.split(":")[0]}:`) && Number(p.at.split(":")[1]) >= s.number! && s.number! > 0,
            );
          const t = pp.target(s.id);
          const name = [
            spaceName(view, s),
            ...here.map((p) => `${who(view, p.player)} counter`),
            goalOf.length ? "goal" : "",
            glow.has(s.id) ? "you can go here" : "",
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
            </AriaButton>
          );
        })}
        {view.board !== "slots" &&
          view.board !== "snails" &&
          view.pieces.map((p) => {
            const s = at.get(p.at)!;
            const n = view.players.findIndex((q) => q.id === p.player);
            const same = view.pieces.filter((q) => q.at === p.at).indexOf(p);
            const src = pp.source(p.id);
            const own = !off && p.player === view.turn && view.board !== "baskets";
            const style = {
              left: `calc(${s.x * 100}% + ${same * 10 - 5}px)`,
              top: `calc(${s.y * 100}% - ${same * 4}px)`,
            };
            const cls = cn(
              "absolute flex size-7 touch-none after:absolute after:-inset-2.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-pill border-2 border-foreground bg-primary type-caption text-primary-foreground motion-safe:transition-[left,top] motion-safe:duration-300",
              !own && "pointer-events-none",
              p.player !== view.players[0]?.id && "bg-card text-foreground",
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
            return (
              <AriaButton
                key={p.id}
                {...src}
                aria-label={counter}
                aria-pressed={pp.held === p.id}
                style={style}
                className={cls}
              >
                {n + 1}
              </AriaButton>
            );
          })}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {supplied && !off && view.phase === "move" && (
          <AriaButton
            {...pp.source(SUPPLY)}
            aria-pressed={pp.held === SUPPLY}
            className="press size-12 touch-none cursor-pointer rounded-pill border-2 border-foreground bg-primary text-primary-foreground"
          >
            <span className="sr-only">Your counter</span>
          </AriaButton>
        )}
        <Button
          variant={view.over ? "outline" : "default"}
          size="lg"
          disabled={off || view.phase !== "draw"}
          onPress={() => send({ type: "draw" })}
        >
          <Dices aria-hidden />
          {view.dice ? "Throw" : "Take a card"}
        </Button>
        <Button size="lg" disabled={off || view.phase !== "move"} onPress={() => send({ type: "pass" })}>
          I can't go
        </Button>
      </div>
      <p role="status" className="type-figure tabular-nums">
        {drawn === undefined ? "" : `${view.dice ? "You threw" : "Your card is"} ${drawn}`}
      </p>
    </section>
  );
}

/** Props of `GameEngineBoard`. */
export type GameEngineBoardProps = {
  stimulus: GameEngineStimulus;
  /** The view after the last action; the opening one from the stimulus until then. */
  view?: GameView;
  /** Sends an action to the server (`games.engine.play`), which answers with the next `view`. */
  onAction?: (action: StampedGameAction) => void;
  onChange?: (next: GameEngineResponse) => void;
  onSubmit?: (response: GameEngineResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

/** The response a view stands for: its log, and whether someone has won. */
export function gameResponse(stimulus: GameEngineStimulus, view: GameView): GameEngineResponse {
  return { rules: view.rules, seed: stimulus.seed, events: view.events, finished: view.winners.length > 0 };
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
      <GameBoard view={view} onAction={onAction} disabled={disabled || !!verdict} label={label} />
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
