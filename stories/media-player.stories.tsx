import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import {
  Button,
  MediaContents,
  MediaPlayer,
  SpanStrip,
  SPEECH_RATES,
  useMediaElement,
  SeekBar,
  TimeReadout,
  type MediaElementState,
  type MediaSource,
  type MediaSpanData,
  type SpanKind,
} from "../src";
import { silentWav } from "./fixtures/media";
import clipSrc from "./fixtures/video/a.webm?url";

const captionsSrc = `data:text/vtt,${encodeURIComponent("WEBVTT\n\n00:00.000 --> 00:10.000\nThe kiln door opens.\n<c.yellow>Stand back.</c>\n")}`;

// Issue #134: playing a file without the glue. `MediaPlayer` is the element, its state
// (`useMediaElement`) and the parts of #78; the stories are the cases strata-listory had: one file,
// a book in chapters, and a file that will not load. Files are generated silent WAVs, so the
// duration is real and nothing is fetched.

const useWav = (seconds: number) => React.useMemo(() => silentWav(seconds), [seconds]);

const meta = { title: "Actions/Media player", component: MediaPlayer, parameters: { layout: "padded" } } satisfies Meta<
  typeof MediaPlayer
>;
export default meta;
type Story = StoryObj<typeof meta>;

function One(props: Partial<React.ComponentProps<typeof MediaPlayer>>) {
  const src = useWav(245);
  return (
    <div className="max-w-3xl">
      <MediaPlayer label="Kiln walk-through recording" src={src} controls="strata" {...props} />
    </div>
  );
}

/** One file with Strata's controls: seek bar and time, play, speed, volume. The element is hidden; the browser's own bar is `controls="native"`. */
export const OneFile: Story = { args: { label: "x" }, render: () => <One /> };

/** The app's loudness normalisation (`gain`: here 1.5 times) and Louder beside the volume (`boost`): the slider stops at 100% until Louder is pressed, then goes on to 200%, with a limiter holding peaks under full scale. */
export const Louder: Story = { args: { label: "x" }, render: () => <One gain={1.5} boost={200} /> };

/** Spoken-word speeds (0.75 to 3), for an audiobook or a lecture. `rates` is a prop; `SPEECH_RATES` is the usual set. */
export const SpeechSpeeds: Story = { args: { label: "x" }, render: () => <One rates={SPEECH_RATES} /> };

const chapterLengths = [90, 60, 120];
const titles = ["Loading the kiln", "Reading the cones", "Cooling down"];

function Book({ index }: { index?: number }) {
  const urls = [useWav(chapterLengths[0]), useWav(chapterLengths[1]), useWav(chapterLengths[2])];
  const sources: MediaSource[] = urls.map((src, i) => ({ src, title: titles[i], duration: chapterLengths[i] }));
  return (
    <div className="max-w-3xl">
      <MediaPlayer label="A potter's year" sources={sources} index={index} controls="strata" />
    </div>
  );
}

/** Chapters: the seek bar spans the whole book with a mark at each chapter; ending moves to the next and keeps playing on the same element. */
export const Chapters: Story = { args: { label: "x" }, render: () => <Book /> };

/** The app holds the chapter (a list beside the player) with `index` and `onIndexChange`. */
export const ThirdChapter: Story = { args: { label: "x" }, render: () => <Book index={2} /> };

/** The browser's own controls: lock screen and headset, AirPlay and Cast, picture in picture. The hook still reads the element. Skipped by the visual suite: the bar is the browser's own and draws differently in each. */
export const NativeControls: Story = {
  tags: ["no-visual"],
  args: { label: "x" },
  render: () => <One controls="native" />,
};

/** A file that will not load says so in words, with Try again. */
export const CouldNotLoad: Story = {
  args: { label: "x" },
  render: () => (
    <div className="max-w-3xl">
      <MediaPlayer label="Firing log, 4 November" src="media/does-not-exist.mp3" controls="strata" />
    </div>
  ),
};

/** Phone width: the controls wrap, and `controls="auto"` would hand a touch device the browser's bar. */
export const Phone: Story = { ...OneFile, tags: ["visual-phone"] };

