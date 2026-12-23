import * as React from "react";
import { Bookmark, FlipHorizontal2, RotateCcw, RotateCw, X } from "lucide-react";
import { Button } from "./button";
import type { ExerciseVerdict } from "./exercise-board";
import {
  AnswerBox,
  distance,
  GeoFrame,
  type GeoPoint,
  INK_HEX,
  marked,
  middle,
  PRINT,
  project,
  Sheet,
  svgPoints,
  useGeoState,
} from "./geo-sheet";
import { useAdopt } from "./use-draft";
import { isUnjudged } from "../lib/verdict";

// Rigid pieces (`strata.maths.arrange_pieces@1`): join two into different shapes, fill out a bigger copy, give each
// rabbit its second ear, or tile a floor. Shaped that way because:
// - A piece is moved by dragging, turned by its handle, buttons, two fingers or R, and flipped by button or F. Letting
//   go pulls a near corner on to a corner or side, as pieces pushed together on a table would meet.
// - A pose is the server's: the piece's own origin at `at`, flipped left to right, then turned. Turning keeps the
//   middle where it is.
// - No target outline, pose or count is ever drawn or worked out.

/** A piece's place: its origin, its turn in degrees clockwise and whether it is turned over. */
export type PiecePose = { piece: string; at: GeoPoint; turn: number; flip: boolean };

/** A rectangle of tiles laid from `cell` ([column, row]). */
export type FloorTile = { ink: string; cell: readonly [number, number]; w: number; h: number };

/** What `strata_python.maths.arrange_pieces` marks. */
export type ArrangePiecesResponse = {
  attempts?: { poses: PiecePose[] }[];
  tiles?: FloorTile[];
  inputs?: Record<string, number | string>;
};

type Joint = { at: GeoPoint; dir: number };

/** `strata.maths.arrange_pieces@1` stimulus. */
export type ArrangePiecesStimulus = {
  kind: "arrange_pieces";
  task: "join" | "outline" | "match" | "tile";
  prompt: string;
  instruction?: string;
  turn_step?: number;
  flip?: boolean;
  keep?: boolean;
  pieces?: readonly { id: string; polygon: readonly GeoPoint[]; turn: number; colour?: string; art?: string }[];
  links?: readonly { piece: string; ear: Joint; socket: Joint }[];
  floor?: { cols: number; rows: number };
  max_piece?: readonly [number, number];
  inks?: readonly string[];
  boxes?: Readonly<Record<string, string>>;
};

/** Props of `ArrangePiecesBoard`. */
export type ArrangePiecesBoardProps = {
  stimulus: ArrangePiecesStimulus;
  value?: ArrangePiecesResponse;
  onChange?: (response: ArrangePiecesResponse) => void;
  onSubmit?: (response: ArrangePiecesResponse) => void;
  verdict?: ExerciseVerdict | null;
  disabled?: boolean;
  label?: string;
  className?: string;
};

type PieceArt = NonNullable<ArrangePiecesStimulus["pieces"]>[number];

/** How near a corner is pulled on to a corner or a side, in sheet units. */
const SNAP = 18;
const PALE = ["#bfdbfe", "#fde68a", "#bbf7d0", "#fbcfe8", "#ddd6fe", "#fed7aa"];

const turned = ([x, y]: GeoPoint, degrees: number): GeoPoint => {
  const c = Math.cos((degrees * Math.PI) / 180);
  const s = Math.sin((degrees * Math.PI) / 180);
  return [x * c - y * s, x * s + y * c];
};

/** A point of a piece, on the sheet. */
export function onSheet(pose: Omit<PiecePose, "piece">, [x, y]: GeoPoint): GeoPoint {
  const [dx, dy] = turned([pose.flip ? -x : x, y], pose.turn);
  return [pose.at[0] + dx, pose.at[1] + dy];
}

const clean = (n: number) => Math.round(n * 1000) / 1000;

/** The pose turned or flipped about the piece's middle. */
export function repose(pose: PiecePose, piece: PieceArt, turn: number, flip: boolean): PiecePose {
  const local = middle(piece.polygon);
  const centre = onSheet(pose, local);
  const offset = onSheet({ at: [0, 0], turn, flip }, local);
  return {
    piece: pose.piece,
    at: [clean(centre[0] - offset[0]), clean(centre[1] - offset[1])],
    turn: ((turn % 360) + 360) % 360,
    flip,
  };
}

