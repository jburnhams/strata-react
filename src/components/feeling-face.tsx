import { cn } from "../lib/utils";

// A face for "how did they feel?" (issue #531, Flashtap's story rounds, 2026-12-11): a round asks how a character felt and
// the learner chooses among two to four faces in a `ChoiceGrid` (`renderPicture={(f) => <FeelingFace feeling={f} />}`).
// Shaped that way because:
// - A face is a circle with a few strokes, drawn in the same plain way as `Pictogram` (theme roles, no outlines of people),
//   so it is a shape that shows a feeling, not a person: no skin tone, hair or gender is drawn, and the fill is the theme's
//   neutral surface in every colour scheme.
// - Each face differs in more than the mouth: the brows, the eyes and the mouth each carry some of it (cross has low brows,
//   worried has brows raised in the middle, scared has wide eyes, sleepy has closed lids, proud has closed eyes that
//   smile), so two faces are not told apart by one curve a small child would not see.
// - Each has a word (`FEELING_WORDS`) for the tile's name and for speech; the drawing alone is `role="img"` named
//   "happy face". Inside a `ChoiceGrid` tile the picture is hidden from a reader, which has the tile's name.
// - `neutral` (2026-12-11, for `FaceScale`) is the plain middle of a scale: the same dots for eyes and a level mouth, no brows,
//   so it is told from `sleepy` (closed lids) and `cross` (low brows) by more than the mouth. A rating from sad to happy is
//   `FaceScale`, which draws `happy`, `neutral` and `sad`; `FEELINGS` gives the order faces are drawn in.

/** The feelings drawn, in the order a set of choices lists them. */
export const FEELINGS = [
  "happy",
  "sad",
  "cross",
  "scared",
  "surprised",
  "sleepy",
  "proud",
  "worried",
  "neutral",
] as const;

/** One of the feelings a face can show. */
export type Feeling = (typeof FEELINGS)[number];

/** The word for each feeling, for a tile's name and for the app to say. */
export const FEELING_WORDS: Readonly<Record<Feeling, string>> = {
  happy: "happy",
  sad: "sad",
  cross: "cross",
  scared: "scared",
  surprised: "surprised",
  sleepy: "sleepy",
  proud: "proud",
  worried: "worried",
  neutral: "all right",
};

const stroke = "fill-none stroke-foreground";
const dot = "fill-foreground";

// Eyes and brows sit at the same places in every face, so a set of faces lines up; only the strokes differ.
function Features({ feeling }: { feeling: Feeling }) {
  const eyes = (open: "dots" | "wide" | "closed" | "smiling") => {
    if (open === "dots")
      return (
        <>
          <circle cx={23} cy={29} r={3} className={dot} />
          <circle cx={41} cy={29} r={3} className={dot} />
        </>
      );
    if (open === "wide")
      return (
        <>
          <circle cx={23} cy={29} r={6} className={cn(stroke, "fill-background")} strokeWidth={2.5} />
          <circle cx={41} cy={29} r={6} className={cn(stroke, "fill-background")} strokeWidth={2.5} />
          <circle cx={23} cy={30} r={2} className={dot} />
          <circle cx={41} cy={30} r={2} className={dot} />
        </>
      );
    const lid =
      open === "closed" ? "M17 29 Q23 34 29 29 M35 29 Q41 34 47 29" : "M17 31 Q23 24 29 31 M35 31 Q41 24 47 31";
    return <path d={lid} className={stroke} strokeWidth={3} strokeLinecap="round" />;
  };
  const line = (d: string, extra = "") => (
    <path d={d} className={cn(stroke, extra)} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
  );
  switch (feeling) {
    case "happy":
      return (
        <>
          {eyes("dots")}
          {line("M19 39 Q32 53 45 39")}
        </>
      );
    case "sad":
      return (
        <>
          {eyes("dots")}
          {line("M21 47 Q32 37 43 47")}
        </>
      );
    case "cross":
      return (
        <>
          {line("M15 19 L29 25 M49 19 L35 25")}
          {eyes("dots")}
          {line("M22 46 Q32 41 42 46")}
        </>
      );
    case "scared":
      return (
        <>
          {line("M16 18 Q23 14 29 18 M35 18 Q41 14 48 18")}
          {eyes("wide")}
          <ellipse cx={32} cy={46} rx={6} ry={5} className={cn(stroke, "fill-background")} strokeWidth={2.5} />
        </>
      );
    case "surprised":
      return (
        <>
          {line("M16 20 Q23 14 29 20 M35 20 Q41 14 48 20")}
          {eyes("dots")}
          <circle cx={32} cy={45} r={4.5} className={dot} />
        </>
      );
    case "sleepy":
      return (
        <>
          {eyes("closed")}
          {line("M27 46 L37 46")}
          {line("M46 12 h6 l-6 7 h6", "stroke-muted-foreground")}
        </>
      );
    case "proud":
      return (
        <>
          {eyes("smiling")}
          {line("M18 38 Q32 56 46 38 Z", "fill-background")}
        </>
      );
    case "neutral":
      return (
        <>
          {eyes("dots")}
          {line("M23 46 L41 46")}
        </>
      );
    case "worried":
      return (
        <>
          {line("M15 23 L28 17 M49 23 L36 17")}
          {eyes("dots")}
          {line("M23 47 Q27.5 42 32 47 Q36.5 52 41 47")}
        </>
      );
  }
}

/** Props of `FeelingFace`. */
export type FeelingFaceProps = {
  feeling: Feeling;
  /** What a screen reader hears; default "happy face". Pass one where the face is not the feeling (a character's). */
  label?: string;
  /** Layout at the call site (its width; the face keeps its proportions). */
  className?: string;
};

/** A plain face showing one of nine feelings, with no skin tone or gender, for "how did they feel?" rounds and ratings. */
export function FeelingFace({ feeling, label, className }: FeelingFaceProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      role="img"
      aria-label={label ?? `${FEELING_WORDS[feeling]} face`}
      data-feeling={feeling}
      className={cn("block aspect-square w-full", className)}
    >
      <circle cx={32} cy={32} r={29} className="fill-muted stroke-foreground" strokeWidth={3} />
      <Features feeling={feeling} />
    </svg>
  );
}
