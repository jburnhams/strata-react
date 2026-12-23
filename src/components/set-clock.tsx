import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { mergeProps, useFocusRing, useMove } from "react-aria";
import { cn } from "../lib/utils";
import {
  at,
  C,
  ClockDial,
  ClockHand,
  ClockHub,
  clockParts,
  clockViewBox,
  clockWords,
  handAngles,
  type ClockFaceStyle,
  type ClockParts,
} from "./clock-face";

// A clock whose hands are moved to a time: key stage 1's "draw the hands on a clock face to show these times",
// asked for by Flashtap's owner on 2026-11-29 ("drawing the hands ... and anything else related"). Shaped that way
// because:
// - It is the `ClockFace` a learner has been reading, in any of its faces (`face` and the same part props), so
//   setting a time looks like the clocks that were read; only the hands answer the pointer and the keys.
// - A real clock's hands are geared (`geared`, on by default): the minute hand carried past 12 moves the hour on, and
//   the hour hand sits between the numbers as the minutes pass. That is the thing being learnt, so the control does
//   it rather than letting a learner set an hour hand that no real clock could show. A grown-up's exercise can turn
//   it off.
// - Pressing anywhere on the face takes the nearer hand there (by angle, with the short hour hand preferred near the
//   centre), and dragging carries it round: a small child cannot be asked to grab a 5-unit-wide hand on a phone. The
//   minute hand snaps to `step` minutes (5 by default; 30, 15 or 1 for the other steps), so a learner aiming for
//   twenty past is not marked wrong for 4:19.
// - Each hand is a `slider` in a labelled group, named "Hour hand" and "Minute hand", its value said as the time in
//   words ("quarter past three"): arrow keys move it one step (Right and Up forward), Page Up and Page Down a quarter of
//   an hour or three hours. A learner on a keyboard or a screen reader sets the same times.
// React Aria first: `useSliderThumb` and `useSliderState` (react-aria `slider/useSliderThumb`, react-stately
// `slider/useSliderState`, read in node_modules) place a thumb along a straight track from its bounding box and clamp
// the value at the ends (`clamp` in `setThumbValue`), so neither can take a hand round a circle or carry the minutes
// past 12 into the next hour. The keyboard model and focus are React Aria's (`useMove`, which turns the arrow keys into
// moves, and `useFocusRing`); the pointer is read here from pointer events on the SVG, because `useMove` reports
// deltas, and a press must take a hand to the point pressed (the same reason as `Drawing`).

/** A time on a 12-hour clock: hours 1 to 12, minutes 0 to 59. */
export type ClockTime = { hours: number; minutes: number };

/** Props of `SetClock`. */
export type SetClockProps = Partial<ClockParts> & {
  /** The time the hands show; hours 1 to 12 (0 or 13 to 23 are read on a 12-hour face). */
  value: ClockTime;
  /** Called with each new time, hours 1 to 12. */
  onChange: (time: ClockTime) => void;
  /** The minutes the minute hand snaps to: 30, 15, 5 (the default) or 1. */
  step?: number;
  /** Carry the hour as the minute hand passes 12, as a real clock does; on by default. */
  geared?: boolean;
  /** Which hands move; `"hour"` leaves the minute hand where it is, for whole hours. `"both"` by default. */
  moves?: "both" | "hour";
  /** The face, as `ClockFace` draws it; `teaching` by default. */
  face?: ClockFaceStyle;
  /** The group's accessible name; "Set the clock" by default. */
  label?: string;
  /** The hands' accessible names; "Hour hand" and "Minute hand" by default. */
  handLabels?: { hour: string; minute: string };
  /** Answered, or otherwise not to be moved: the hands stay where they are. */
  isDisabled?: boolean;
  /** Layout only, such as a width: the clock fills its width and is square. */
  className?: string;
};

const wrap12 = (h: number) => ((((Math.round(h) - 1) % 12) + 12) % 12) + 1;
const wrap60 = (m: number) => ((Math.round(m) % 60) + 60) % 60;
/** How far apart two angles are, the short way round. */
const apart = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(d, 360 - d);
};

