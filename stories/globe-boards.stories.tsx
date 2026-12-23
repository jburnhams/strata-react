import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { DaylightModel, type LongerDay } from "../src/components/daylight-model";
import { Globe, type GlobePlace } from "../src/components/globe";
import { SoundMix, type MixSetting } from "../src/components/sound-mix";

const meta = { title: "Data/GlobeBoards", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Sail() {
  const [at, setAt] = React.useState<GlobePlace>([-20, 75]);
  return (
    <Globe
      label="Sail to the Indian Ocean"
      start={{ lat: 0, lon: 60 }}
      markers={[{ id: "ship", label: "Ship", at }]}
      onPlace={setAt}
    />
  );
}
/** Sail to an ocean. */
export const GlobeSail: Story = { tags: ["visual-phone"], render: () => <Sail /> };

function Voyage({ lat, lon }: { lat: number; lon: number }) {
  const [route, setRoute] = React.useState<GlobePlace[]>([
    [-15, -85],
    [-40, -80],
    [-57, -67],
    [-45, -35],
    [-36, 10],
  ]);
  return (
    <Globe
      label="Find the missing sea log"
      start={{ lat, lon }}
      route={route}
      onRouteChange={setRoute}
      waypoints={[
        [-15, -85],
        [-57, -67],
        [-38, 10],
      ]}
    />
  );
}
/** A voyage round Cape Horn. */
export const GlobeVoyage: Story = { render: () => <Voyage lat={-35} lon={-45} /> };
/** The bottom of the world, where the rim is busiest. */
export const GlobeSouthPole: Story = { render: () => <Voyage lat={-80} lon={0} /> };
/** The top of the world. */
export const GlobeNorthPole: Story = { render: () => <Voyage lat={80} lon={0} /> };

function Days({ start, hours }: { start: number; hours?: { north: number; south: number } }) {
  const [position, setPosition] = React.useState(start);
  const [said, setSaid] = React.useState<Record<number, LongerDay>>({});
  return (
    <DaylightModel
      label="Days round the year"
      position={position}
      onPositionChange={setPosition}
      predictions={said}
      onPredict={(p, v) => setSaid((s) => ({ ...s, [p]: v }))}
      hours={hours}
    />
  );
}
/** The north leaning to the lamp. */
export const DaylightAtA: Story = { render: () => <Days start={90} hours={{ north: 15.6, south: 8.4 }} /> };
/** Behind the lamp. */
export const DaylightBehind: Story = { render: () => <Days start={180} /> };
/** In front of the lamp. */
export const DaylightInFront: Story = { render: () => <Days start={0} /> };

function Mix({ muted }: { muted?: boolean }) {
  const [value, setValue] = React.useState<MixSetting>({ tempo: 100, volume: 0.5 });
  return (
    <SoundMix
      label="Make yours sound like the clip"
      clip={{ tempo: 160, volume: 0.2 }}
      value={value}
      onChange={setValue}
      muted={muted}
    />
  );
}
/** Matching a clip. */
export const SoundMatch: Story = { render: () => <Mix /> };
/** With sound off, the tunes are drawn. */
export const SoundDrawn: Story = { render: () => <Mix muted /> };
