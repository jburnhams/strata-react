import { Flag, Square, Triangle, X } from "lucide-react";
import { cn } from "../lib/utils";

// A character on a grid with a goal, walls and pits: the board a child's program runs on (issue #499), and, with a key
// and a compass, a simple map. It draws a state; it never runs a program. The app steps the program on the server
// (strata-python `exercises.run`, which uses these same field names) and moves the character by changing `position`
// and `facing`, so what is drawn is always a state the rules produced. Shaped that way because:
// - The character is an arrow in a circle, not a picture of a robot: which way it faces is never in doubt (as
//   `TurnArrow`), and a left or a right turn is a visible turn of the arrow.
// - Cells are named by place ("column 2, row 1") in the description, and the picture is one `img` whose name says where
//   the character is, which way it faces, and where the goal is, because those are the facts a predict round asks
//   about; a round that asks for the end cell passes its own `label`.
// - `path` draws where it has been as a trail of dots, so a learner can see a run and compare it with what they
//   predicted. `legend` and `compass` turn it into a map: a legend of the symbols and an N arrow, for "use simple compass
//   directions, aerial views and simple maps with a key".
// - Walls are the `foreground` ink, pits the `danger` role with a mark as well as colour, the goal `success` with a flag.

/** Which way the character faces, as the compass names it. */
export type Heading = "north" | "east" | "south" | "west";
/** A cell on the grid, `[x, y]` from the top left (y grows downwards, as on the screen). */
export type GridCell = readonly [x: number, y: number];

/** Props of `GridWorld`. */
export type GridWorldProps = {
  /** Cells across and down, 1 to 12. */
  width: number;
  height: number;
  /** Where the character is now, and which way it faces. */
  position: GridCell;
  facing: Heading;
  /** The goal cell. */
  goal: GridCell;
  /** Cells it cannot enter. */
  walls?: readonly GridCell[];
  /** Cells it falls in. */
  pits?: readonly GridCell[];
  /** Cells it has crossed, in order, drawn as a trail. */
  path?: readonly GridCell[];
  /** Draw a legend naming the symbols (a map's key). */
  legend?: boolean;
  /** Draw a north arrow (a map's compass). */
  compass?: boolean;
  /** What a screen reader hears; by default where the character is, which way it faces and where the goal is. */
  label?: string;
  className?: string;
};

const CELL = 40;
const ROTATE: Record<Heading, number> = { north: 0, east: 90, south: 180, west: 270 };

function place(c: GridCell): string {
  return `column ${c[0] + 1}, row ${c[1] + 1}`;
}

/** The grid in words: "A 4 by 3 grid. The robot is at column 1, row 1, facing east. The goal is at column 4, row 1." */
export function gridWorldWords(
  width: number,
  height: number,
  position: GridCell,
  facing: Heading,
  goal: GridCell,
  walls: readonly GridCell[] = [],
  pits: readonly GridCell[] = [],
): string {
  const list = (name: string, cells: readonly GridCell[]) =>
    cells.length ? ` ${name}: ${cells.map(place).join("; ")}.` : "";
  return `A ${width} by ${height} grid. The robot is at ${place(position)}, facing ${facing}. The goal is at ${place(goal)}.${list("Walls", walls)}${list("Pits", pits)}`;
}