/** The time with the minute hand moved to `minutes`, the hour carried when the hand passes 12 and `geared`. */
export function moveMinuteHand(time: ClockTime, minutes: number, geared = true): ClockTime {
  const m = wrap60(minutes);
  let h = time.hours;
  if (geared && time.minutes >= 45 && m < 15) h += 1;
  if (geared && time.minutes < 15 && m >= 45) h -= 1;
  return { hours: wrap12(h), minutes: m };
}

/** The time with the minute hand stepped `by` minutes (a key press): through 12 into the next hour when `geared`. */
export function stepMinuteHand(time: ClockTime, by: number, geared = true): ClockTime {
  if (!geared) return { hours: wrap12(time.hours), minutes: wrap60(time.minutes + by) };
  const total = time.hours * 60 + time.minutes + by;
  return { hours: wrap12(Math.floor(total / 60)), minutes: wrap60(total) };
}

/** The hour whose hand, at these minutes, points nearest `angle` (degrees clockwise from 12). */
export function hourAt(angle: number, minutes: number): number {
  return wrap12(Math.round((angle - minutes / 2) / 30));
}

/** The minutes the minute hand shows at `angle`, snapped to `step`. */
export function minutesAt(angle: number, step = 5): number {
  return wrap60(Math.round(angle / 6 / step) * step);
}

/** One hand as a slider: focus, keys and the ring that shows keyboard focus at its tip. */
function HandSlider({
  which,
  label,
  time,
  tip,
  isDisabled,
  onStep,
  onPage,
  handRef,
  children,
}: {
  which: "hour" | "minute";
  label: string;
  time: ClockTime;
  tip: { x: number; y: number };
  isDisabled: boolean;
  onStep: (dir: 1 | -1) => void;
  onPage: (dir: 1 | -1) => void;
  handRef: React.RefObject<SVGGElement | null>;
  children: React.ReactNode;
}) {
  const { focusProps, isFocusVisible } = useFocusRing();
  const { moveProps } = useMove({
    onMove: (e) => {
      if (isDisabled || e.pointerType !== "keyboard") return;
      onStep(e.deltaX > 0 || e.deltaY < 0 ? 1 : -1);
    },
  });
  const onKeyDown = (e: KeyboardEvent) => {
    if (isDisabled) return;
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      onPage(e.key === "PageUp" ? 1 : -1);
    }
  };
  return (
    <g
      ref={handRef}
      role="slider"
      tabIndex={isDisabled ? -1 : 0}
      aria-label={label}
      aria-disabled={isDisabled || undefined}
      aria-orientation="horizontal"
      aria-valuemin={which === "hour" ? 1 : 0}
      aria-valuemax={which === "hour" ? 12 : 59}
      aria-valuenow={which === "hour" ? time.hours : time.minutes}
      aria-valuetext={clockWords(time.hours, time.minutes)}
      className="outline-none"
      {...mergeProps(focusProps, isDisabled ? {} : moveProps, { onKeyDown })}
    >
      {children}
      {isFocusVisible && <circle cx={tip.x} cy={tip.y} r={11} strokeWidth={3} fill="none" className="stroke-ring" />}
    </g>
  );
}

