import * as React from "react";
import { NativeSelect } from "../components/field";
import { Toggle } from "../components/toggle";
import { useReducedMotion } from "../lib/beckon";
import { due, SoundPlayer, type ModelSound } from "./sounds";

// The movements of what a viewer shows: which one plays, whether it is paused, its sounds, and the row of controls. For
// `ModelViewer` and `LookViewer`, so a model is played the same way whichever draws it.
//
// - **Offered, never started for them.** It opens still. An app that sets `clip` itself starts paused for a person who
//   asked for less motion. The list is a `NativeSelect`: a short list, best picked by the platform on a touch screen.
// - **Sound follows the movement**, never while still or paused.

/** A clip's name in words: "Armature|Velociraptor_Run" is "Run" when every clip is a Velociraptor's. */
function clipWords(clips: readonly string[]): string[] {
  const bare = clips.map((c) => c.slice(c.lastIndexOf("|") + 1));
  const first = bare[0]?.slice(0, bare[0].indexOf("_") + 1) ?? "";
  const shared = bare.length > 1 && bare.every((c) => c.startsWith(first)) ? first.length : 0;
  return bare.map((c, i) => {
    const words = c.slice(shared).replace(/_/g, " ").trim().toLowerCase();
    return words ? words.charAt(0).toUpperCase() + words.slice(1) : `Movement ${i + 1}`;
  });
}

export type MovementsOptions = {
  /** What moves, for the list's name. */
  label: string;
  /** What the choice belongs to: another file opens still, even with a clip of the same name. */
  of: string;
  /** The movements there are, once it is read. */
  clips: readonly string[];
  /** The app's choice; left out, the person's. */
  clip?: string | null;
  onClipChange?: (clip: string | null) => void;
  sounds: readonly ModelSound[];
};

export function useMovements({ label, of, clips, clip, onClipChange, sounds }: MovementsOptions) {
  const [choice, setChoice] = React.useState<{ of: string; clip: string | null }>({ of, clip: null });
  if (choice.of !== of) setChoice({ of, clip: null });
  const wanted = clip === undefined ? (choice.of === of ? choice.clip : null) : clip;
  const playing = wanted !== null && clips.includes(wanted) ? wanted : null;
  const less = useReducedMotion();
  // `null` until the person says: then it is theirs, and until then it follows their motion setting.
  const [held, setHeld] = React.useState<boolean | null>(null);
  const paused = held ?? less;
  const running = playing !== null && !paused;
  const last = React.useRef<number | null>(null);
  if (!running) last.current = null; // time spent paused is not played through on resuming
  const [muted, setMuted] = React.useState(false);
  const speaker = React.useRef<SoundPlayer>(null);
  speaker.current ??= new SoundPlayer();
  const heard = React.useRef(-1); // the clip's time at the last frame; below zero, it has not started
  React.useEffect(() => {
    heard.current = -1;
    return () => speaker.current?.stop();
  }, [of, playing]);
  React.useEffect(() => {
    if (paused || muted) speaker.current?.stop();
  }, [paused, muted]);
  const audible = playing !== null && sounds.some((s) => s.clip === playing);

  /** Call on each frame drawn while `running`: `advance` moves the clip on by some seconds and says where it is now. */
  const tick = (advance: (seconds: number) => number) => {
    const now = performance.now();
    // A tab left in the background does not jump ahead when it comes back.
    const to = advance(Math.min((now - (last.current ?? now)) / 1000, 0.1));
    last.current = now;
    if (!muted && playing !== null && to !== heard.current)
      for (const sound of due(sounds, playing, heard.current, to)) speaker.current?.play(sound.src);
    heard.current = to;
  };

  const controls = clips.length > 0 && (
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect
        aria-label={`Movement of ${label}`}
        size="sm"
        className="w-auto"
        value={playing ?? ""}
        onChange={(e) => {
          const next = e.target.value || null;
          setChoice({ of, clip: next });
          setHeld(false); // choosing one is asking to see it move
          onClipChange?.(next);
        }}
      >
        <option value="">Still</option>
        {clipWords(clips).map((words, i) => (
          <option key={clips[i]} value={clips[i]}>
            {words}
          </option>
        ))}
      </NativeSelect>
      {playing !== null && <Toggle size="sm" label="Pause" pressed={paused} onChange={setHeld} />}
      {audible && <Toggle size="sm" label="Sound" pressed={!muted} onChange={(on) => setMuted(!on)} />}
    </div>
  );
  return { playing, running, tick, controls };
}
