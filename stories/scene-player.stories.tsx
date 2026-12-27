import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScenePlayer } from "../src/interactive";
import havok from "@babylonjs/havok/lib/esm/HavokPhysics.wasm?url";
import bicycle from "./fixtures/models/ride-bicycle.glb?url";
import chest from "./fixtures/models/play-chest.glb?url";
import crate from "./fixtures/models/play-crate.glb?url";
import barrow from "./fixtures/models/play-wheelbarrow.glb?url";
import box from "./fixtures/models/tap-box.glb?url";

const meta = {
  title: "Data/ScenePlayer",
  component: ScenePlayer,
  tags: ["visual-webgpu"],
} satisfies Meta<typeof ScenePlayer>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A scene that does something when tapped: the box hops, and stops at the next tap. */
export const Tappable: Story = { args: { src: box, label: "Box", className: "max-w-xl" } };

/** A file with bodies, joints and a vehicle record is ridden live in Havok: hold the buttons, or W, A, S and D. */
export const Bicycle: Story = {
  args: {
    src: bicycle,
    label: "Bicycle",
    havokUrl: havok,
    camera: { yaw: 35, pitch: -18, distance: 4 },
    className: "max-w-xl",
  },
};

const played = {
  havokUrl: havok,
  physics: true,
  camera: { yaw: -125, pitch: -20, distance: 4 },
  className: "max-w-xl",
};

/** With `physics`, any file with a weight is dragged, thrown and tossed. */
export const Play: Story = { args: { src: crate, label: "Crate", ...played } };

/** Each joint gets a control from what it lets move: here three drawers to pull and push. */
export const PlayJoints: Story = { args: { src: chest, label: "Chest of drawers", ...played } };

/** Wheels on the floor mean it can be pushed: hold the buttons, or W, A, S and D. */
export const Pushed: Story = { args: { src: barrow, label: "Wheelbarrow", ...played } };

/** A file that is not there. */
export const Missing: Story = { args: { src: "no-such-scene.glb", label: "Box", className: "max-w-xl" } };