function Reader() {
  const ref = React.useRef<HTMLAudioElement>(null);
  const src = useWav(120);
  const media = useMediaElement(ref);
  return (
    <div className="grid max-w-3xl gap-2">
      <audio ref={ref} src={src} controls aria-label="Kiln recording" className="w-full" />
      <div className="flex items-center gap-3">
        <SeekBar time={media.time} duration={media.duration} onSeek={media.seek} label="Our own seek bar" />
        <TimeReadout time={media.time} duration={media.duration} />
      </div>
      <p className="type-body-sm text-muted-foreground">
        {media.playing ? "Playing" : "Not playing"}: the browser draws its bar, the app reads the same element.
      </p>
    </div>
  );
}

/** Live: use the hook alone with the browser's controls and read the time for something else (a chapter list). Skipped by the visual suite. */
export const HookWithNativeControls: Story = { tags: ["no-visual"], args: { label: "x" }, render: () => <Reader /> };

// Marked stretches (issue #207): an intro skipped as it starts, a recap offered as a button, a sponsor read
// muted, credits only drawn. The kind's tone is a status role the product sets.
const spanKinds: Record<string, SpanKind> = {
  intro: { label: "Intro", behaviour: "auto", tone: "info" },
  recap: { label: "Recap", behaviour: "ask", tone: "warning" },
  sponsor: { label: "Sponsor", behaviour: "auto", tone: "danger" },
  credits: { label: "Credits", behaviour: "off", tone: "neutral" },
};
const spans: MediaSpanData[] = [
  { start: 0, end: 12, kind: "intro" },
  { start: 40, end: 70, kind: "recap" },
  { start: 120, end: 150, kind: "sponsor", action: "mute" },
  { start: 225, end: 245, kind: "credits" },
];

/** Stretches on the seek bar, each a named range in its kind's tone (the title and the screen reader say "Recap, 0:40 to 1:10"); a one-second span keeps a visible width. */
export const Spans: Story = { args: { label: "x" }, render: () => <One spans={spans} spanKinds={spanKinds} /> };

// Issue #270: a kind with a colour of the app's own (a community database's categories), and the spans under the browser's own controls.
const colourKinds: Record<string, SpanKind> = {
  sponsor: { label: "Sponsor", colour: "--seg-sponsor" },
  intro: { label: "Intro", colour: "--seg-intro" },
  filler: { label: "Filler", colour: "--seg-filler" },
};
const colourSpans: MediaSpanData[] = [
  { start: 0, end: 12, kind: "intro" },
  { start: 40, end: 70, kind: "sponsor" },
  { start: 120, end: 150, kind: "filler" },
];
// The app's theme names these; here, three of the fixture theme's own roles.
const segmentColours = {
  "--seg-sponsor": "var(--color-heat-orange)",
  "--seg-intro": "var(--color-heat-cherry)",
  "--seg-filler": "var(--color-heat-yellow)",
} as React.CSSProperties;

/** A kind names a colour of the app's theme (`colour: "--seg-sponsor"`) instead of one of the five tones; each range also carries `data-kind`. The name and times stay the carrier. */
export const SpanColours: Story = {
  args: { label: "x" },
  render: () => (
    <div style={segmentColours}>
      <One spans={colourSpans} spanKinds={colourKinds} />
    </div>
  ),
};

/** Under the browser's own controls (a touch device, or `controls="native"`) the seek bar is the browser's and cannot draw the spans, so a thin strip under the picture does, named as the bar's ranges are. Shown here on its own. */
export const SpanStripUnderNativeControls: Story = {
  args: { label: "x" },
  render: () => (
    <div className="grid max-w-3xl gap-2" style={segmentColours}>
      <SpanStrip
        label="Marked parts of Episode 4"
        duration={245}
        spans={colourSpans.map((s) => ({
          start: s.start,
          end: s.end,
          label: colourKinds[s.kind].label,
          kind: s.kind,
          colour: colourKinds[s.kind].colour,
        }))}
      />
    </div>
  ),
};

