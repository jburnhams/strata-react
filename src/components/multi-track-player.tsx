import * as React from "react";
import { Pause, Play, Video } from "lucide-react";
import { format } from "../lib/format";
import { gainToVolume } from "../lib/loudness";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { SeekBar } from "./media";

export { gainToVolume };

// Multi-track timeline preview (extracted from strata-reels' TimelinePreview): one active `<video>`
// switched across camera lanes alongside N synchronized `<audio>` tracks with real-time dB gain,
// playback rate, and two-half (`clean` + `bleed`) backing-subtraction mixing.
//
// - `<audio>` elements are keyed strictly by track `id` (and `splitSig` for split pairs), never by
//   `gainDb`, `gainOverrides`, or `subtractAmount`, so adjusting mix levels or backing subtraction
//   in real time updates `el.volume` in place without remounting or stuttering playback.
// - `syncMediaElement` avoids seek thrashing within a 0.15 s tolerance during playback while
//   applying exact seeks (0.001 s) when paused or when `exact` is true; for split `clean`/`bleed`
//   pairs it also snaps `bleed` to `clean` whenever drift exceeds 0.02 s during playback so phase
//   alignment stays tight.
// - Checked: React Aria has no media element primitive; the transport and camera switcher buttons
//   use Strata's `Button`, and the scrub bar uses Strata's `SeekBar` (React Aria slider hooks).

/** One video clip placed on a camera lane of the timeline. */
export type MultiTrackVideoClip = {
  /** Unique clip identifier. */
  id: string;
  /** Media URL for the `<video>` element. */
  src: string;
  /** Start time on the timeline, in seconds. */
  at: number;
  /** Start offset inside the source media file, in seconds. */
  srcStart: number;
  /** Clip duration on the timeline, in seconds. */
  length: number;
  /** Playback rate multiplier (default `1`). */
  speed?: number;
  /** Optional clip label overriding the lane's label in the active camera badge. */
  label?: string;
  /** Whether this clip's video is disabled/muted (default `false`). */
  muted?: boolean;
  /** Optional poster image URL for the `<video>` element. */
  poster?: string;
};

/** One camera lane containing zero or more video clips. */
export type MultiTrackVideoLane = {
  /** Stable lane identifier (e.g. `0`, `1`, or `"cam-a"`). */
  id: string | number;
  /** Human-readable camera name shown on the switcher button and overlay badge. */
  label: string;
  /** Video clips on this lane. */
  clips: readonly MultiTrackVideoClip[];
  /** Override whether the lane button is disabled; defaults to `true` when the lane has no unmuted clips. */
  disabled?: boolean;
};

/** One synchronized audio track (main mix, stem, or two-half `clean` + `bleed` split pair). */
export type MultiTrackAudioTrack = {
  /** Stable track identifier used as the React key for the `<audio>` element. */
  id: string;
  /** Human-readable track name shown in the active audio mix summary. */
  label: string;
  /** Media URL for single-element playback (used when not split into `clean`/`bleed`). */
  src: string;
  /** Start time on the timeline, in seconds. */
  at: number;
  /** Start offset inside the source media file, in seconds. */
  srcStart: number;
  /** Track duration on the timeline, in seconds. */
  length: number;
  /** Base gain in decibels (converted via `gainToVolume`). */
  gainDb: number;
  /** Playback rate multiplier (default `1`). */
  speed?: number;
  /** Optional key used to look up real-time dB overrides in `gainOverrides`; defaults to `id`. */
  gainKey?: string;
  /** Signature identifying a split `clean`/`bleed` pair; triggers two-half mixing when `cleanSrc` and `bleedSrc` are also set. */
  splitSig?: string;
  /** Media URL for the `clean` half of a split track. */
  cleanSrc?: string;
  /** Media URL for the `bleed` half of a split track. */
  bleedSrc?: string;
};

