import type { Meta, StoryObj } from "@storybook/react-vite";
import { MediaNextGrid } from "../src/components/media-next";
import type { MediaNext } from "../src";
import { frameAt } from "./fixtures/frames";

// The grid a player draws over a video that has ended (`MediaPlayer next`): shown here at the sizes a picture has, so the choices are
// seen to fill it as a grid, not a row. A video that has ended cannot be had in a screenshot, so the grid is drawn in a box of the
// picture's size, as the player's stage holds it (`relative`, 16:9).

const titles = [
  "Loading the kiln",
  "Reading the cones",
  "Cooling down",
  "Glazing a celadon bowl",
  "Wedging clay",
  "Throwing a tall jug",
];
const choices = Array.from({ length: 14 }, (_, i) => ({
  id: `c${i}`,
  title: titles[i % titles.length],
  subtitle: `Kiln room · ${3 + i} min`,
  image: frameAt(i * 23),
}));
const next: MediaNext = { choices, onChoose: () => {} };

function Stage({ width, height }: { width: number; height: number }) {
  return (
    <div className="relative overflow-hidden rounded-surface bg-surface-sunken" style={{ width, height }}>
      <MediaNextGrid next={next} onAgain={() => {}} />
    </div>
  );
}

const meta = { title: "Actions/Media player next", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** A very small player (320 by 180): one choice, as a row, with its title. */
export const Tiny: Story = { render: () => <Stage width={320} height={180} /> };

/** A phone-sized picture (358 by 201): the tiles that fit, two across. */
export const Phone: Story = { tags: ["visual-phone"], render: () => <Stage width={358} height={201} /> };

/** A window-sized picture (640 by 360): two rows of three. */
export const Window: Story = { render: () => <Stage width={640} height={360} /> };

/** A wide page's player (960 by 540): a grid of three rows that fills the picture. */
export const Wide: Story = { tags: ["visual-wide"], render: () => <Stage width={960} height={540} /> };

/** Full screen on a laptop (1440 by 810): a page of choices, capped at twenty-four (these fourteen all fit). */
export const FullScreen: Story = { tags: ["visual-wide"], render: () => <Stage width={1440} height={810} /> };