/** The moved pose pulled so that its nearest corner meets another piece's corner, or failing that a side. */
export function snapPose(pose: PiecePose, piece: PieceArt, others: readonly GeoPoint[][]): PiecePose {
  const mine = piece.polygon.map((v) => onSheet(pose, v));
  let best: { tier: number; d: number; move: GeoPoint } | null = null;
  for (const v of mine)
    for (const poly of others)
      for (const [i, w] of poly.entries()) {
        const side = project(v, w, poly[(i + 1) % poly.length]!);
        for (const [tier, to] of [[0, w], ...(side.t > 0 && side.t < 1 ? [[1, side.at] as const] : [])] as const) {
          const d = distance(v, to);
          if (d <= SNAP && (!best || tier < best.tier || (tier === best.tier && d < best.d)))
            best = { tier, d, move: [to[0] - v[0], to[1] - v[1]] };
        }
      }
  return best ? { ...pose, at: [clean(pose.at[0] + best.move[0]), clean(pose.at[1] + best.move[1])] } : pose;
}

const smallestOf = (pieces: readonly PieceArt[]) =>
  Math.min(
    ...pieces.map((p) => {
      const xs = p.polygon.map((v) => v[0]);
      const ys = p.polygon.map((v) => v[1]);
      return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    }),
  );

/** The part of the sheet worked on: small pieces get a smaller part, so each is 64 CSS px without paging. */
function workArea(pieces: readonly PieceArt[]): readonly [number, number] {
  const w = Math.min(1000, Math.max(560, smallestOf(pieces) * 11));
  return [w, w * 0.7];
}

function layout(pieces: readonly PieceArt[]): PiecePose[] {
  const [width, height] = workArea(pieces);
  const cols = Math.ceil(Math.sqrt(pieces.length * 1.5));
  const rows = Math.ceil(pieces.length / cols);
  return pieces.map((p, i) => {
    const slot: GeoPoint = [((i % cols) + 0.5) * (width / cols), (Math.floor(i / cols) + 0.5) * (height / rows)];
    const off = onSheet({ at: [0, 0], turn: p.turn, flip: false }, middle(p.polygon));
    return { piece: p.id, at: [clean(slot[0] - off[0]), clean(slot[1] - off[1])], turn: p.turn, flip: false };
  });
}

type State = {
  poses: PiecePose[];
  attempts: { poses: PiecePose[] }[];
  tiles: FloorTile[];
  inputs: Record<string, number | string>;
  /** The response as handed in, until something changes. */
  raw?: ArrangePiecesResponse;
};

function read(stimulus: ArrangePiecesStimulus, value: ArrangePiecesResponse | undefined): State {
  const fresh = layout(stimulus.pieces ?? []);
  const last = new Map((value?.attempts?.at(-1)?.poses ?? []).map((p) => [p.piece, p]));
  return {
    poses: fresh.map((p) => last.get(p.piece) ?? p),
    attempts: value?.attempts ?? [],
    tiles: value?.tiles ?? [],
    inputs: value?.inputs ?? {},
    // A restored join with nothing kept counts its layout, as a fresh board does.
    raw: stimulus.task === "join" && !value?.attempts?.length ? undefined : value,
  };
}

function write(stimulus: ArrangePiecesStimulus, s: State): ArrangePiecesResponse {
  if (s.raw) return s.raw;
  if (stimulus.task === "tile") return { tiles: s.tiles, inputs: s.inputs };
  return { attempts: stimulus.task === "join" ? s.attempts : [{ poses: s.poses }] };
}

/** A rabbit drawn with one ear, and a dotted place where another's ear goes. */
function Rabbit({ ear, socket }: { ear: Joint; socket: Joint }) {
  const back = turned([48, 0], ear.dir);
  const way = turned([26, 0], socket.dir);
  return (
    <g pointerEvents="none">
      <line
        x1={ear.at[0] - back[0]}
        y1={ear.at[1] - back[1]}
        x2={ear.at[0]}
        y2={ear.at[1]}
        stroke="#c08457"
        strokeWidth={15}
        strokeLinecap="round"
      />
      <line
        x1={socket.at[0]}
        y1={socket.at[1]}
        x2={socket.at[0] - way[0]}
        y2={socket.at[1] - way[1]}
        stroke="#6b7280"
        strokeWidth={8}
        strokeDasharray="2 10"
        strokeLinecap="round"
      />
      <circle r={20} fill="#e7c9a9" stroke={PRINT} strokeWidth={2} />
      <circle cx={-7} cy={-4} r={3} fill={PRINT} />
      <circle cx={7} cy={-4} r={3} fill={PRINT} />
      <path d="M-6 7Q0 12 6 7" fill="none" stroke={PRINT} strokeWidth={2} />
    </g>
  );
}

