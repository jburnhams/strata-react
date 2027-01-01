import * as React from "react";
import { mergeProps, useButton, useFocusRing, useHover } from "react-aria";
import { Button as AriaButton } from "react-aria-components";
import { beginShowing } from "../lib/showing";
import { cn } from "../lib/utils";
import { Picture } from "./picture";

// The map a route question is drawn on once its places have pictures (`PathNode.picture`): roads over grass, from a dog to
// its bone. Flashtap's owner, 2027-01-01, of the plain one: numbers on the lines read as their lengths, and "it should ask
// for the actual line to be clicked". So:
// - A road is a road: wide, smooth at its bends, with a dashed middle. It is the answer and takes the press itself, all
//   along its width, and lights up under the mouse; nothing beside it stands for it.
// - Nothing is written on it. A junction that is only a bend is not drawn, and a road's name is for a screen reader.
// - The box stays square, as the question's 0 to 1 is: stretched, a shorter road could look longer. For the same reason a
//   bend is cut only a little (`BEND`).
// - Marked, the start's picture walks the road, and the roads take the colours of the strips that compare their lengths.

/** A picture on the map that is only to look at: a tree, a pond. */
export type RoadMapScenery = { picture: string; x: number; y: number };
export type RoadMapPlace = { id: string; x: number; y: number; picture?: string; label?: string };
export type RoadMapRoad = {
  id: string;
  points: readonly (readonly [number, number])[];
  /** A stroke role to draw it in once marked. */
  tone?: string;
};

/** Props of `RoadMap`. */
export type RoadMapProps = {
  places: readonly RoadMapPlace[];
  roads: readonly RoadMapRoad[];
  scenery?: readonly RoadMapScenery[];
  /** The roads or places chosen. */
  chosen?: readonly string[];
  /** Called with a road as it is pressed. Left out, the roads can still be read but not pressed. */
  onRoad?: (id: string) => void;
  /** The places that can be pressed, and what is called with one. */
  pressable?: readonly string[];
  onPlace?: (id: string) => void;
  /** Walk this picture along these points. */
  walk?: { picture: string; from: string; points: readonly (readonly [number, number])[] } | null;
  /** The app's picture for a name that is not an icon's. */
  art?: (id: string) => string | undefined;
  label: string;
  className?: string;
};

const BEND = 5;
const PLACE = 18;
const THING = 10;
const WALK_MS = 2400;

/** The path through `points` (0 to 1) on a map 100 across, each bend rounded by at most `bend`. */
export function roadPath(points: readonly (readonly [number, number])[], bend = BEND): string {
  const at = points.map(([x, y]) => [x * 100, y * 100] as const);
  const f = (n: number) => String(Math.round(n * 100) / 100);
  const first = at[0];
  if (!first) return "";
  let d = `M${f(first[0])} ${f(first[1])}`;
  for (let i = 1; i < at.length; i++) {
    const p = at[i]!;
    const next = at[i + 1];
    if (!next) {
      d += `L${f(p[0])} ${f(p[1])}`;
      break;
    }
    const towards = (q: readonly [number, number]) => {
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const r = Math.min(bend, length / 2) / length;
      return `${f(p[0] + (q[0] - p[0]) * r)} ${f(p[1] + (q[1] - p[1]) * r)}`;
    };
    d += `L${towards(at[i - 1]!)}Q${f(p[0])} ${f(p[1])} ${towards(next)}`;
  }
  return d;
}

function Drawn({ name, art }: { name: string; art?: RoadMapProps["art"] }) {
  const src = art?.(name);
  return src ? (
    <img src={src} alt="" aria-hidden draggable={false} className="size-full object-contain" />
  ) : (
    <Picture name={name} label="" className="size-full" />
  );
}

const spot = (x: number, y: number, size: number): React.CSSProperties => ({
  left: `${x * 100}%`,
  top: `${y * 100}%`,
  width: `${size}%`,
  height: `${size}%`,
});
const AT = "absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center";

/** What takes a road's press: an unseen line as wide as the road. React Aria's hooks, since its `Button` is an HTML one. */
function PressedRoad({
  d,
  name,
  chosen,
  onPress,
  onOver,
  onFocused,
}: {
  d: string;
  name: string;
  chosen: boolean;
  onPress?: () => void;
  onOver: (on: boolean) => void;
  onFocused: (on: boolean) => void;
}) {
  const ref = React.useRef<SVGPathElement>(null);
  const isDisabled = !onPress;
  const { buttonProps } = useButton({ elementType: "path", isDisabled, onPress, "aria-label": name }, ref);
  const { hoverProps } = useHover({ isDisabled, onHoverChange: onOver });
  const { focusProps, isFocusVisible } = useFocusRing();
  const tell = React.useEffectEvent(onFocused);
  React.useEffect(() => {
    if (!isFocusVisible) return;
    tell(true);
    return () => tell(false);
  }, [isFocusVisible]);
  return (
    <path
      {...mergeProps(buttonProps, hoverProps, focusProps)}
      ref={ref}
      aria-pressed={chosen}
      d={d}
      fill="none"
      strokeWidth={14}
      style={{ pointerEvents: "stroke" }}
      className={cn("stroke-transparent outline-none", !isDisabled && "cursor-pointer")}
    />
  );
}

