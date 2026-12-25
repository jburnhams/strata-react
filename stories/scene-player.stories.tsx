import type { Meta, StoryObj } from "@storybook/react-vite";
import { ScenePlayer } from "../src/interactive";
import box from "./fixtures/models/tap-box.glb?url";

const meta = { title: "Data/ScenePlayer", component: ScenePlayer } satisfies Meta<typeof ScenePlayer>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A scene that does something when tapped: the box hops, and stops at the next tap. */
export const Tappable: Story = { args: { src: box, label: "Box", className: "max-w-xl" } };

/** A file that is not there. */
export const Missing: Story = { args: { src: "no-such-scene.glb", label: "Box", className: "max-w-xl" } };
