import * as React from "react";
import { cn } from "../lib/utils";
import { format, NBSP } from "../lib/format";

// Playback stats over a video (strata-react issue #414, from Tubes): the figures a video site shows on
// "Stats for nerds", for a person who wonders why a picture looks soft or stutters. What the browser can
// say is measured here, so every app gets it; what only the app knows (where the file came from, how much
// of it its server has) is the app's rows, given to `MediaPlayer stats` as label and value.
//
// - **The element.** The picture's own size (`videoWidth`, `videoHeight`) and the size it is drawn at in
//   device pixels (the element's box times `devicePixelRatio`, fitted as `object-contain` fits it), the
//   frame rate and the dropped frames from `getVideoPlaybackQuality()` (frames decoded per second of the
//   file, so a faster rate does not change it, sampled each second while playing), and the seconds held
//   ahead of the playhead. The bitrate is measured where Chromium counts the bytes it hands its decoders
//   (`webkitVideoDecodedByteCount` and its audio twin, not standard), over the last few seconds of file.
// - **The stream engine** says what the element cannot: the codecs, the bitrate the stream declares, the
//   bytes fetched and its estimate of the connection (`StreamContext.onStats`; `strata-react/hls` reports
//   them from hls.js's events). Where neither the engine nor the decoder counts say a bitrate, the
//   average of the segments fetched is used.
// - **Shown with the heading**: the same auto-hide (the pointer moved, a key, paused), so it never sits on
//   a picture nobody is pointing at, and only on a picture 32rem wide or more (a container query on the
//   picture's box), as on a phone-sized one it would cover most of the picture. White on a dark panel (`picture-panel`), like `picture-shade`,
//   because the picture under it is neither light nor dark. It never takes the picture's clicks.
// - **Screenshots**: a figure measured while playing differs on every run, so its row carries `data-live`
//   for a visual test to hide; the picture's size, the codecs, the gain and the app's lines stay.
//
// Checked: `requestVideoFrameCallback` gives a time per presented frame, but presented is the screen's
// cadence, not the file's; decoded frames over file seconds is the file's rate, which is the question.

/** What a stream engine knows about what it plays, reported through `StreamContext.onStats` (each report adds to the last). */
export type StreamStats = {
  /** The video codec as a codecs string ("avc1.640028", "vp09.00.40.08"). */
  videoCodec?: string;
  /** The audio codec ("mp4a.40.2", "opus"). */
  audioCodec?: string;
  /** Bits per second the stream says it is (a playlist's declared bandwidth). */
  bitrate?: number;
  /** The engine's estimate of the connection, bits per second. */
  bandwidth?: number;
  /** Bytes the engine has fetched. */
  loaded?: number;
  /** Seconds of the file those bytes hold, for an average bitrate where nothing else says one. */
  loadedSeconds?: number;
};

/** What `useMediaStats` measures, with the engine's report. A figure not known is null. */
export type MediaStats = StreamStats & {
  /** The picture's own size, pixels; null until the metadata is in. */
  width: number | null;
  height: number | null;
  /** The size it is drawn at, device pixels. */
  shownWidth: number | null;
  shownHeight: number | null;
  /** Frames per second of the file, from the frames decoded while playing. */
  fps: number | null;
  /** Frames decoded, and of those dropped, since the file started. */
  frames: number | null;
  dropped: number | null;
  /** Seconds held ahead of the playhead. */
  ahead: number;
  /** Bits per second handed to the decoders over the last few seconds (Chromium only). */
  decodedBitrate: number | null;
};

/** One line of the stats panel: what it is, and its value in words. `live` marks a figure that moves while it plays (the frame rate, the
 * bitrate): its row carries `data-live`, which a screenshot test hides, as no two runs measure the same. */
export type MediaStat = { label: string; value: string; live?: boolean };

type DecodeCounts = { webkitVideoDecodedByteCount?: number; webkitAudioDecodedByteCount?: number };