/** Places with pictures, joined by roads that are pressed themselves. */
export function RoadMap({
  places,
  roads,
  scenery = [],
  chosen = [],
  onRoad,
  pressable = [],
  onPlace,
  walk,
  art,
  label,
  className,
}: RoadMapProps) {
  const [over, setOver] = React.useState<string | null>(null);
  const [focused, setFocused] = React.useState<string | null>(null);
  const walking = walk ? roadPath(walk.points) : "";
  // An app's "Next" waits for the walk (`useShowing`).
  React.useEffect(() => {
    if (!walking) return;
    const end = beginShowing();
    const timer = setTimeout(end, WALK_MS);
    return () => {
      clearTimeout(timer);
      end();
    };
  }, [walking]);
  const lines = roads.map((r) => ({ ...r, d: roadPath(r.points) }));
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "relative aspect-square w-full max-w-lg overflow-hidden rounded-surface bg-success-subtle",
        className,
      )}
    >
      {scenery.map((s, i) => (
        <span key={i} aria-hidden data-scenery className={AT} style={spot(s.x, s.y, THING)}>
          <Drawn name={s.picture} art={art} />
        </span>
      ))}
      <svg role="group" aria-label="Roads" viewBox="0 0 100 100" className="absolute inset-0 size-full">
        {/* The keyboard's place, outside the edge, so it shows on a chosen road too. */}
        {lines
          .filter((r) => r.id === focused)
          .map((r) => (
            <path
              key={r.id}
              aria-hidden
              data-focus={r.id}
              d={r.d}
              fill="none"
              strokeWidth={18}
              strokeLinecap="round"
              className="stroke-ring"
            />
          ))}
        {/* Every edge first, then every surface, so roads that meet run into each other. */}
        {lines.map((r) => (
          <path
            key={r.id}
            aria-hidden
            d={r.d}
            fill="none"
            strokeWidth={chosen.includes(r.id) || over === r.id ? 13 : 11}
            strokeLinecap="round"
            className={cn(
              "transition-state",
              chosen.includes(r.id) ? "stroke-primary" : over === r.id ? "stroke-ring" : "stroke-input",
            )}
          />
        ))}
        {lines.map((r) => (
          <path
            key={r.id}
            aria-hidden
            data-road={r.id}
            d={r.d}
            fill="none"
            strokeWidth={9}
            strokeLinecap="round"
            className={chosen.includes(r.id) ? "stroke-info-subtle" : "stroke-card"}
          />
        ))}
        {lines.map((r) => (
          <path
            key={r.id}
            aria-hidden
            d={r.d}
            fill="none"
            strokeWidth={r.tone ? 3 : 1}
            strokeDasharray={r.tone ? undefined : "3 3"}
            className={r.tone ?? "stroke-muted-foreground"}
          />
        ))}
        {pressable.length === 0 &&
          lines.map((r, i) => (
            <PressedRoad
              key={r.id}
              d={r.d}
              name={`Road ${i + 1}`}
              chosen={chosen.includes(r.id)}
              onPress={onRoad && (() => onRoad(r.id))}
              onOver={(on) => setOver(on ? r.id : null)}
              onFocused={(on) => setFocused(on ? r.id : null)}
            />
          ))}
      </svg>
      {places.map((p) => {
        // The picture leaves its place to walk, except one that is an answer: that has to stay to be changed.
        if (!p.picture || (walk?.from === p.id && !pressable.includes(p.id))) return null;
        const name = p.label ?? p.picture.replace(/^[a-z]+:/, "").replaceAll("-", " ");
        return pressable.includes(p.id) ? (
          <AriaButton
            key={p.id}
            data-place={p.id}
            aria-label={name}
            aria-pressed={chosen.includes(p.id)}
            isDisabled={!onPlace}
            onPress={() => onPlace?.(p.id)}
            className={cn(
              AT,
              "press cursor-pointer rounded-surface border-2 border-border bg-card p-1 disabled:cursor-default",
              chosen.includes(p.id) && "border-primary bg-info-subtle",
            )}
            style={spot(p.x, p.y, PLACE)}
          >
            <Drawn name={p.picture} art={art} />
          </AriaButton>
        ) : (
          // The press goes through to the road under it.
          <span
            key={p.id}
            data-place={p.id}
            role="img"
            aria-label={name}
            className={cn(AT, "pointer-events-none")}
            style={spot(p.x, p.y, PLACE)}
          >
            <Drawn name={p.picture} art={art} />
          </span>
        );
      })}
      {walk && (
        <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full">
          <g data-walker className="walk-road" style={{ offsetPath: `path("${walking}")`, offsetRotate: "0deg" }}>
            <foreignObject x={-PLACE / 2} y={-PLACE / 2} width={PLACE} height={PLACE}>
              <div className="grid size-full">
                <Drawn name={walk.picture} art={art} />
              </div>
            </foreignObject>
          </g>
        </svg>
      )}
    </div>
  );
}
