import { Button as AriaButton } from "react-aria-components";
import { cn } from "../lib/utils";

// Mixing two paints (issue #502): the app gives the paints and what each pair makes, the learner picks two and sees the
// result. Shaped that way because:
// - What a pair makes is the app's data (`mixes`), the one place that is right; the component only looks it up, so a
//   colour theory lesson (red and yellow make orange) and an odd case (no mix listed: "brown mud") are both just data.
// - A paint is drawn as a swatch AND named; the result is named too, so nothing depends on seeing the colour. A swatch's
//   colour is the subject's, passed as `css`; it is the one place a colour that is not a theme role is right.
// - The two slots are the app's (`first`, `second`) so a round can set one and ask for the other.

/** A paint. */
export type Paint = { key: string; label: string; css: string };
/** What two paints make; the pair has no order. */
export type PaintMix = { a: string; b: string; result: Paint };

/** What a pair makes, in either order, or `null` where no mix is listed. */
export function mixOf(mixes: readonly PaintMix[], a: string, b: string): Paint | null {
  return mixes.find((m) => (m.a === a && m.b === b) || (m.a === b && m.b === a))?.result ?? null;
}

/** Props of `ColourMixer`. */
export type ColourMixerProps = {
  /** Names the exercise: "Mix two paints". Required. */
  label: string;
  paints: readonly Paint[];
  mixes: readonly PaintMix[];
  /** The two chosen paints (keys) or `null`. The app owns them. */
  first: string | null;
  second: string | null;
  /** A paint was pressed: the app puts it in the first free slot, or takes it out when it is chosen. */
  onPick: (key: string) => void;
  /** Said when the pair has no listed mix. */
  noMix?: string;
  className?: string;
};

/** Two paints in, one colour out. */
export function ColourMixer({
  label,
  paints,
  mixes,
  first,
  second,
  onPick,
  noMix = "No new colour",
  className,
}: ColourMixerProps) {
  const find = (k: string | null) => paints.find((p) => p.key === k) ?? null;
  const a = find(first);
  const b = find(second);
  const made = a && b ? mixOf(mixes, a.key, b.key) : null;
  return (
    <div role="group" aria-label={label} className={cn("flex flex-col gap-3", className)}>
      <ul aria-label="Paints" className="flex flex-wrap gap-2">
        {paints.map((p) => (
          <li key={p.key}>
            <AriaButton
              onPress={() => onPick(p.key)}
              aria-pressed={p.key === first || p.key === second}
              className={cn(
                "transition-state press flex items-center gap-2 rounded-control border border-border px-3 py-2",
                (p.key === first || p.key === second) && "border-info bg-info-subtle",
              )}
            >
              <span
                aria-hidden
                style={{ backgroundColor: p.css }}
                className="size-5 rounded-pill border border-border"
              />
              {p.label}
            </AriaButton>
          </li>
        ))}
      </ul>
      <p role="status" className="type-body flex items-center gap-2">
        {a && b ? (
          <>
            <span
              aria-hidden
              data-result
              style={made ? { backgroundColor: made.css } : undefined}
              className="size-8 rounded-pill border border-border"
            />
            {a.label} and {b.label}: {made ? made.label : noMix}
          </>
        ) : (
          "Choose two paints"
        )}
      </p>
    </div>
  );
}
