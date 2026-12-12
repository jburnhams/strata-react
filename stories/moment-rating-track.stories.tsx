import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { MomentRatingTrack, type CutRange, type MomentRatingTrackProps, type RatingPoint } from "../src";

const multiCuts: CutRange[] = [
  { start: 0, end: 25 },
  { start: 25, end: 42 },
  { start: 42, end: 75 },
  { start: 75, end: 100 },
];

const sampleRatings: RatingPoint[] = [
  { id: 1, at: 6, rating: 2 },
  { id: 2, at: 18, rating: 4 },
  // Cut [25, 42) intentionally has no ratings to show cut isolation
  { id: 3, at: 50, rating: 5 },
  { id: 4, at: 64, rating: 3 },
  { id: 5, at: 86, rating: 4 },
];

function StatefulTrack(props: MomentRatingTrackProps) {
  const [ratings, setRatings] = React.useState<RatingPoint[]>([...props.ratings]);
  const [time, setTime] = React.useState(props.time);
  const nextId = React.useRef(100);

  return (
    <MomentRatingTrack
      {...props}
      time={time}
      ratings={ratings}
      onSeek={setTime}
      onAdd={(at, rating) => {
        const id = nextId.current++;
        setRatings((prev) => [...prev, { id, at, rating }]);
      }}
      onUpdate={(id, rating) => {
        setRatings((prev) => prev.map((r) => (r.id === id ? { ...r, rating } : r)));
        return { id };
      }}
      onDelete={(id) => {
        setRatings((prev) => prev.filter((r) => r.id !== id));
      }}
    />
  );
}

const meta = {
  title: "Actions/MomentRatingTrack",
  component: MomentRatingTrack,
  parameters: { layout: "padded" },
  args: {
    duration: 100,
    time: 12,
    cuts: multiCuts,
    ratings: sampleRatings,
    onAdd: () => undefined,
    onUpdate: () => undefined,
    onDelete: () => undefined,
    onSeek: () => undefined,
    shortcuts: false,
  },
} satisfies Meta<typeof MomentRatingTrack>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Empty track with no ratings recorded yet. */
export const Empty: Story = {
  render: (args) => <StatefulTrack {...args} cuts={[{ start: 0, end: 100 }]} ratings={[]} time={20} />,
};

/** Multi-cut timeline with an unrated middle cut (dashed boundaries, no line bleeding across cuts). */
export const PopulatedWithCutGaps: Story = {
  render: (args) => <StatefulTrack {...args} time={12} />,
};

/** A selected rating dot showing its timestamp, active score button, and Delete control. */
export const SelectedDot: Story = {
  render: (args) => <StatefulTrack {...args} time={18} defaultSelectedId={2} />,
};

/** Inline alert message shown when saving or loading ratings fails. */
export const ErrorState: Story = {
  render: (args) => (
    <StatefulTrack {...args} time={56} error="Could not save rating. Check your connection and try again." />
  ),
};
