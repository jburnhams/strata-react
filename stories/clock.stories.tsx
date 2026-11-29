import type { Meta, StoryObj } from "@storybook/react-vite";
import { Clock, CLOCK_STYLES } from "../src";

// One clock, analogue or digital, chosen by its face (Flashtap's owner: "a configurable clock component with
// variety of face options - digital vs analogue, different hands and markings, swiss railway, all the classics").

const meta = {
  title: "Data/Clock",
  component: Clock,
  parameters: { layout: "padded" },
  args: { hours: 10, minutes: 9 },
} satisfies Meta<typeof Clock>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Every face at ten past ten, the time clocks are pictured at. */
export const Faces: Story = {
  tags: ["visual-wide"],
  render: (args) => (
    <div className="grid grid-cols-5 items-center gap-6">
      {CLOCK_STYLES.map((face) => (
        <figure key={face} className="grid justify-items-center gap-2">
          <Clock {...args} face={face} className="w-36" />
          <figcaption className="type-caption text-muted-foreground">{face}</figcaption>
        </figure>
      ))}
    </div>
  ),
};

/** The same afternoon time on a railway clock and on an oven's 24-hour digits. */
export const SameTimeTwice: Story = {
  render: () => (
    <div className="flex items-center gap-8">
      <Clock face="railway" hours={15} minutes={45} className="w-40" />
      <Clock face="segments" hours={15} minutes={45} hour12={false} className="w-48" />
    </div>
  ),
};
