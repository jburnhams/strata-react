import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import {
  MultiTrackPlayer,
  type MultiTrackAudioTrack,
  type MultiTrackPlayerProps,
  type MultiTrackVideoLane,
} from "../src";
import { silentWav } from "./fixtures/media";
import aSrc from "./fixtures/video/a.webm?url";
import bSrc from "./fixtures/video/b.webm?url";

// Multi-camera video + N-track audio preview player (extracted from strata-reels' TimelinePreview):
// camera lane switcher, active camera overlay badge, scrub bar, and real-time clean/bleed backing subtraction.

function StatefulPlayer(props: MultiTrackPlayerProps) {
  const [position, setPosition] = React.useState(props.position);
  const [lane, setLane] = React.useState<string | number | null>(props.activeVideoLane ?? null);
  return (
    <div className="max-w-2xl">
      <MultiTrackPlayer
        {...props}
        position={position}
        onPositionChange={setPosition}
        activeVideoLane={lane}
        onActiveVideoLaneChange={setLane}
      />
    </div>
  );
}

const multiCamVideos: MultiTrackVideoLane[] = [
  {
    id: 0,
    label: "Wide camera",
    clips: [{ id: "v0", src: aSrc, at: 0, srcStart: 0, length: 2 }],
  },
  {
    id: 1,
    label: "Close-up",
    clips: [{ id: "v1", src: bSrc, at: 0, srcStart: 0, length: 2 }],
  },
  {
    id: 2,
    label: "Overhead (muted)",
    clips: [{ id: "v2", src: aSrc, at: 0, srcStart: 0, length: 2, muted: true }],
  },
];

function useMultiCamAudio(): MultiTrackAudioTrack[] {
  return React.useMemo(() => {
    const clean = silentWav(2);
    const bleed = silentWav(2);
    const speech = silentWav(2);
    const backing = silentWav(2);
    return [
      {
        id: "v0:main",
        gainKey: "v0",
        label: "Wide camera",
        src: clean,
        at: 0,
        srcStart: 0,
        length: 2,
        gainDb: 0,
        splitSig: "backing:0:0:2",
        cleanSrc: clean,
        bleedSrc: bleed,
      },
      {
        id: "v0:speech",
        label: "Wide camera · Speech",
        src: speech,
        at: 0,
        srcStart: 0,
        length: 2,
        gainDb: -3,
      },
      {
        id: "a0:main",
        label: "Backing track",
        src: backing,
        at: 0,
        srcStart: 0,
        length: 2,
        gainDb: -6,
      },
    ];
  }, []);
}

const meta = {
  title: "Actions/Multi-track player",
  component: MultiTrackPlayer,
  parameters: { layout: "padded" },
  args: {
    videos: multiCamVideos,
    audioTracks: [],
    duration: 2,
    position: 0.5,
    onPositionChange: () => undefined,
    aspect: 4 / 3,
  },
} satisfies Meta<typeof MultiTrackPlayer>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Multiple camera lanes (one disabled), synchronized stems, and 75% real-time backing subtraction. */
export const MultiCamWithBackingSubtraction: Story = {
  render: function Render(args) {
    const audioTracks = useMultiCamAudio();
    return <StatefulPlayer {...args} videos={multiCamVideos} audioTracks={audioTracks} subtractAmount={0.75} />;
  },
};

/** Single camera lane: hides the camera switcher bar and backing-subtraction badge. */
export const SingleCamera: Story = {
  render: function Render(args) {
    const wav = React.useMemo(() => silentWav(2), []);
    const audioTracks = React.useMemo<MultiTrackAudioTrack[]>(
      () => [
        { id: "v0:main", label: "Main camera", src: wav, at: 0, srcStart: 0, length: 2, gainDb: 0 },
        { id: "v0:speech", label: "Voice S1", src: wav, at: 0, srcStart: 0, length: 2, gainDb: -3 },
      ],
      [wav],
    );
    return (
      <StatefulPlayer
        {...args}
        videos={[
          {
            id: 0,
            label: "Main camera",
            clips: [{ id: "v0", src: bSrc, at: 0, srcStart: 0, length: 2 }],
          },
        ]}
        audioTracks={audioTracks}
        position={0.4}
      />
    );
  },
};

/** Playhead in a gap with no enabled video and all audio tracks muted. */
export const EmptyMutedGap: Story = {
  render: (args) => (
    <StatefulPlayer
      {...args}
      videos={[
        {
          id: 0,
          label: "Wide camera",
          clips: [{ id: "v0", src: aSrc, at: 0, srcStart: 0, length: 2 }],
        },
      ]}
      audioTracks={[]}
      duration={6}
      position={4}
      aspect={16 / 9}
      mutedLabel="Muted (enable an audio track or stem below)"
    />
  ),
};