/** `start` begins a first load there ("Continue watching") and says so for a few seconds once playing, with Start over, in the notice place the span notice uses. */
export const PickedUp: Story = { args: { label: "x" }, render: () => <One start={125} /> };

/** What each kind does on reaching a stretch: `auto` skips (or mutes) it with "Skipped intro" and Undo, `ask` offers "Skip recap ›" over the picture and on the S key, `off` only draws it. Play it to see. */
export const SpanBehaviours: Story = {
  tags: ["no-visual"],
  args: { label: "x" },
  render: () => (
    <div className="max-w-3xl">
      <MediaPlayer
        label="Episode 4"
        kind="video"
        src={clipSrc}
        controls="strata"
        spans={[
          { start: 0, end: 1, kind: "intro" },
          { start: 1.2, end: 1.8, kind: "recap" },
        ]}
        spanKinds={spanKinds}
      />
    </div>
  ),
};

/** The app's own thing over the picture (a comment pinned to a time, in the corner its classes choose), and the player's state through `mediaRef`, so a list beside the player can seek. */
export const OverlayAndState: Story = {
  tags: ["no-visual"],
  args: { label: "x" },
  render: () => {
    const state = React.useRef<MediaElementState | null>(null);
    return (
      <div className="grid max-w-3xl gap-2">
        <MediaPlayer
          label="Kiln cam"
          kind="video"
          src={clipSrc}
          controls="strata"
          mediaRef={state}
          overlay={(m) => (
            <p className="absolute top-3 left-3 rounded-control bg-background px-2 py-1 type-caption tabular-nums">
              {m.time.toFixed(1)} s
            </p>
          )}
        />
        <Button onClick={() => state.current?.seek(1)}>Jump to 1 s</Button>
      </div>
    );
  },
};

const firingParts = [
  { id: "load", title: "Loading the kiln", start: 0, end: 70, detail: "Shelves and cones" },
  { id: "fire", title: "Firing to cone 6", start: 70, end: 180 },
  { id: "open", title: "Opening the kiln", start: 180, end: 245, detail: "The pieces come out" },
];
const firingMarks = firingParts.map((p) => ({ time: p.start, label: p.title }));

/** One file's own chapters (issue #371) on the seek bar, and as its contents beside it (issue #372): the playing one is marked, and pressing one plays from its start. */
export const FileChapters: Story = {
  args: { label: "x" },
  render: () => {
    const player = React.useRef<MediaElementState | null>(null);
    const [time, setTime] = React.useState(0);
    return (
      <div className="grid max-w-3xl gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <One marks={firingMarks} mediaRef={player} onTimeUpdate={(t) => setTime(Math.floor(t))} />
        <MediaContents
          label="Parts of the walk-through"
          items={firingParts}
          time={time}
          onSeek={(t) => {
            setTime(t);
            player.current?.seek(t);
          }}
        />
      </div>
    );
  },
};

const firingScenes = [
  { time: 25, label: "The bottom shelf", kind: "scene" as const },
  { time: 48, label: "Setting the cones", kind: "scene" as const },
  { time: 110, label: "Body reduction", kind: "scene" as const },
  { time: 150, label: "Cone 6 bends", kind: "scene" as const },
  { time: 210, label: "The first bowl", kind: "scene" as const },
];

/** Chapters and the scenes within them on the seek bar (issue #387): a scene is a shorter, fainter mark, each one names itself in a tooltip and plays from there when pressed, and the skip buttons step through them: Previous and Next scene the small skip, Previous and Next chapter the large. */
export const ScenesAndChapters: Story = {
  args: { label: "x" },
  render: () => <One marks={[...firingMarks, ...firingScenes]} />,
};

/** A video with captions (`tracks`, WebVTT files), on from the start here: the Captions button beside the speed and volume (and `c`) turns them off and on. Not shot: the browser draws the cue, and when it appears depends on the file playing. */
export const WithCaptions: Story = {
  tags: ["no-visual"],
  args: { label: "x" },
  render: () => (
    <div className="max-w-3xl">
      <MediaPlayer
        label="Kiln cam"
        kind="video"
        src={clipSrc}
        controls="strata"
        defaultCaptions
        tracks={[{ src: captionsSrc, srclang: "en", label: "English" }]}
      />
    </div>
  ),
};

