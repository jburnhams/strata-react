import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bird, Cat, HardHat } from "lucide-react";
import { SceneStage, type StageEntity, type StageEvent } from "../src";

// A picture that acts out a story's events as it is read (Flashtap's story rounds). The state after a sentence is drawn here, with no motion.

const icon = (I: typeof Cat) => <I aria-hidden className="size-full" strokeWidth={1.5} />;
const entities: StageEntity[] = [
  { id: "hat", label: "the hat", picture: icon(HardHat), at: { x: 0.25, y: 0.62 } },
  { id: "frog", label: "the frog", picture: icon(Bird), at: { x: 0.25, y: 0.62 }, hidden: true, place: true },
  { id: "cat", label: "the cat", picture: icon(Cat), at: { x: 0.8, y: 0.62 } },
];
const events: StageEvent[] = [
  { entity: "hat", action: "jump", sentenceId: "s1" },
  { entity: "frog", action: "appear", target: { x: 0.32, y: 0.55 }, sentenceId: "s2" },
  { entity: "frog", action: "moveTo", target: { x: 0.65, y: 0.62 }, sentenceId: "s3" },
  { entity: "cat", action: "tuck", sentenceId: "s3" },
];

function Stage({ sentenceId }: { sentenceId: string | null }) {
  return (
    <SceneStage
      label="The frog's morning"
      entities={entities}
      events={events}
      sentenceId={sentenceId}
      className="max-w-xl"
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full">
        <rect x={0} y={78} width={100} height={22} className="fill-muted" />
      </svg>
    </SceneStage>
  );
}

const meta = { title: "Data/SceneStage", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Before anything: the frog is a dotted place. */
export const Before: Story = { render: () => <Stage sentenceId={null} /> };

/** After the second sentence: the frog has appeared. */
export const FrogOut: Story = { render: () => <Stage sentenceId="s2" /> };

/** After the last: the frog has moved on and the cat has tucked in. */
export const End: Story = { render: () => <Stage sentenceId="s3" /> };