/** Props for `MultiTrackPlayer`. */
export type MultiTrackPlayerProps = {
  /** Camera lanes with their video clips. */
  videos: readonly MultiTrackVideoLane[];
  /** Synchronized audio tracks (main mixes, stems, or split `clean`/`bleed` pairs). */
  audioTracks: readonly MultiTrackAudioTrack[];
  /** Total timeline duration in seconds. */
  duration: number;
  /** Current playhead position in seconds (controlled). */
  position: number;
  /** Called when playback advances or the user scrubs the timeline. */
  onPositionChange: (position: number) => void;
  /** Selected camera lane id, or `null` to follow the first enabled lane covering `position`. Omit for uncontrolled switching. */
  activeVideoLane?: string | number | null;
  /** Called when the user selects a camera lane button. */
  onActiveVideoLaneChange?: (laneId: string | number | null) => void;
  /** Stage aspect ratio (width / height). Default `16 / 9`. */
  aspect?: number;
  /** Real-time backing subtraction amount in `[0, 1]` applied to split tracks' `bleed` channel. Default `0`. */
  subtractAmount?: number;
  /** Optional map of real-time dB gain overrides keyed by track `gainKey` (or `id`). */
  gainOverrides?: Readonly<Record<string, number>>;
  /** Accessible name for the player region. Default `"Multi-track preview"`. */
  label?: string;
  /** Text shown in the audio mix summary when `audioTracks` is empty. Default `"Muted"`. */
  mutedLabel?: string;
  /** Additional layout classes for the outer container. */
  className?: string;
};

type ActiveVideo = {
  lane: MultiTrackVideoLane;
  laneIndex: number;
  clip: MultiTrackVideoClip;
};

function visibleVideoAt(
  videos: readonly MultiTrackVideoLane[],
  t: number,
  preferredLane: string | number | null,
): ActiveVideo | null {
  const findClip = (lane: MultiTrackVideoLane) => lane.clips.find((c) => !c.muted && t >= c.at && t < c.at + c.length);

  if (preferredLane !== null) {
    const idx = videos.findIndex((l) => l.id === preferredLane);
    if (idx >= 0) {
      const clip = findClip(videos[idx]);
      if (clip) return { lane: videos[idx], laneIndex: idx, clip };
    }
  }
  for (let i = 0; i < videos.length; i++) {
    const clip = findClip(videos[i]);
    if (clip) return { lane: videos[i], laneIndex: i, clip };
  }
  return null;
}

type AudioTrackRefs = {
  single?: HTMLAudioElement;
  clean?: HTMLAudioElement;
  bleed?: HTMLAudioElement;
};

const pendingPlay = new WeakSet<HTMLMediaElement>();
const failedPlaySrc = new WeakMap<HTMLMediaElement, string>();

const isAbortError = (err: unknown): boolean =>
  typeof err === "object" && err !== null && (err as { name?: unknown }).name === "AbortError";

/** Sync a single HTMLMediaElement to `targetTime`, `shouldPlay`, `volume`, and `rate` without thrashing seeks within 0.15 s during playback. */
export function syncMediaElement(
  el: HTMLMediaElement | null | undefined,
  targetTime: number,
  shouldPlay: boolean,
  volume?: number,
  rate = 1,
  exact = false,
): void {
  if (!el) return;
  if (volume !== undefined) el.volume = volume;
  if (el.playbackRate !== rate) el.playbackRate = rate;
  const threshold = exact || !shouldPlay ? 0.001 : 0.15;
  if (Math.abs(el.currentTime - targetTime) > threshold) {
    el.currentTime = Math.max(0, targetTime);
  }
  const srcKey = el.currentSrc || el.src || "";
  if (shouldPlay) {
    if (el.paused && !pendingPlay.has(el) && failedPlaySrc.get(el) !== srcKey) {
      pendingPlay.add(el);
      void Promise.resolve(el.play())
        .then(() => {
          pendingPlay.delete(el);
        })
        .catch((err) => {
          pendingPlay.delete(el);
          if (isAbortError(err)) return;
          failedPlaySrc.set(el, srcKey);
          console.warn("MultiTrackPlayer playback failed:", err);
        });
    }
  } else {
    failedPlaySrc.delete(el);
    if (!el.paused) {
      el.pause();
    }
  }
}