/** A clock whose hands are dragged, pressed or keyed to a time, geared as a real clock's are. */
export function SetClock({
  value,
  onChange,
  step = 5,
  geared = true,
  moves = "both",
  face = "teaching",
  label = "Set the clock",
  handLabels = { hour: "Hour hand", minute: "Minute hand" },
  isDisabled = false,
  className,
  ...over
}: SetClockProps) {
  const parts = clockParts(face, over);
  const time: ClockTime = { hours: wrap12(value.hours), minutes: wrap60(value.minutes) };
  const angle = handAngles(time.hours, time.minutes);
  const svgRef = useRef<SVGSVGElement>(null);
  const hourRef = useRef<SVGGElement>(null);
  const minuteRef = useRef<SVGGElement>(null);
  const [held, setHeld] = useState<"hour" | "minute" | null>(null);
  // The time as the drag last left it, so the hour carries correctly between renders of a fast drag.
  const live = useRef(time);
  live.current = time;

  const point = (e: PointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const box = svg.getBoundingClientRect();
    const [x0, , size] = clockViewBox(parts.minuteNumbers).split(" ").map(Number) as [number, number, number, number];
    const scale = size / (box.width || 1);
    const x = x0 + (e.clientX - box.left) * scale - C;
    const y = x0 + (e.clientY - box.top) * scale - C;
    return { angle: ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360, radius: Math.hypot(x, y) };
  };
  const set = (next: ClockTime) => {
    if (next.hours !== live.current.hours || next.minutes !== live.current.minutes) {
      live.current = next;
      onChange(next);
    }
  };
  // A minute hand being dragged keeps the time it shows unsnapped (minutes from 0:00, with the turns it has made), so
  // the hour carries as it passes 12 whatever the step: at half-hour steps the snapped minutes jump from 30 to 0, and
  // never pass through the quarters `moveMinuteHand` reads a carry from (Codex on #438).
  const drag = useRef<{ angle: number; total: number } | null>(null);
  const moveHand = (which: "hour" | "minute", to: number) => {
    const now = live.current;
    if (which === "hour") {
      set({ hours: hourAt(to, now.minutes), minutes: now.minutes });
      return;
    }
    const was = drag.current;
    if (!was) {
      // The press: the hand goes to the point, as `moveMinuteHand` places it, and the drag starts from there.
      const next = moveMinuteHand(now, minutesAt(to, step), geared);
      const off = ((((to / 6 - next.minutes) % 60) + 90) % 60) - 30; // the point's minutes either side of the snap
      drag.current = { angle: to, total: next.hours * 60 + next.minutes + off };
      set(next);
      return;
    }
    const turned = ((((to - was.angle) % 360) + 540) % 360) - 180; // the short way round, in degrees
    const total = was.total + turned / 6;
    drag.current = { angle: to, total };
    const snapped = Math.round(total / step) * step;
    set({ hours: geared ? wrap12(Math.floor(snapped / 60)) : now.hours, minutes: wrap60(snapped) });
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (isDisabled || (e.pointerType === "mouse" && e.button !== 0)) return;
    const p = point(e);
    if (!p) return;
    // The nearer hand by angle; near the centre, where only the hour hand reaches, the hour hand wins a close call.
    const which =
      moves === "hour" || apart(p.angle, angle.hour) - (p.radius < 50 ? 25 : 0) < apart(p.angle, angle.minute)
        ? "hour"
        : "minute";
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = null;
    setHeld(which);
    (which === "hour" ? hourRef : minuteRef).current?.focus({ preventScroll: true });
    moveHand(which, p.angle);
  };
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!held) return;
    const p = point(e);
    if (p) moveHand(held, p.angle);
  };
  const release = () => {
    drag.current = null;
    setHeld(null);
  };

  const tip = (which: "hour" | "minute") =>
    at(which === "hour" ? angle.hour : angle.minute, which === "hour" ? 40 : 64);
  return (
    <div role="group" aria-label={label} aria-disabled={isDisabled || undefined} className={cn("w-48", className)}>
      <svg
        ref={svgRef}
        viewBox={clockViewBox(parts.minuteNumbers)}
        data-face={face}
        data-held={held ?? undefined}
        className={cn("block aspect-square w-full touch-none select-none", isDisabled ? "" : "cursor-pointer")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <ClockDial face={face} parts={parts} />
        <HandSlider
          which="hour"
          label={handLabels.hour}
          time={time}
          tip={tip("hour")}
          isDisabled={isDisabled}
          handRef={hourRef}
          onStep={(d) => set({ hours: wrap12(time.hours + d), minutes: time.minutes })}
          onPage={(d) => set({ hours: wrap12(time.hours + 3 * d), minutes: time.minutes })}
        >
          <ClockHand which="hour" style={parts.hands} angle={angle.hour} />
        </HandSlider>
        <HandSlider
          which="minute"
          label={handLabels.minute}
          time={time}
          tip={tip("minute")}
          isDisabled={isDisabled || moves === "hour"}
          handRef={minuteRef}
          onStep={(d) => set(stepMinuteHand(time, d * step, geared))}
          // A quarter of an hour, or the next whole number of steps up: a page never leaves the minutes the clock takes.
          onPage={(d) => set(stepMinuteHand(time, d * Math.ceil(15 / step) * step, geared))}
        >
          <ClockHand which="minute" style={parts.hands} angle={angle.minute} />
        </HandSlider>
        <ClockHub hands={parts.hands} />
      </svg>
    </div>
  );
}