function Question({
  stimulus,
  value,
  onChange,
  onSubmit,
  verdict,
  disabled = false,
  label = "Work area",
  className,
}: ArrangePiecesBoardProps) {
  const { task, pieces = [], floor } = stimulus;
  const step = stimulus.turn_step ?? 15;
  const history = useGeoState<State>(
    undefined,
    () => read(stimulus, value),
    (s) => onChange?.(write(stimulus, s)),
  );
  const stimulusValue = React.useRef(value);
  const reported = useAdopt(value, (next) => {
    stimulusValue.current = next;
    history.reset(read(stimulus, next));
  });
  const state = history.state;
  const edit = (next: Partial<State>) => {
    const made = { ...history.now(), ...next, raw: undefined };
    reported(write(stimulus, made));
    history.set(made);
  };
  const locked = disabled || !!verdict?.correct || isUnjudged(verdict);
  const flagged = marked(verdict);
  const [selected, setSelected] = React.useState<string | null>(null);
  const [drag, setDrag] = React.useState<PiecePose | null>(null);
  const [corner, setCorner] = React.useState<{ a: GeoPoint; b: GeoPoint } | null>(null);
  const [ink, setInk] = React.useState(stimulus.inks?.[0] ?? "red");
  const [hint, setHint] = React.useState("");
  const twist = React.useRef(0);

  const art = (id: string) => pieces.find((p) => p.id === id)!;
  const poseOf = (id: string) => history.now().poses.find((p) => p.piece === id)!;
  const put = (next: PiecePose) => edit({ poses: history.now().poses.map((p) => (p.piece === next.piece ? next : p)) });
  const turnBy = (id: string, by: number) => {
    const pose = poseOf(id);
    put(repose(pose, art(id), pose.turn + by, pose.flip));
  };
  const flip = (id: string) => {
    const pose = poseOf(id);
    if (stimulus.flip) put(repose(pose, art(id), pose.turn, !pose.flip));
  };
  const outline = (p: PiecePose) => art(p.piece).polygon.map((v) => onSheet(p, v));
  const drop = (pose: PiecePose) =>
    put(
      snapPose(
        pose,
        art(pose.piece),
        history
          .now()
          .poses.filter((p) => p.piece !== pose.piece)
          .map(outline),
      ),
    );

  const shown = state.poses.map((p) => (drag?.piece === p.piece ? drag : p));
  const chosen = shown.find((p) => p.piece === selected);
  const handle = (p: PiecePose): GeoPoint => {
    const c = onSheet(p, middle(art(p.piece).polygon));
    const reach = Math.max(...outline(p).map((v) => distance(v, c)));
    return [c[0], c[1] - reach - 36 < 30 ? c[1] + reach + 36 : c[1] - reach - 36];
  };
  const grab = (from: GeoPoint, target: Element) => {
    if (target.closest("[data-turn]") && selected) {
      const start = poseOf(selected);
      const c = onSheet(start, middle(art(selected).polygon));
      const angle = (p: GeoPoint) => (Math.atan2(p[1] - c[1], p[0] - c[0]) * 180) / Math.PI;
      return (at: GeoPoint, done: boolean, cancelled?: boolean) => {
        const next = repose(
          start,
          art(selected),
          Math.round((start.turn + angle(at) - angle(from)) / step) * step,
          start.flip,
        );
        if (!done) return setDrag(next);
        setDrag(null);
        if (!cancelled && next.turn !== start.turn) put(next);
      };
    }
    const id = target.closest("[data-piece]")?.getAttribute("data-piece");
    if (!id) {
      setSelected(null);
      return null;
    }
    setSelected(id);
    const start = poseOf(id);
    let moved = false;
    return (at: GeoPoint, done: boolean, cancelled?: boolean) => {
      // The piece's middle stays on the paper.
      const c = onSheet(start, middle(art(id).polygon));
      const held = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
      const to: GeoPoint = [
        clean(start.at[0] + held(c[0] + at[0] - from[0], view[0], view[2]) - c[0]),
        clean(start.at[1] + held(c[1] + at[1] - from[1], view[1], view[3]) - c[1]),
      ];
      moved ||= distance(from, at) > 4;
      if (!done) return moved ? setDrag({ ...start, at: to }) : undefined;
      setDrag(null);
      if (moved && !cancelled) drop({ ...start, at: to });
    };
  };

  const submit = onSubmit
    ? () => {
        const now = history.now();
        const made = write(stimulus, now);
        // A shape made and not yet kept still counts when none has been kept.
        onSubmit(task === "join" && !now.raw && !now.attempts.length ? { attempts: [{ poses: now.poses }] } : made);
      }
    : undefined;

  if (task === "tile") {
    const { cols, rows } = floor!;
    const cell = Math.min(100, 900 / cols, 600 / rows);
    const view = [0, 0, cols * cell + 100, rows * cell + 100] as const;
    const [maxA, maxB] = stimulus.max_piece ?? [2, 2];
    const long = Math.max(maxA, maxB);
    const short = Math.min(maxA, maxB);
    const at = ([x, y]: GeoPoint): [number, number] => [
      Math.max(0, Math.min(cols - 1, Math.floor((x - 50) / cell))),
      Math.max(0, Math.min(rows - 1, Math.floor((y - 50) / cell))),
    ];
    const rect = (a: [number, number], b: [number, number]): FloorTile => {
      let w = Math.min(long, Math.abs(b[0] - a[0]) + 1);
      let h = Math.min(long, Math.abs(b[1] - a[1]) + 1);
      if (Math.min(w, h) > short) {
        if (w > h) h = short;
        else w = short;
      }
      return { ink, cell: [b[0] < a[0] ? a[0] - w + 1 : a[0], b[1] < a[1] ? a[1] - h + 1 : a[1]], w, h };
    };
    const covers = (t: FloorTile, [c, r]: readonly number[]) =>
      c! >= t.cell[0] && c! < t.cell[0] + t.w && r! >= t.cell[1] && r! < t.cell[1] + t.h;
    const lay = (tile: FloorTile) => {
      const tiles = history.now().tiles;
      const hit = tiles.some(
        (t) =>
          t.cell[0] < tile.cell[0] + tile.w &&
          tile.cell[0] < t.cell[0] + t.w &&
          t.cell[1] < tile.cell[1] + tile.h &&
          tile.cell[1] < t.cell[1] + t.h,
      );
      setHint(hit ? "That space is taken. Tap a tile to take it up." : "");
      if (!hit) edit({ tiles: [...tiles, tile] });
    };
    const tapCell = (c: [number, number]) => {
      const tiles = history.now().tiles;
      const old = tiles.find((t) => covers(t, c));
      if (old) edit({ tiles: tiles.filter((t) => t !== old) });
      else lay(rect(c, c));
    };
    const ghost = corner && rect(at(corner.a), at(corner.b));
    const tileArt = (t: FloorTile, key: React.Key, extra?: object) => (
      <rect
        key={key}
        x={50 + t.cell[0] * cell + 3}
        y={50 + t.cell[1] * cell + 3}
        width={t.w * cell - 6}
        height={t.h * cell - 6}
        rx={6}
        fill={INK_HEX[t.ink]}
        stroke={PRINT}
        strokeWidth={3}
        {...extra}
      />
    );
    return (
      <GeoFrame
        prompt={stimulus.prompt}
        verdict={verdict}
        disabled={disabled}
        className={className}
        hint={hint}
        onSubmit={submit}
        onUndo={history.undo}
        canUndo={history.canUndo}
        onClear={() => edit({ tiles: [] })}
        tools={
          <div role="group" aria-label="Tile colour" className="flex gap-2">
            {(stimulus.inks ?? []).map((v) => (
              <Button key={v} variant="outline" aria-pressed={ink === v} onPress={() => setInk(v)}>
                <span aria-hidden className="size-4 rounded-pill" style={{ background: INK_HEX[v] }} />
                {v}
                {ink === v ? " (in hand)" : ""}
              </Button>
            ))}
          </div>
        }
      >
        <Sheet
          label={label}
          view={view}
          minWidth={Math.ceil((32 * view[2]) / cell)}
          disabled={locked}
          step={cell}
          start={[50 + cell / 2, 50 + cell / 2]}
          onTap={(p) => tapCell(at(p))}
          onLine={(path) => lay(rect(at(path[0]!), at(path.at(-1)!)))}
          grab={(from) => {
            if (history.now().tiles.some((t) => covers(t, at(from))))
              return (_, done, cancelled) => done && !cancelled && tapCell(at(from));
            return (p, done, cancelled) => {
              if (!done) return setCorner({ a: from, b: p });
              setCorner(null);
              if (!cancelled) lay(rect(at(from), at(p)));
            };
          }}
        >
          {Array.from({ length: cols * rows }, (_, i) => (
            <rect
              key={i}
              data-cell
              x={50 + (i % cols) * cell}
              y={50 + Math.floor(i / cols) * cell}
              width={cell}
              height={cell}
              fill={flagged.has("floor") ? "#fee2e2" : "#fef9ee"}
              stroke="#9ca3af"
              strokeWidth={2}
            />
          ))}
          {state.tiles.map((t, i) => (
            <g key={i} data-tile={`${t.cell.join(",")} ${t.w}x${t.h} ${t.ink}`} className="appear">
              {tileArt(t, i)}
            </g>
          ))}
          {ghost && tileArt(ghost, "ghost", { fillOpacity: 0.4 })}
        </Sheet>
        <div className="flex flex-wrap justify-center gap-3">
          {Object.entries(stimulus.boxes ?? {}).map(([id, colour]) => (
            <AnswerBox
              key={id}
              label={`Number of ${colour} tiles`}
              value={state.inputs[id]}
              disabled={locked}
              wrong={flagged.has(id)}
              onChange={(text) => {
                const inputs = { ...history.now().inputs };
                if (text === "") delete inputs[id];
                else inputs[id] = String(Number(text)) === text ? Number(text) : text;
                edit({ inputs });
              }}
            />
          ))}
        </div>
      </GeoFrame>
    );
  }

  const smallest = smallestOf(pieces);
  // An arrangement handed in may lie beyond the part worked on; it is all shown.
  const given = (stimulusValue.current?.attempts?.at(-1)?.poses ?? []).flatMap(outline);
  const area = workArea(pieces);
  const view = [
    Math.min(0, ...given.map((p) => p[0] - 10)),
    Math.min(0, ...given.map((p) => p[1] - 10)),
    Math.max(area[0], ...given.map((p) => p[0] + 10)),
    Math.max(area[1], ...given.map((p) => p[1] + 10)),
  ] as const;
  const box = [view[0], view[1], view[2] - view[0], view[3] - view[1]] as const;
  const link = (id: string) => stimulus.links?.find((l) => id === l.piece || id.startsWith(`${l.piece}-`));
  const drawPiece = (p: PiecePose, i: number) => (
    <>
      <polygon
        points={svgPoints(art(p.piece).polygon)}
        fill={INK_HEX[art(p.piece).colour ?? ""] ?? PALE[i % PALE.length]}
        stroke={flagged.has(p.piece) ? "#d92d20" : selected === p.piece ? "#1f5fbf" : PRINT}
        strokeWidth={selected === p.piece || flagged.has(p.piece) ? 6 : 3}
        strokeLinejoin="round"
      />
      {link(p.piece) && <Rabbit ear={link(p.piece)!.ear} socket={link(p.piece)!.socket} />}
    </>
  );
  const css = (p: PiecePose) => `translate(${p.at[0]}px, ${p.at[1]}px) rotate(${p.turn}deg) scaleX(${p.flip ? -1 : 1})`;

  return (
    <GeoFrame
      prompt={stimulus.prompt}
      verdict={verdict}
      disabled={disabled}
      className={className}
      onSubmit={submit}
      onUndo={history.undo}
      canUndo={history.canUndo}
      onClear={() => edit({ poses: layout(pieces), attempts: [] })}
      tools={
        <>
          <Button variant="outline" disabled={!selected} onPress={() => turnBy(selected!, -step)}>
            <RotateCcw aria-hidden />
            Turn left
          </Button>
          <Button variant="outline" disabled={!selected} onPress={() => turnBy(selected!, step)}>
            <RotateCw aria-hidden />
            Turn right
          </Button>
          {stimulus.flip && (
            <Button variant="outline" disabled={!selected} onPress={() => flip(selected!)}>
              <FlipHorizontal2 aria-hidden />
              Flip
            </Button>
          )}
          {stimulus.keep && (
            <Button
              variant="outline"
              onPress={() => edit({ attempts: [...history.now().attempts, { poses: history.now().poses }].slice(-12) })}
            >
              <Bookmark aria-hidden />
              Keep this shape
            </Button>
          )}
        </>
      }
    >
      <Sheet
        label={label}
        view={box}
        disabled={locked}
        minWidth={Math.min(1600, Math.ceil((64 * box[2]) / smallest))}
        grab={grab}
        onTwist={(degrees) => {
          if (!selected) return;
          twist.current += degrees;
          const steps = Math.trunc(twist.current / step);
          if (steps) {
            twist.current -= steps * step;
            turnBy(selected, steps * step);
          }
        }}
      >
        {shown.map((p, i) => (
          <g
            key={p.piece}
            data-piece={p.piece}
            data-turn-by={p.turn}
            data-flipped={p.flip || undefined}
            role={locked ? undefined : "button"}
            tabIndex={locked ? undefined : 0}
            aria-label={`Piece ${i + 1}: arrows move, R turns, F flips`}
            aria-pressed={locked ? undefined : selected === p.piece}
            className="cursor-grab focus-visible:outline-2 focus-visible:outline-ring"
            style={{
              transform: css(p),
              transition: drag?.piece === p.piece ? undefined : "transform var(--motion-moment) var(--ease-moment)",
            }}
            onFocus={() => setSelected(p.piece)}
            onKeyDown={(e) => {
              if (locked) return;
              const k = e.shiftKey ? 2 : 10;
              const move = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key];
              const now = poseOf(p.piece);
              if (move) put({ ...now, at: [clean(now.at[0] + move[0]!), clean(now.at[1] + move[1]!)] });
              else if (e.key === "r" || e.key === "R") turnBy(p.piece, e.shiftKey ? -step : step);
              else if (e.key === "f" || e.key === "F") flip(p.piece);
              // Lets go of the piece where it is, pulled on to a neighbour.
              else if (e.key === "Enter") drop(now);
              else return;
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {drawPiece(p, i)}
          </g>
        ))}
        {chosen && !locked && (
          <g data-turn className="cursor-grab">
            <line
              x1={onSheet(chosen, middle(art(chosen.piece).polygon))[0]}
              y1={onSheet(chosen, middle(art(chosen.piece).polygon))[1]}
              x2={handle(chosen)[0]}
              y2={handle(chosen)[1]}
              stroke="#1f5fbf"
              strokeWidth={3}
              strokeDasharray="6 6"
            />
            <circle
              cx={handle(chosen)[0]}
              cy={handle(chosen)[1]}
              r={26}
              fill="#dbeafe"
              stroke="#1f5fbf"
              strokeWidth={4}
            />
            <text x={handle(chosen)[0]} y={handle(chosen)[1] + 11} textAnchor="middle" fontSize={32} fill="#1f5fbf">
              ↻
            </text>
          </g>
        )}
      </Sheet>
      {stimulus.keep && state.attempts.length > 0 && (
        <ul aria-label="Shapes kept" className="flex flex-wrap justify-center gap-3">
          {state.attempts.map((a, n) => {
            const all = a.poses.flatMap(outline);
            const xs = all.map((p) => p[0]);
            const ys = all.map((p) => p[1]);
            const w = Math.max(...xs) - Math.min(...xs);
            const h = Math.max(...ys) - Math.min(...ys);
            return (
              <li key={n} className="flex items-center gap-1 rounded-surface border border-border p-2 appear">
                <svg
                  role="img"
                  aria-label={`Kept shape ${n + 1}`}
                  viewBox={`${Math.min(...xs) - 6} ${Math.min(...ys) - 6} ${w + 12} ${h + 12}`}
                  className={flagged.has(`shape${n + 1}`) ? "size-20 beckon" : "size-20"}
                >
                  {a.poses.map((p, i) => (
                    <polygon
                      key={p.piece}
                      points={svgPoints(outline(p))}
                      fill={PALE[i % PALE.length]}
                      stroke={PRINT}
                      strokeWidth={3}
                    />
                  ))}
                </svg>
                {!locked && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove kept shape ${n + 1}`}
                    onPress={() => edit({ attempts: history.now().attempts.filter((_, i) => i !== n) })}
                  >
                    <X aria-hidden />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </GeoFrame>
  );
}

/** Pieces to drag, turn and flip, or a floor to tile; it reports an arrangement and never marks it. */
export function ArrangePiecesBoard(props: ArrangePiecesBoardProps) {
  return <Question key={JSON.stringify(props.stimulus)} {...props} />;
}