const EMPTY: MediaStats = {
  width: null,
  height: null,
  shownWidth: null,
  shownHeight: null,
  fps: null,
  frames: null,
  dropped: null,
  ahead: 0,
  decodedBitrate: null,
};

/** Seconds of file the bitrate and frame rate are measured over: a segment's bytes arrive in bursts, so one second is too jumpy. */
const WINDOW = 4;

/** One reading: the file's time, frames and bytes decoded so far, and the clock (ms) it was read at. */
type Sample = { at: number; frames: number; bytes: number | null; wall: number };

/**
 * Measures the element in `ref` once a second while `enabled`: its picture size, the size it is drawn
 * at, frame rate, dropped frames, buffer ahead and (Chromium) the bitrate being decoded, with the stream
 * engine's report from `stream()` merged in.
 */
export function useMediaStats(
  ref: React.RefObject<HTMLMediaElement | null>,
  { enabled = true, stream, every = 1000 }: { enabled?: boolean; stream?: () => StreamStats; every?: number } = {},
): MediaStats {
  const [stats, setStats] = React.useState<MediaStats>(EMPTY);
  const samples = React.useRef<Sample[]>([]);
  const source = React.useRef(stream);
  source.current = stream;
  React.useEffect(() => {
    if (!enabled) return;
    const read = () => {
      const el = ref.current;
      if (!el) return;
      setStats(measure(el, samples.current, source.current?.() ?? {}));
    };
    read();
    const t = setInterval(read, every);
    return () => clearInterval(t);
  }, [enabled, every, ref]);
  return stats;
}

function measure(el: HTMLMediaElement, samples: Sample[], stream: StreamStats): MediaStats {
  const video = el instanceof HTMLVideoElement ? el : null;
  const quality = video && typeof video.getVideoPlaybackQuality === "function" ? video.getVideoPlaybackQuality() : null;
  const counts = el as unknown as DecodeCounts;
  const bytes =
    typeof counts.webkitVideoDecodedByteCount === "number"
      ? counts.webkitVideoDecodedByteCount + (counts.webkitAudioDecodedByteCount ?? 0)
      : null;
  const now = { at: el.currentTime, frames: quality?.totalVideoFrames ?? 0, bytes, wall: performance.now() };
  // A seek, a new file or a pause breaks the run: rates are from playing in one direction only.
  const last = samples[samples.length - 1];
  // A jump forward is a seek when the file moved further than playing at its rate could have taken it since the last reading (with a
  // second's slack), so a long interval or a fast rate is not mistaken for one (Codex on #415).
  const reach = last ? ((now.wall - last.wall) / 1000) * Math.max(el.playbackRate, 1) * 1.5 + 1 : 0;
  if (!last || el.paused || el.seeking || now.at < last.at || now.at - last.at > reach || now.frames < last.frames)
    samples.length = 0;
  if (!el.paused && !el.seeking) samples.push(now);
  while (samples.length > 2 && now.at - samples[1].at >= WINDOW) samples.shift();
  const first = samples[0];
  const span = first ? now.at - first.at : 0;
  const fps = span >= 0.5 && quality ? (now.frames - first.frames) / span : null;
  const decodedBitrate =
    span >= 0.5 && bytes !== null && first.bytes !== null && bytes > first.bytes
      ? ((bytes - first.bytes) * 8) / span
      : null;

  const width = video && video.videoWidth > 0 ? video.videoWidth : null;
  const height = video && video.videoHeight > 0 ? video.videoHeight : null;
  let shownWidth: number | null = null;
  let shownHeight: number | null = null;
  if (video && width && height && video.clientWidth > 0 && video.clientHeight > 0) {
    // `object-contain`: the picture fits inside the box, keeping its shape.
    const scale = Math.min(video.clientWidth / width, video.clientHeight / height) * (window.devicePixelRatio || 1);
    shownWidth = Math.round(width * scale);
    shownHeight = Math.round(height * scale);
  }
  let ahead = 0;
  for (let i = 0; i < el.buffered.length; i++)
    if (el.currentTime >= el.buffered.start(i) && el.currentTime <= el.buffered.end(i))
      ahead = el.buffered.end(i) - el.currentTime;
  return {
    ...stream,
    width,
    height,
    shownWidth,
    shownHeight,
    fps: fps !== null && fps > 0 ? fps : null,
    frames: quality ? quality.totalVideoFrames : null,
    dropped: quality ? quality.droppedVideoFrames : null,
    ahead,
    decodedBitrate,
  };
}

