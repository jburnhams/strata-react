import * as React from "react";
import { Radio, RadioGroup } from "react-aria-components";
import { cn } from "../lib/utils";

// The big choosers of a painting toolbar: colours, brush sizes and picture tiles (strata-pen,
// 2026-12-21: a drawing app for children, used with a fingertip on a phone). `ToggleGroup` is sized
// for a tool's view options and `ColorField` asks for a hex value; a child needs a target of at
// least 44px, the choice shown as the thing itself and no typing. Each is a React Aria RadioGroup:
// one Tab stop, arrows move and choose. The chosen one has an ink ring as well as its look, so it
// does not rest on colour. Colours and dot sizes are the user's data, so they are inline styles.

const ring =
  "flex shrink-0 cursor-pointer items-center justify-center border-2 border-transparent transition-state press " +
  "selected:border-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";

type ChooserProps = {
  /** Names the group for screen readers: "Colour". */
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
};

function Chooser({ label, value, onChange, className, children }: ChooserProps & { children: React.ReactNode }) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onChange={onChange}
      orientation="horizontal"
      className={cn("flex flex-wrap items-center gap-1", className)}
    >
      {children}
    </RadioGroup>
  );
}

/** A paint colour and the word for it. */
export type Swatch = {
  value: string;
  label: string;
  /** The paint's colour, where `value` is not one. */
  colour?: string;
  /** A CSS `background-image` for a paint that is a texture. */
  image?: string;
};

/** Big round colour buttons, one chosen. */
export function SwatchPicker({
  colours,
  size = "md",
  ...props
}: ChooserProps & { colours: readonly Swatch[]; size?: "md" | "lg" }) {
  return (
    <Chooser {...props}>
      {colours.map((c) => (
        <Radio
          key={c.value}
          value={c.value}
          aria-label={c.label}
          className={cn(ring, size === "lg" ? "size-16" : "size-12", "rounded-pill")}
        >
          <span
            className={cn(size === "lg" ? "size-12" : "size-9", "rounded-pill border border-muted-foreground")}
            style={{ backgroundColor: c.colour ?? c.value, backgroundImage: c.image }}
          />
        </Radio>
      ))}
    </Chooser>
  );
}

/** A brush width: its value, its word and how big its dot is drawn, in CSS pixels. */
export type DotSize = { value: string; label: string; dot: number };

/** Dots of growing size for how thick the brush is, one chosen. */
export function SizePicker({ sizes, ...props }: ChooserProps & { sizes: readonly DotSize[] }) {
  return (
    <Chooser {...props}>
      {sizes.map((s) => (
        <Radio key={s.value} value={s.value} aria-label={s.label} className={cn(ring, "size-12 rounded-control")}>
          <span className="rounded-pill bg-foreground" style={{ width: s.dot, height: s.dot }} />
        </Radio>
      ))}
    </Chooser>
  );
}

/** A tile to choose: its word and its picture (an icon, a `Picture`). */
export type Tile = { value: string; label: string; picture: React.ReactNode };

/** Large picture tiles, one chosen: tools and stamps. With `words` each shows its word under the picture. */
export function TilePicker({
  tiles,
  words = false,
  ...props
}: ChooserProps & { tiles: readonly Tile[]; words?: boolean }) {
  return (
    <Chooser {...props}>
      {tiles.map((t) => (
        <Radio
          key={t.value}
          value={t.value}
          aria-label={t.label}
          className={cn(
            ring,
            "min-h-14 min-w-14 flex-col gap-0.5 rounded-control px-1 selected:bg-muted [&_svg]:size-7",
          )}
        >
          <span aria-hidden className="flex size-8 items-center justify-center">
            {t.picture}
          </span>
          {words && (
            <span aria-hidden className="type-caption">
              {t.label}
            </span>
          )}
        </Radio>
      ))}
    </Chooser>
  );
}
