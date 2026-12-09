import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Lock, Volume2 } from "lucide-react";
import {
  DragSource,
  IconButton,
  Timeline,
  TimelineZoomControls,
  TrackHeader,
  noGroupOverlap,
  noOverlap,
  useTimelineZoom,
  type TimelineChange,
  type TimelineItem,
  type TimelineLane,
  type TimelineProps,
} from "../src";

// Issue #77. Two subjects on one component, because they are one picture: kiln bookings across a
// working day (hours on the axis, no current-time rule) and a media edit (seconds, a current time,
// markers, content in the items). The resting stories are the visual baselines; "Live" runs the
// real rules (snapping, overlap) and needs a pointer or the keyboard.

const kilns: TimelineLane[] = [
  { id: "k1", label: "Kiln 1, electric" },
  { id: "k2", label: "Kiln 2, electric" },
  { id: "k3", label: "Raku kiln" },
];
const bookings: TimelineItem[] = [
  { id: "b1", lane: "k1", start: 8, length: 5.5, label: "Glaze firing, cone 6", kind: "Glaze" },
  { id: "b2", lane: "k1", start: 14, length: 3, label: "Test tiles", kind: "Test" },
  { id: "b3", lane: "k2", start: 9, length: 8, label: "Bisque firing", kind: "Bisque" },
  { id: "b4", lane: "k3", start: 11, length: 2.5, label: "Raku, Ana R.", kind: "Raku" },
];
const clock = (t: number) =>
  `${String(Math.floor(t)).padStart(2, "0")}:${String(Math.round((t % 1) * 60)).padStart(2, "0")}`;

const tracks: TimelineLane[] = [
  { id: "v1", label: "Video 1" },
  { id: "v2", label: "Video 2" },
  { id: "a1", label: "Audio" },
];
const clips: TimelineItem[] = [
  { id: "c1", lane: "v1", start: 2, length: 24, label: "run-02.mp4", kind: "Video" },
  { id: "c2", lane: "v1", start: 28, length: 31, label: "run-03.mp4", kind: "Video" },
  { id: "c3", lane: "v2", start: 8, length: 10, label: "Title card", kind: "Text" },
  { id: "c4", lane: "a1", start: 0, length: 90, label: "ambience.wav", kind: "Audio" },
];

/** A waveform stand-in for the app's own item content, drawn from fixed numbers. */
function Wave({ width }: { width: number }) {
  const bars = Math.min(Math.floor(width / 4), 200);
  return (
    <span aria-hidden className="flex h-full items-center gap-px">
      {Array.from({ length: bars }, (_, i) => (
        <span key={i} className="w-0.5 shrink-0 bg-muted-foreground" style={{ height: `${20 + ((i * 37) % 60)}%` }} />
      ))}
    </span>
  );
}

function Stage(props: Partial<TimelineProps> & { compact?: boolean; widthClass?: string }) {
  const { compact, widthClass = "w-full max-w-3xl", ...rest } = props;
  const z = useTimelineZoom({ initial: props.zoom ?? 10 });
  return (
    <div data-density={compact ? "compact" : undefined} className={widthClass}>
      <Timeline label="Timeline" lanes={tracks} items={clips} to={90} zoom={props.zoom ?? z.zoom} {...rest} />
    </div>
  );
}

const meta = { title: "Layout/Timeline", component: Stage } satisfies Meta<typeof Stage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** No lanes: the empty content says what to do. */
export const Empty: Story = {
  args: {
    lanes: [],
    items: [],
    empty: <p className="type-body text-muted-foreground">Add a track to begin editing.</p>,
  },
};

/** A schedule: bookings across resources, hours on the axis, no current-time rule. Item kind is a word as well as a stripe. */
export const Schedule: Story = {
  render: () => (
    <div className="w-full max-w-3xl">
      <Timeline
        label="Kiln bookings"
        lanes={kilns}
        items={bookings}
        from={8}
        to={18}
        zoom={72}
        formatTime={clock}
        step={0.25}
      />
    </div>
  ),
};

