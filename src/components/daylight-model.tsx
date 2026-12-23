import * as React from "react";
import { Label, Slider, SliderThumb, SliderTrack } from "react-aria-components";
import { cn } from "../lib/utils";
import { ChoiceGroup } from "./field";

// The Earth carried round a lamp with its axis held still (learning-research `nature_museum_dispatch`, "Two
// hemispheres"). Shaped that way because:
// - The axis is drawn leaning the same way everywhere: that it does not swing round to follow the lamp is the idea.
// - The half turned from the lamp is shaded as it would be seen from here, so the picture shows which pole is in light;
//   it is striped, which reads in light and dark alike. The hours of daylight are numbers only the app gives (strata-python `science.day_length`), after the predictions.
// - The Earth moves by dragging it round the orbit or by the slider, which keys work. The two places asked about are
//   called A and B, not by month, which would answer the question.

/** Which half gets the longer day. */
export type LongerDay = "north" | "south" | "same";

/** A place on the orbit to predict at: `position` in degrees from the March equinox. */
export type OrbitPlace = { position: number; label: string };

/** Props of `DaylightModel`. */
export type DaylightModelProps = {
  /** Names the model ("Days round the year"). */
  label: string;
  /** Where the Earth is, degrees round its orbit from the March equinox. */
  position: number;
  onPositionChange?: (position: number) => void;
  places?: readonly OrbitPlace[];
  /** The learner's answers, by position. */
  predictions: Readonly<Record<number, LongerDay | undefined>>;
  onPredict?: (position: number, longer: LongerDay) => void;
  /** Hours of daylight where the Earth is, once the app tells. */
  hours?: { north: number; south: number };
  locked?: boolean;
  className?: string;
};

const PLACES: OrbitPlace[] = [
  { position: 90, label: "A" },
  { position: 270, label: "B" },
];
const CX = 160;
const CY = 100;
// The drawing and the drag maths both read the view box from here.
const VIEW = { top: -14, width: 320, height: 224 };
const RX = 115;
const RY = 58;
const EARTH = 30;
const TILT = 23.4;
const RAD = Math.PI / 180;

/** Where the Earth is drawn: the June end (90) on the left, so that the leaning north pole faces the lamp there. */
export function orbitPoint(position: number) {
  return { x: CX - RX * Math.sin(position * RAD), y: CY + RY * Math.cos(position * RAD) };
}

/** The shaded half of a globe of radius `r`, lit from a lamp `side` across (-1 to 1) and `depth` towards the viewer. */
export function nightPath(r: number, position: number) {
  const side = Math.sin(position * RAD);
  const depth = -Math.cos(position * RAD);
  const dir = side >= 0 ? 1 : -1;
  const edge: string[] = [];
  const rim: string[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 24;
    const y = r * Math.sin(a);
    const w = r * Math.cos(a);
    edge.push(`${(-dir * depth * w).toFixed(1)} ${y.toFixed(1)}`);
    rim.unshift(`${(-dir * w).toFixed(1)} ${y.toFixed(1)}`);
  }
  return `M${[...edge, ...rim].join("L")}Z`;
}