/** A gain factor in decibels, signed: 2 is "+6 dB", 0.5 "−6 dB". */
function decibels(gain: number) {
  const db = 20 * Math.log10(gain);
  const rounded = Math.round(db * 10) / 10;
  return `${rounded > 0 ? "+" : rounded < 0 ? "−" : ""}${format.decimal(Math.abs(rounded))}${NBSP}dB`;
}

/** The panel's lines for what was measured, in the order a person asks: what the picture is, whether it plays smoothly, what it costs. Figures not known are left out. */
export function mediaStatRows(stats: MediaStats, { gain }: { gain?: number | null } = {}): MediaStat[] {
  const rows: MediaStat[] = [];
  const size = (w: number, h: number) => `${w}${NBSP}×${NBSP}${h}`;
  if (stats.width && stats.height) rows.push({ label: "Resolution", value: size(stats.width, stats.height) });
  if (stats.shownWidth && stats.shownHeight)
    rows.push({ label: "Shown at", value: size(stats.shownWidth, stats.shownHeight) });
  if (stats.fps !== null)
    rows.push({ label: "Frame rate", value: format.withUnit(stats.fps, "fps", format.decimal), live: true });
  if (stats.frames !== null && stats.dropped !== null && stats.frames > 0)
    rows.push({
      label: "Dropped frames",
      value: `${format.integer(stats.dropped)} of ${format.integer(stats.frames)}`,
      live: true,
    });
  const codecs = [stats.videoCodec, stats.audioCodec].filter(Boolean).join(", ");
  if (codecs) rows.push({ label: "Codecs", value: codecs });
  const average =
    stats.loaded && stats.loadedSeconds && stats.loadedSeconds > 0 ? (stats.loaded * 8) / stats.loadedSeconds : null;
  const bitrate = stats.decodedBitrate ?? stats.bitrate ?? average;
  if (bitrate) rows.push({ label: "Bitrate", value: format.bitrate(bitrate), live: true });
  if (stats.bandwidth) rows.push({ label: "Connection", value: format.bitrate(stats.bandwidth), live: true });
  rows.push({ label: "Buffer", value: `${format.duration(stats.ahead)} ahead`, live: true });
  if (stats.loaded) rows.push({ label: "Fetched", value: format.bytes(stats.loaded), live: true });
  if (gain != null && gain > 0 && gain !== 1) rows.push({ label: "Sound gain", value: decibels(gain) });
  return rows;
}

/** The panel over the picture: what was measured, then the app's own lines. Measures only while it is there to be seen. */
export function MediaStatsPanel({
  media,
  stream,
  gain,
  extra = [],
  shown,
  className,
}: {
  media: React.RefObject<HTMLMediaElement | null>;
  stream?: () => StreamStats;
  gain?: number | null;
  extra?: readonly MediaStat[];
  shown: boolean;
  className?: string;
}) {
  const stats = useMediaStats(media, { enabled: shown, stream });
  const rows = [...mediaStatRows(stats, { gain }), ...extra];
  return (
    <dl
      aria-label="Playback stats"
      data-shown={shown || undefined}
      className={cn(
        "picture-panel pointer-events-none grid max-w-80 gap-0.5 rounded-surface px-3 py-2 type-caption tabular-nums transition-state",
        shown ? "opacity-100" : "opacity-0",
        className,
      )}
    >
      {rows.map((r) => (
        <div key={r.label} data-live={r.live || undefined} className="flex gap-3">
          <dt className="w-24 shrink-0 opacity-75">{r.label}</dt>
          <dd className="min-w-0 break-words">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
