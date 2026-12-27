// The sounds of a model's movements: which are due as a clip's time moves on, and playing them. They follow the clip
// that is on screen, so a pause, a slow frame or a loop needs no timer of its own. Sounds are plain audio elements:
// the list is short, nothing is placed in space, and choosing a movement is the gesture a browser asks for.

/** A sound tied to a moment of a movement. Several with one `clip` and `at` are takes of one sound: one is picked. */
export type ModelSound = {
  /** The clip's name in the file. */
  clip: string;
  /** Seconds into the clip; default 0, its start. */
  at?: number;
  /** The audio file's URL (put it through `withBase` or `api.url` as any other). */
  src: string;
};

/** The sounds due between `from` and `to` seconds of `clip`: after `from`, up to and including `to`. A `to` before
 * `from` means the clip went round, and `from` below zero means it has only just started. */
export function due(sounds: readonly ModelSound[], clip: string, from: number, to: number): ModelSound[] {
  const moments = new Map<number, ModelSound[]>();
  for (const sound of sounds) {
    const at = sound.at ?? 0;
    if (sound.clip !== clip || !(to >= from ? at > from && at <= to : at > from || at <= to)) continue;
    moments.set(at, [...(moments.get(at) ?? []), sound]);
  }
  return [...moments.values()].map((takes) => takes[Math.floor(Math.random() * takes.length)]!);
}

/** Plays a viewer's sounds. A take still sounding is not started again, so a short loop does not stutter one. */
export class SoundPlayer {
  private readonly playing = new Map<string, HTMLAudioElement>();

  play(src: string) {
    let audio = this.playing.get(src);
    if (!audio) this.playing.set(src, (audio = new Audio(src)));
    else if (!audio.paused && !audio.ended) return;
    audio.currentTime = 0;
    // A browser may refuse sound before the page has been touched; the movement still plays.
    void audio.play()?.catch(() => {});
  }

  stop() {
    for (const audio of this.playing.values()) audio.pause();
  }
}