/** A media edit: a current time with its slider, markers, selection, and the app's own content (a waveform) in an item. */
export const MediaEdit: Story = {
  args: {
    position: 20,
    selectedIds: new Set(["c2"]),
    markers: [
      { id: "m1", time: 12, label: "Take 2" },
      { id: "m2", time: 46, label: "Cut here" },
    ],
    renderItem: (item, { width }) =>
      item.kind === "Audio" ? (
        <Wave width={width} />
      ) : (
        <span className="flex h-full items-center truncate">{item.label}</span>
      ),
  },
};

const edit: TimelineItem[] = [
  { id: "s1", lane: "v1", start: 0, length: 12, label: "Beach 1", group: "beach" },
  { id: "s2", lane: "v1", start: 12, length: 8, label: "Beach 2", group: "beach" },
  { id: "s3", lane: "v1", start: 20, length: 6, label: "Beach 3", group: "beach" },
  { id: "s4", lane: "v1", start: 30, length: 14, label: "Dinner", group: "dinner" },
  { id: "s5", lane: "v1", start: 50, length: 10, label: "Lone shot" },
  { id: "m1", lane: "a1", start: 0, length: 26, label: "Beach mix", group: "beach" },
  { id: "m2", lane: "a1", start: 30, length: 14, label: "Dinner mix", group: "dinner" },
];
const editGroups = [
  { id: "beach", label: "Beach (scene)" },
  { id: "dinner", label: "Dinner (chapter)" },
];

/** A chapter or scene added to an edit arrives as its shots, grouped: a bar under each group's members in every lane, the group selected as one (Beach here), and one lone shot that is in none. */
export const Grouped: Story = {
  args: {
    items: edit,
    groups: editGroups,
    selectedIds: new Set(["s1", "s2", "s3", "m1"]),
    position: 14,
  },
};

function GroupStage() {
  const [items, setItems] = React.useState(edit);
  const [selected, setSelected] = React.useState<string[]>([]);
  const z = useTimelineZoom({ initial: 10 });
  return (
    <div className="grid w-full max-w-3xl gap-2">
      <Timeline
        label="Edit"
        lanes={tracks}
        items={items}
        groups={editGroups}
        to={90}
        zoom={z.zoom}
        onZoomChange={z.setZoom}
        selectedIds={new Set(selected)}
        onSelect={setSelected}
        validate={noOverlap(items)}
        validateGroupMove={noGroupOverlap(items)}
        onItemChange={(id, c) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...c } : i)))}
        onGroupMove={(g, by) => setItems((all) => all.map((i) => (i.group === g ? { ...i, start: i.start + by } : i)))}
        onDelete={(ids) => setItems((all) => all.filter((i) => !ids.includes(i.id)))}
      />
      <p className="type-body-sm text-muted-foreground">
        Press a shot to select its group; drag it, or press Ctrl+Left or Ctrl+Right, to move the whole group; hold Alt
        to select or drag just that shot.
      </p>
    </div>
  );
}

/** Live groups: the real rules. A group that would land on another item shows its reason and is not moved. Skipped by the visual suite. */
export const LiveGroups: Story = { tags: ["no-visual"], render: () => <GroupStage /> };

/** Zoomed in, the ruler steps down to seconds and tenths; the items keep their positions. */
export const ZoomedIn: Story = { args: { zoom: 60, position: 4.5 } };

/** Zoomed out, labels thin to minutes rather than colliding. */
export const ZoomedOut: Story = { args: { zoom: 4 } };

/** Compact density: lanes follow `--control-h`. */
export const Compact: Story = { args: { compact: true, position: 20 } };

/** Many items: only those near the view are rendered, so 3,000 clips cost what is on screen. */
export const ManyItems: Story = {
  args: {
    lanes: [{ id: "t", label: "Clips" }],
    items: Array.from({ length: 3000 }, (_, i): TimelineItem => ({
      id: `i${i}`,
      lane: "t",
      start: i * 12,
      length: 10,
      label: `Clip ${i + 1}`,
      kind: i % 2 ? "Video" : "Audio",
    })),
    to: 36000,
  },
};

/** Phone width: the timeline scrolls sideways inside its own area; the lane names stay put. */
export const Phone: Story = { tags: ["visual-phone"], args: { widthClass: "w-full", position: 20 } };