/** Carry a tilted Earth round a lamp and predict which half has the longer day. */
export function DaylightModel({
  label,
  position,
  onPositionChange,
  places = PLACES,
  predictions,
  onPredict,
  hours,
  locked = false,
  className,
}: DaylightModelProps) {
  const name = React.useId();
  const svg = React.useRef<SVGSVGElement>(null);
  const movable = !locked && onPositionChange !== undefined;
  const held = React.useRef(false);
  const drag = (e: React.PointerEvent) => {
    if (!held.current || !movable) return;
    const box = svg.current!.getBoundingClientRect();
    const scale = box.width / VIEW.width || 1;
    const x = (e.clientX - box.left) / scale - CX;
    const y = (e.clientY - box.top) / scale + VIEW.top - CY;
    const at = Math.atan2(-x / RX, y / RY) / RAD;
    onPositionChange(Math.round((at + 360) % 360) % 360);
  };
  const earth = orbitPoint(position);
  const lamp = (
    <g data-lamp>
      <circle cx={CX} cy={CY} r={16} className="fill-warning stroke-foreground" strokeWidth={1.5} />
      <path
        d={`M${CX} ${CY - 26}v6M${CX} ${CY + 20}v6M${CX - 26} ${CY}h6M${CX + 20} ${CY}h6`}
        className="stroke-warning"
        strokeWidth={3}
      />
    </g>
  );
  const behind = earth.y < CY;
  const globe = (
    <g data-earth transform={`translate(${earth.x} ${earth.y})`} className={movable ? "cursor-grab" : undefined}>
      <circle r={EARTH} className="fill-warning-subtle" />
      <path data-night d={nightPath(EARTH, position)} fill={`url(#${name}-night)`} />
      <g transform={`rotate(${TILT})`} className="stroke-foreground" strokeWidth={1.5} fill="none">
        <circle r={EARTH} />
        <path d={`M${-EARTH} 0H${EARTH}`} strokeDasharray="4 3" />
        <path d={`M0 ${-EARTH - 9}V${-EARTH}M0 ${EARTH}V${EARTH + 9}`} strokeWidth={2.5} />
        <text y={-EARTH - 12} textAnchor="middle" className="type-caption fill-foreground" stroke="none">
          N
        </text>
      </g>
    </g>
  );
  const where = places.find((p) => p.position === position);
  return (
    <section aria-label={label} className={cn("grid min-w-0 gap-3", className)}>
      <svg
        ref={svg}
        viewBox={`0 ${VIEW.top} ${VIEW.width} ${VIEW.height}`}
        role="img"
        aria-label={`The Earth ${where ? `at ${where.label}` : "on its way round the lamp"}, its axis leaning the same way as everywhere`}
        className={cn("w-full max-w-xl select-none", movable && "touch-none")}
        onPointerDown={(e) => {
          if (!movable || !(e.target as Element).closest("[data-earth]")) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          held.current = true;
        }}
        onPointerMove={drag}
        onPointerUp={() => (held.current = false)}
        onPointerCancel={() => (held.current = false)}
      >
        {/* Night is hatched, not darkened: the theme's ink is pale in a dark theme. */}
        <pattern id={`${name}-night`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={5} height={5} className="fill-card" />
          <path d="M0 0V5" className="stroke-foreground" strokeWidth={3} />
        </pattern>
        <ellipse cx={CX} cy={CY} rx={RX} ry={RY} fill="none" className="stroke-border" strokeDasharray="5 4" />
        {places.map((p) => {
          const at = orbitPoint(p.position);
          return (
            <g key={p.position}>
              <circle cx={at.x} cy={at.y} r={4} className="fill-muted-foreground" />
              <text x={at.x} y={at.y + EARTH + 24} textAnchor="middle" className="type-label fill-foreground">
                {p.label}
              </text>
            </g>
          );
        })}
        {behind ? globe : lamp}
        {behind ? lamp : globe}
      </svg>
      <p className="type-caption">The striped half is in night.</p>
      {onPositionChange && (
        <Slider
          value={position}
          onChange={(v) => onPositionChange(v as number)}
          minValue={0}
          maxValue={359}
          step={15}
          isDisabled={locked}
          className="grid max-w-xl gap-1"
        >
          <Label className="type-label">Move the Earth round the lamp</Label>
          <SliderTrack className="relative h-11 w-full cursor-pointer">
            <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-pill bg-border" />
            <SliderThumb className="top-1/2 size-6 rounded-pill border-2 border-info bg-card outline-offset-2" />
          </SliderTrack>
        </Slider>
      )}
      {hours && (
        <p role="status" className="type-body">
          Daylight: north {hours.north.toFixed(1)} hours, south {hours.south.toFixed(1)} hours
        </p>
      )}
      <div inert={locked || onPredict === undefined || undefined} className="grid gap-3">
        {places.map((p) => (
          <ChoiceGroup
            key={p.position}
            name={`${name}-${p.position}`}
            legend={`With the Earth at ${p.label}, which half has the longer day?`}
            choices={[
              { value: "north", label: "The north half" },
              { value: "south", label: "The south half" },
              { value: "same", label: "Both the same" },
            ]}
            value={predictions[p.position] ?? ""}
            onChange={(v) => onPredict?.(p.position, v as LongerDay)}
          />
        ))}
      </div>
    </section>
  );
}
