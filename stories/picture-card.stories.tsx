import type { Meta, StoryObj } from "@storybook/react-vite";
import { PictureCard } from "../src";

// One named story picture (Flashtap's story rounds). The pictures here are drawn inline as SVG, so a story needs no file.

const svg = (fill: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="${fill}"/><rect x="30" y="38" width="40" height="24" rx="6" fill="white"/></svg>`)}`;
const marks = { correct: "right", wrong: "not this one" };

const meta = {
  title: "Data/PictureCard",
  component: PictureCard,
  parameters: { layout: "padded" },
  args: { name: "hat", article: "a", src: svg("#2a6f77"), className: "w-40" },
} satisfies Meta<typeof PictureCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A picture with its name, not pressable until it does something. */
export const Default: Story = {};

/** Pressable: a press reports the spoken name ("a hat") for the app's speech. */
export const Pressable: Story = { args: { onSay: () => {} } };

/** No picture: the name, large, on a plain tile; never a broken image. */
export const NameOnly: Story = { args: { src: undefined } };

/** Still on its way: a skeleton of the same size. */
export const Loading: Story = { args: { loading: true } };

/** Chosen. */
export const Selected: Story = { args: { selected: true, onPress: () => {} } };

/** Right and wrong carry a shape (a tick, a cross) as well as a colour. */
export const RightAndWrong: Story = {
  render: (args) => (
    <div className="flex gap-4">
      <PictureCard {...args} correct marks={marks} />
      <PictureCard {...args} wrong marks={marks} />
    </div>
  ),
};