function LiveStage() {
  const [items, setItems] = React.useState(clips);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [position, setPosition] = React.useState(0);
  const z = useTimelineZoom({ initial: 10 });
  const change = (id: string, c: TimelineChange) =>
    setItems((all) => all.map((i) => (i.id === id ? { ...i, ...c } : i)));
  return (
    <div className="grid w-full max-w-3xl gap-2">
      <TimelineZoomControls zoom={{ ...z, fit: () => z.fit(560, 90) }} />
      <Timeline
        label="Edit"
        lanes={tracks}
        items={items}
        to={90}
        zoom={z.zoom}
        onZoomChange={z.setZoom}
        position={position}
        onPositionChange={setPosition}
        markers={[{ id: "m1", time: 12, label: "Take 2" }]}
        selectedIds={new Set(selected)}
        onSelect={setSelected}
        onItemChange={change}
        onDelete={(ids) => setItems((all) => all.filter((i) => !ids.includes(i.id)))}
        validate={noOverlap(items)}
      />
      <p className="type-body-sm text-muted-foreground">
        Drag a clip (it snaps to edges, the marker and the current time) or an edge. Keys: arrows move, Enter selects,
        Ctrl+arrows nudge, Alt+arrows trim, +/-/0 zoom.
      </p>
    </div>
  );
}

/** Live: the real rules. A move that would overlap shows its reason and is not applied. Skipped by the visual suite. */
export const Live: Story = { tags: ["no-visual"], render: () => <LiveStage /> };

/** Tall lanes: two control heights, so an item can draw a strip of thumbnails or a waveform. The lane height still follows density. */
export const TallLanes: Story = {
  args: {
    laneRows: 2,
    position: 20,
    renderItem: (item, { width }) =>
      item.kind === "Audio" ? (
        <Wave width={width} />
      ) : (
        <span aria-hidden className="flex h-full items-stretch gap-px">
          {Array.from({ length: Math.min(Math.floor(width / 56), 12) }, (_, i) => (
            <span key={i} className="w-14 shrink-0 bg-muted" style={{ opacity: 0.5 + ((i * 17) % 50) / 100 }} />
          ))}
        </span>
      ),
  },
};

/** Kind colours chosen by the app (here roles of the theme), so a kind keeps its colour whichever kinds are on the timeline. */
export const KindColours: Story = {
  args: { position: 20, kindColours: { Video: "var(--info)", Audio: "var(--success)", Text: "var(--warning)" } },
};

/** A long lane name with three controls: the column sizes to its content up to a cap, and a longer name reads in full on hover. */
export const LongLaneName: Story = {
  args: {
    lanes: [
      {
        id: "v1",
        label: "Footage from the north ridge, take two",
        header: (
          <>
            <IconButton icon={Volume2} label="Mute" />
            <IconButton icon={Lock} label="Lock" />
          </>
        ),
      },
      { id: "a1", label: "Audio" },
    ],
    items: [{ id: "c1", lane: "v1", start: 2, length: 24, label: "run-02.mp4", kind: "Video" }],
  },
};

type Clip = { id: string; name: string; length: number };
const library: Clip[] = [
  { id: "l1", name: "ridge-climb.mp4", length: 12 },
  { id: "l2", name: "summit.mp4", length: 8 },
  { id: "l3", name: "wind.wav", length: 20 },
];

/** A library row that drags a clip: `DragSource`, with a grip for the keyboard (Enter picks it up). */
function LibraryClip({ clip }: { clip: Clip }) {
  return (
    <DragSource
      label={clip.name}
      items={() => [{ "application/x-clip": clip.id, "text/plain": clip.name }]}
      className="rounded-control border border-border py-1 pe-3 ps-1"
    >
      {clip.name} <span className="text-muted-foreground tabular-nums">{clip.length} s</span>
    </DragSource>
  );
}

