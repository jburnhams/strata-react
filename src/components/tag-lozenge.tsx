import { Link, type To } from "react-router";
import { cn } from "../lib/utils";

// A tag on an item as a coloured lozenge (strata-python's `tags`: a curated type, a free-form value). The colour belongs to the
// *type*, not the value, so a person learns "blue is a franchise" once and every value of it reads the same everywhere: the app
// gives each type a slot (0 to 7, `TAG_SLOTS`) and the theme gives each slot a look. The word is always there, so colour is never
// the only cue (the rule `Status` follows); the pale tint with dark ink keeps it readable in light and dark. The eight slots are
// hues spaced round the wheel; a few sit near a status tone's hue, so a tag is a noun beside an item and never says a state.
// A tag that goes somewhere (its page) is a router `Link` with the same look; otherwise it is plain text in a span.

/** How many colour slots a tag type can take (`strata_python.tags.COLOURS`); the theme names them `tag-0` to `tag-7`. */
export const TAG_SLOTS = 8;

// Whole class names, never built from the slot: Tailwind only keeps classes it can see in the source.
const slots = [
  "bg-tag-0-subtle text-tag-0",
  "bg-tag-1-subtle text-tag-1",
  "bg-tag-2-subtle text-tag-2",
  "bg-tag-3-subtle text-tag-3",
  "bg-tag-4-subtle text-tag-4",
  "bg-tag-5-subtle text-tag-5",
  "bg-tag-6-subtle text-tag-6",
  "bg-tag-7-subtle text-tag-7",
];

/** The classes for a type's colour slot; a slot out of range wraps and one that is not a number is the first, so a type never has no colour. */
export function tagColour(slot: number): string {
  const i = Number.isFinite(slot)
    ? ((Math.trunc(slot) % TAG_SLOTS) + TAG_SLOTS) % TAG_SLOTS
    : 0; // a missing or miscounted slot is the first colour, never none
  return slots[i];
}

/** A tag's value as a coloured lozenge, coloured by its type's `slot`; with `to` it links to the tag's page, and `type` names it for assistive technology ("Occasion: Christmas"). */
export function TagLozenge({
  name,
  slot,
  type,
  to,
  className,
}: {
  /** The value to show. */
  name: string;
  /** The type's colour slot (0 to 7). */
  slot: number;
  /** The type's name, said before the value to assistive technology only. */
  type?: string;
  /** A route in this app: the tag's page. Without it the lozenge is not a link. */
  to?: To;
  className?: string;
}) {
  const look = cn(
    "inline-flex max-w-full items-center whitespace-nowrap rounded-pill px-2.5 py-0.5 type-caption font-medium",
    tagColour(slot),
    to && "transition-state hover:brightness-95 dark:hover:brightness-110",
    className,
  );
  const label = type ? `${type}: ${name}` : undefined; // the type is said, not drawn: the colour carries it for the eye
  const words = <span className="truncate">{name}</span>;
  return to ? (
    <Link to={to} className={look} aria-label={label}>
      {words}
    </Link>
  ) : (
    <span className={look}>
      {type && <span className="sr-only">{type}: </span>}
      {words}
    </span>
  );
}