/** Synchronized multi-camera video and N-track audio preview player with real-time dB gain and `clean`/`bleed` backing subtraction. */
export function MultiTrackPlayer({
  videos,
  audioTracks,
  duration,
  position,
  onPositionChange,
  activeVideoLane,
  onActiveVideoLaneChange,
  aspect = 16 / 9,
  subtractAmount = 0,
  gainOverrides,
  label = "Multi-track preview",
  mutedLabel = "Muted",
  className,
}: MultiTrackPlayerProps) {
  const [playing, setPlaying] = React.useState(false);
  const [internalLane, setInternalLane] = React.useState<string | number | null>(null);
  const resolvedLane = activeVideoLane !== undefined ? activeVideoLane : internalLane;

  const posRef = React.useRef(position);
  React.useEffect(() => {
    posRef.current = position;
  }, [position]);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const audioRefs = React.useRef(new Map<string, AudioTrackRefs>());

  const setTrackAudioRef = (id: string, slot: keyof AudioTrackRefs, el: HTMLAudioElement | null) => {
    const entry = audioRefs.current.get(id) ?? {};
    if (el) {
      entry[slot] = el;
      audioRefs.current.set(id, entry);
    } else {
      delete entry[slot];
      if (Object.keys(entry).length === 0) {
        audioRefs.current.delete(id);
      }
    }
  };

  const subAmt = Math.min(1, Math.max(0, subtractAmount));
  const active = React.useMemo(() => visibleVideoAt(videos, position, resolvedLane), [videos, position, resolvedLane]);
  const activeSrc = active?.clip.src;

  const syncAll = React.useCallback(
    (t: number, isPlaying: boolean) => {
      const vid = visibleVideoAt(videos, t, resolvedLane);
      if (vid) {
        const rate = vid.clip.speed ?? 1;
        const localT = vid.clip.srcStart + (t - vid.clip.at) * rate;
        syncMediaElement(videoRef.current, localT, isPlaying, undefined, rate);
      } else {
        videoRef.current?.pause();
      }
      for (const tr of audioTracks) {
        const inRange = t >= tr.at && t < tr.at + tr.length;
        const rate = tr.speed ?? 1;
        const localT = tr.srcStart + (t - tr.at) * rate;
        const overrideKey = tr.gainKey ?? tr.id;
        const gainDb = gainOverrides?.[overrideKey] ?? tr.gainDb;
        const vol = gainToVolume(gainDb);
        const refs = audioRefs.current.get(tr.id);
        if (tr.splitSig && tr.cleanSrc && tr.bleedSrc) {
          const cleanEl = refs?.clean;
          const bleedEl = refs?.bleed;
          syncMediaElement(cleanEl, inRange ? localT : tr.srcStart, isPlaying && inRange, vol, rate);
          syncMediaElement(
            bleedEl,
            inRange ? localT : tr.srcStart,
            isPlaying && inRange,
            vol * Math.max(0, 1 - subAmt),
            rate,
          );
          if (
            cleanEl &&
            bleedEl &&
            isPlaying &&
            inRange &&
            Math.abs(bleedEl.currentTime - cleanEl.currentTime) > 0.02
          ) {
            bleedEl.currentTime = cleanEl.currentTime;
          }
        } else {
          syncMediaElement(refs?.single, inRange ? localT : tr.srcStart, isPlaying && inRange, vol, rate);
        }
      }
    },
    [videos, resolvedLane, audioTracks, subAmt, gainOverrides],
  );

  React.useEffect(() => {
    syncAll(position, playing);
  }, [position, playing, syncAll, activeSrc]);

  React.useEffect(() => {
    if (!playing) return;
    if (duration <= 0) {
      setPlaying(false);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const next = posRef.current + dt;
      if (next >= duration) {
        posRef.current = duration;
        onPositionChange(duration);
        setPlaying(false);
        syncAll(duration, false);
        return;
      }
      posRef.current = next;
      onPositionChange(next);
      syncAll(next, true);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration, onPositionChange, syncAll]);

  const audioLabels = React.useMemo(() => [...new Set(audioTracks.map((t) => t.label))], [audioTracks]);
  const hasSplitTrack = audioTracks.some((t) => Boolean(t.splitSig && t.cleanSrc && t.bleedSrc));
  const subPct = subAmt > 0 && hasSplitTrack ? Math.round(subAmt * 100) : 0;
  const safeDuration = Math.max(duration, 0.1);

  const handleSelectLane = (laneId: string | number) => {
    if (activeVideoLane === undefined) setInternalLane(laneId);
    onActiveVideoLaneChange?.(laneId);
  };

  return (
    <div role="group" aria-label={label} className={cn("grid w-full min-w-0 gap-3", className)}>
      <div
        className="relative flex items-center justify-center overflow-hidden rounded-surface border border-border bg-surface-sunken"
        style={{ aspectRatio: String(aspect) }}
      >
        {active ? (
          <video
            ref={videoRef}
            src={active.clip.src}
            poster={active.clip.poster}
            muted
            playsInline
            preload="auto"
            className="h-full w-full object-contain"
          />
        ) : (
          <p className="type-body-sm text-muted-foreground">No video enabled at {format.runningTime(position)}</p>
        )}
        {active && (
          <span className="pointer-events-none absolute top-2 left-2 rounded-control bg-foreground/80 px-2 py-0.5 type-caption text-background">
            Video {active.laneIndex + 1}: {active.clip.label ?? active.lane.label}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={duration <= 0}
          onPress={() => {
            if (!playing && posRef.current >= duration) {
              posRef.current = 0;
              onPositionChange(0);
            }
            setPlaying((p) => !p);
          }}
          aria-label={playing ? "Pause preview" : "Play preview"}
        >
          {playing ? (
            <Pause className="size-3.5" aria-hidden="true" />
          ) : (
            <Play className="size-3.5" aria-hidden="true" />
          )}
          {playing ? "Pause" : "Play"}
        </Button>
        <SeekBar
          time={Math.min(position, safeDuration)}
          duration={safeDuration}
          onSeek={onPositionChange}
          label="Preview timeline position"
          step={0.05}
        />
        <span className="type-caption tabular-nums text-muted-foreground">
          {format.runningTime(position)} / {format.runningTime(duration)}
        </span>
      </div>

      {videos.length > 1 && (
        <fieldset className="flex flex-wrap items-center gap-1.5 border-0 p-0">
          <legend className="sr-only">Show video</legend>
          <span className="type-caption mr-1 flex items-center gap-1 text-muted-foreground">
            <Video className="size-3.5" aria-hidden="true" />
            Show video:
          </span>
          {videos.map((lane) => {
            const isShown = active !== null && active.lane.id === lane.id;
            const isDisabled = lane.disabled ?? !lane.clips.some((c) => !c.muted);
            return (
              <Button
                key={lane.id}
                size="sm"
                variant={isShown ? "default" : "outline"}
                aria-pressed={isShown}
                disabled={isDisabled}
                onPress={() => handleSelectLane(lane.id)}
              >
                {lane.label}
              </Button>
            );
          })}
        </fieldset>
      )}

      <p className="type-caption flex flex-wrap items-center gap-1.5 text-muted-foreground">
        <span>
          Audio mix ({audioLabels.length}): {audioLabels.length > 0 ? audioLabels.join(", ") : mutedLabel}
        </span>
        {subPct > 0 && (
          <span className="rounded-pill bg-muted px-1.5 py-0.5 tabular-nums text-foreground">-{subPct}% backing</span>
        )}
      </p>

      <div className="hidden" aria-hidden="true">
        {audioTracks.flatMap((tr) =>
          tr.splitSig && tr.cleanSrc && tr.bleedSrc
            ? (
                [
                  ["clean", tr.cleanSrc],
                  ["bleed", tr.bleedSrc],
                ] as const
              ).map(([part, src]) => (
                // oxlint-disable-next-line jsx_a11y/media-has-caption -- hidden synchronized audio tracks have no captions
                <audio
                  key={`split:${tr.id}:${part}:${tr.splitSig}`}
                  src={src}
                  preload="auto"
                  ref={(el) => setTrackAudioRef(tr.id, part, el)}
                />
              ))
            : [
                // oxlint-disable-next-line jsx_a11y/media-has-caption -- hidden synchronized audio tracks have no captions
                <audio
                  key={`single:${tr.id}`}
                  src={tr.src}
                  preload="auto"
                  ref={(el) => setTrackAudioRef(tr.id, "single", el)}
                />,
              ],
        )}
      </div>
    </div>
  );
}
