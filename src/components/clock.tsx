import { ClockFace, CLOCK_FACE_STYLES, type ClockFaceProps, type ClockFaceStyle } from "./clock-face";
import { DigitalClock, DIGITAL_CLOCK_STYLES, type DigitalClockStyle, type DigitalTimeOptions } from "./digital-clock";

// One clock, analogue or digital, chosen by its face: "a configurable clock component with variety of face options -
// digital vs analogue, different hands and markings, swiss railway, all the classics" (Flashtap's owner,
// 2026-11-29). `Clock` only chooses between the two drawings, so a round can ask the same time on a railway clock, a
// classroom clock or an oven's digits by changing one prop; `ClockFace` and `DigitalClock` are the parts, and
// `SetClock` is the one to move.

/** Any clock face: an analogue one (`ClockFaceStyle`) or a digital one (`DigitalClockStyle`). */
export type ClockStyle = ClockFaceStyle | DigitalClockStyle;

/** Every face `Clock` draws: the analogue faces, then the digital ones. */
export const CLOCK_STYLES: readonly ClockStyle[] = [...CLOCK_FACE_STYLES, ...DIGITAL_CLOCK_STYLES];

/** Whether a face is digital. */
export const isDigitalStyle = (face: ClockStyle): face is DigitalClockStyle =>
  (DIGITAL_CLOCK_STYLES as readonly string[]).includes(face);

/** Props of `Clock`: an analogue face's part props apply to the analogue faces, the 12/24-hour options to the digital. */
export type ClockProps = Omit<ClockFaceProps, "face"> &
  Omit<DigitalTimeOptions, "seconds"> & {
    /** The face, analogue or digital; `teaching` (an analogue classroom clock) by default. */
    face?: ClockStyle;
  };

/** One time on a clock, analogue or digital, in a face people know: `face` picks which. */
export function Clock({ face = "teaching", hour12, period, ...props }: ClockProps) {
  if (isDigitalStyle(face))
    return (
      <DigitalClock
        hours={props.hours}
        minutes={props.minutes}
        seconds={props.seconds}
        label={props.label}
        className={props.className}
        face={face}
        hour12={hour12}
        period={period}
      />
    );
  return <ClockFace {...props} face={face} />;
}