/** A file with no marks skips by time (10 s and 1 min, or the app's `skip`), and a video with a frame rate (`fps`) gets Back one frame and Forward one frame beside Play. */
export const FrameSteps: Story = {
  args: { label: "x" },
  render: () => (
    <div className="max-w-3xl">
      <MediaPlayer label="Kiln cam" kind="video" src={clipSrc} fps={25} controls="strata" />
    </div>
  ),
};

/** A video that follows the reader (issue #387): play it, then scroll down; once it is off the top of the screen the picture floats in the corner with its own seek bar, Play, Back to the player and Close. */
export const Floating: Story = {
  tags: ["no-visual"],
  args: { label: "x" },
  render: () => (
    <div className="grid max-w-3xl gap-6">
      <MediaPlayer
        label="Kiln cam"
        kind="video"
        src={clipSrc}
        controls="strata"
        float
        marks={[{ time: 1, label: "The door opens" }]}
      />
      {Array.from({ length: 30 }, (_, i) => (
        <p key={i} className="type-body text-muted-foreground">
          Notes on the firing, part {i + 1}. Scroll on with the video playing and it stays in sight in the corner.
        </p>
      ))}
    </div>
  ),
};

/** A video player a phone wide, with a side rail's width taken off (issue #213): the speed and volume row wraps, the volume track gives way, and "100%" stays inside the player. */
export const VideoPhone: Story = {
  tags: ["visual-phone"],
  args: { label: "x" },
  render: () => (
    <div className="w-80">
      <MediaPlayer label="Kiln cam" kind="video" src={clipSrc} controls="strata" />
    </div>
  ),
};

/** Playback stats over the picture (issue #414), shown with the heading (paused, or the pointer moved): what the browser measures (resolution, the size drawn, frame rate, dropped frames, bitrate, buffer) and the `gain`, then the app's own lines. Not shot: the figures are live measurements of the playing file. */
export const Stats: Story = {
  args: { label: "x" },
  tags: ["no-visual"],
  render: () => (
    <div className="max-w-3xl">
      <MediaPlayer
        label="Kiln cam"
        kind="video"
        src={clipSrc}
        controls="strata"
        gain={1.4}
        heading={{ title: "Glazing a celadon bowl", subtitle: "Kiln room", avatar: null }}
        stats={[
          { label: "Source", value: "Kiln camera, saved" },
          { label: "Saved", value: "1.2 MB of 1.2 MB" },
        ]}
      />
    </div>
  ),
};

/** What is playing across the top of a video (issue #329): the title and who made it, each a link, and their picture (here none, so a letter). Shown while paused and for 3 s after the pointer moves, a key is pressed or playing starts; hidden with the controls. */
export const Heading: Story = {
  args: { label: "x" },
  render: () => (
    <div className="max-w-3xl">
      <MediaPlayer
        label="Kiln cam"
        kind="video"
        src={clipSrc}
        controls="strata"
        heading={{ title: "Glazing a celadon bowl", to: "/", subtitle: "Kiln room", subtitleTo: "/", avatar: null }}
      />
    </div>
  ),
};

const upNext = Array.from({ length: 12 }, (_, i) => ({
  id: `firing-${i}`,
  title: [
    "Loading the kiln",
    "Reading the cones",
    "Cooling down",
    "Glazing a celadon bowl",
    "Wedging clay",
    "Throwing a tall jug",
  ][i % 6],
  subtitle: `Kiln room · ${3 + i} min`,
}));

/** The video has ended (it is a few seconds long and starts at its end): the grid of what to play next takes the picture's place, as many choices as fit. Resize the frame to see the count change. */
export const UpNextAtTheEnd: Story = {
  tags: ["no-visual"],
  args: { label: "x" },
  render: () => (
    <div className="max-w-3xl">
      <MediaPlayer
        kind="video"
        label="Firing the kiln"
        src={clipSrc}
        controls="strata"
        start={9999}
        next={{ choices: upNext, onChoose: () => {} }}
      />
    </div>
  ),
};