function DropStage() {
  const [items, setItems] = React.useState(clips);
  const [said, setSaid] = React.useState("Nothing added yet.");
  const lib = (id: string) => library.find((c) => c.id === id)!;
  return (
    <div className="grid w-full max-w-3xl gap-3">
      <div className="flex flex-wrap gap-2">
        {library.map((c) => (
          <LibraryClip key={c.id} clip={c} />
        ))}
      </div>
      <Timeline
        label="Edit"
        lanes={[
          ...tracks.slice(0, 2),
          { id: "a1", label: "Audio (locked)", header: <Lock aria-label="Locked" className="size-4" /> },
        ]}
        items={items}
        to={90}
        zoom={10}
        position={30}
        dropTypes={["application/x-clip"]}
        dropLength={10}
        validateDrop={(c) => (c.lane === "a1" ? "Audio is locked." : noOverlap(items)("", c))}
        onDrop={async (d) => {
          const [first] = d.items;
          const id = first.kind === "text" ? await first.getText("application/x-clip") : "";
          const clip = lib(id);
          setItems((all) => [
            ...all,
            {
              id: `n${all.length}`,
              lane: d.lane,
              start: d.start,
              length: clip.length,
              label: clip.name,
              kind: clip.name.endsWith(".wav") ? "Audio" : "Video",
            },
          ]);
          setSaid(`Added ${clip.name} at ${d.start} s.`);
        }}
      />
      <p className="type-body-sm text-muted-foreground">
        {said} Drag a clip onto a lane (it snaps to edges); the locked lane refuses with its reason. By keyboard: focus
        a clip's grip, press Enter, Tab to a lane, Enter to drop it at the current time (30 s).
      </p>
    </div>
  );
}

/** Dropping from outside by pointer and keyboard, with a refusal on a locked lane. Skipped by the visual suite. */
export const DropFromOutside: Story = { tags: ["no-visual"], render: () => <DropStage /> };

const stemLanes: TimelineLane[] = [
  { id: "v1", label: "Video 1" },
  { id: "v1a", label: "Video 1 audio", parent: "v1" },
  { id: "v1m", label: "Music", parent: "v1" },
  { id: "a1", label: "Audio" },
];
const stemItems: TimelineItem[] = [
  { id: "c1", lane: "v1", start: 2, length: 30, label: "run-02.mp4", kind: "Video" },
  { id: "c1a", lane: "v1a", start: 2, length: 30, label: "run-02 sound", kind: "Audio" },
  { id: "c1m", lane: "v1m", start: 4, length: 24, label: "theme", kind: "Audio" },
  { id: "c2", lane: "a1", start: 0, length: 60, label: "ambience.wav", kind: "Audio" },
];

/** A track with its audio stems under it, unfolded: the parent lane has a fold button, the stems are indented, and every lane has its mute, lock and volume. */
export const Stems: Story = {
  args: {
    lanes: stemLanes.map((l) => ({
      ...l,
      header: <TrackHeader label={l.label} onMute={() => {}} onLock={() => {}} volume={0.7} onVolume={() => {}} />,
    })),
    items: stemItems,
    laneRows: 1,
    position: 10,
  },
};

/** The same, folded: the stems and their items are gone, the parent lane says it can be unfolded. */
export const StemsFolded: Story = {
  args: { ...Stems.args, folded: new Set(["v1"]) },
};

function StemStage() {
  const [muted, setMuted] = React.useState<ReadonlySet<string>>(new Set());
  const [vols, setVols] = React.useState<Record<string, number>>({});
  return (
    <Timeline
      label="Edit"
      to={60}
      zoom={10}
      lanes={stemLanes.map((l) => ({
        ...l,
        header: (
          <TrackHeader
            label={l.label}
            muted={muted.has(l.id)}
            onMute={(m) => setMuted((s) => new Set(m ? [...s, l.id] : [...s].filter((x) => x !== l.id)))}
            volume={vols[l.id] ?? 0.7}
            onVolume={(v) => setVols((all) => ({ ...all, [l.id]: v }))}
          />
        ),
      }))}
      items={stemItems}
    />
  );
}

/** Live: press the chevron to fold the stems, the speaker to mute a track. Skipped by the visual suite. */
export const StemsLive: Story = { tags: ["no-visual"], render: () => <StemStage /> };
