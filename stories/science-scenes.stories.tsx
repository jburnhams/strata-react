import type { Meta, StoryObj } from "@storybook/react-vite";
import { DotGrid, Magnets, PlantGrowth, SunShadow } from "../src/index";

const meta: Meta = { title: "Components/ScienceScenes", parameters: { layout: "padded" } };
export default meta;

/** A low sun: a long shadow on the far side. */
export const LowSun: StoryObj = { render: () => <SunShadow elevation={25} side="left" ran /> };
/** Before the run: only the sun. */
export const SunFirst: StoryObj = { render: () => <SunShadow elevation={60} side="right" ran={false} /> };

/** After the run: the nail sticks, the coin does not. */
export const MagnetResult: StoryObj = {
  render: () => (
    <Magnets
      ran
      items={[
        { key: "nail", label: "Nail", attracted: true, draw: "N" },
        { key: "coin", label: "Plastic coin", attracted: false, draw: "C" },
        { key: "clip", label: "Paper clip", attracted: true, draw: "P" },
      ]}
    />
  ),
};

/** Plenty of water and light: it thrives. */
export const Thrives: StoryObj = { render: () => <PlantGrowth water={2} light={2} outcome="thrives" ran /> };
/** Water but no light: small and weak. */
export const Weak: StoryObj = { render: () => <PlantGrowth water={2} light={0} outcome="weak" ran /> };

/** Two corners made of a triangle, with the shape to copy beside it. */
export const DotCopy: StoryObj = {
  render: () => (
    <DotGrid
      label="Copy the shape"
      columns={5}
      rows={5}
      points={[
        [0, 0],
        [3, 0],
      ]}
      target={[
        [1, 1],
        [4, 1],
        [1, 4],
      ]}
      onChange={() => {}}
    />
  ),
};