/** A grid with a character, a goal, walls and pits; the board a program runs on, or a simple map with a key and a compass. */
export function GridWorld({
  width,
  height,
  position,
  facing,
  goal,
  walls = [],
  pits = [],
  path = [],
  legend: showKey = false,
  compass = false,
  label,
  className,
}: GridWorldProps) {
  if (![width, height].every((n) => Number.isInteger(n) && n >= 1 && n <= 12))
    throw new RangeError(`the grid is 1 to 12 cells each way, not ${width} by ${height}`);
  const all: [string, GridCell][] = [
    ["the robot", position],
    ["the goal", goal],
    ...walls.map((c): [string, GridCell] => ["a wall", c]),
    ...pits.map((c): [string, GridCell] => ["a pit", c]),
    ...path.map((c): [string, GridCell] => ["the path", c]),
  ];
  for (const [what, [x, y]] of all)
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= width || y >= height)
      throw new RangeError(`${what} is outside the grid at (${x}, ${y})`);
  const at = (cells: readonly GridCell[], x: number, y: number) => cells.some((c) => c[0] === x && c[1] === y);
  if (at(walls, position[0], position[1])) throw new RangeError("the robot cannot be in a wall");
  const W = width * CELL;
  const H = height * CELL;
  const cx = (c: GridCell) => c[0] * CELL + CELL / 2;
  const cy = (c: GridCell) => c[1] * CELL + CELL / 2;
  return (
    <div className={cn("inline-flex flex-col gap-2", className)}>
      <div className="flex items-start gap-3">
        <svg
          viewBox={`-2 -2 ${W + 4} ${H + 4}`}
          role="img"
          aria-label={label ?? gridWorldWords(width, height, position, facing, goal, walls, pits)}
          className="block h-auto w-72 max-w-full"
        >
          <rect x={0} y={0} width={W} height={H} className="fill-card stroke-foreground" strokeWidth={2} />
          {Array.from({ length: height }, (_, y) =>
            Array.from({ length: width }, (_, x) => (
              <rect
                key={`${x},${y}`}
                x={x * CELL}
                y={y * CELL}
                width={CELL}
                height={CELL}
                fill="none"
                className="stroke-border"
              />
            )),
          )}
          {walls.map((c) => (
            <rect
              key={`w${c}`}
              x={c[0] * CELL + 2}
              y={c[1] * CELL + 2}
              width={CELL - 4}
              height={CELL - 4}
              rx={4}
              data-wall
              className="fill-foreground"
            />
          ))}
          {pits.map((c) => (
            <g key={`p${c}`} data-pit>
              <rect
                x={c[0] * CELL + 2}
                y={c[1] * CELL + 2}
                width={CELL - 4}
                height={CELL - 4}
                rx={4}
                className="fill-danger-subtle stroke-danger"
                strokeWidth={2}
              />
              <path
                d={`M${c[0] * CELL + 10} ${c[1] * CELL + 10} l${CELL - 20} ${CELL - 20} m0 ${-(CELL - 20)} l${-(CELL - 20)} ${CELL - 20}`}
                className="stroke-danger"
                strokeWidth={3}
                strokeLinecap="round"
              />
            </g>
          ))}
          <g data-goal>
            <rect
              x={goal[0] * CELL + 2}
              y={goal[1] * CELL + 2}
              width={CELL - 4}
              height={CELL - 4}
              rx={4}
              className="fill-success-subtle stroke-success"
              strokeWidth={2}
            />
            <path
              d={`M${cx(goal) - 6} ${cy(goal) + 11} V${cy(goal) - 11} L${cx(goal) + 10} ${cy(goal) - 5} L${cx(goal) - 6} ${cy(goal) + 1}`}
              className="fill-success stroke-success"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          </g>
          {path.map((c, i) => (
            <circle key={`t${i}`} cx={cx(c)} cy={cy(c)} r={3} data-trail className="fill-muted-foreground" />
          ))}
          <g data-robot transform={`translate(${cx(position)} ${cy(position)}) rotate(${ROTATE[facing]})`}>
            <circle r={15} className="fill-primary stroke-foreground" strokeWidth={2} />
            <path d="M0 -9 L7 5 L-7 5 Z" className="fill-primary-foreground" />
          </g>
        </svg>
        {compass && (
          <svg
            viewBox="0 0 30 40"
            role="img"
            aria-label="Compass: north is up"
            className="block h-16 w-10"
            data-compass
          >
            <path d="M15 4 L22 28 L15 23 L8 28 Z" className="fill-foreground" />
            <text x={15} y={39} textAnchor="middle" fontSize={11} className="fill-foreground">
              N
            </text>
          </svg>
        )}
      </div>
      {showKey && (
        <ul aria-label="Key" className="type-caption flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground" data-key>
          <li className="flex items-center gap-1">
            <Triangle aria-hidden className="size-3" /> the robot
          </li>
          <li className="flex items-center gap-1">
            <Flag aria-hidden className="size-3" /> the goal
          </li>
          <li className="flex items-center gap-1">
            <Square aria-hidden className="size-3" /> a wall
          </li>
          <li className="flex items-center gap-1">
            <X aria-hidden className="size-3" /> a pit
          </li>
        </ul>
      )}
    </div>
  );
}
