import type { Meta, StoryObj } from "@storybook/react-vite";
import { Balance, COINS, FACINGS, FillLevel, LengthBar, Money, NOTES, Solid, SOLID_SHAPES, TurnArrow } from "../src";

// The pictures of Year 1 measures, money and shapes (Flashtap, 2026-11-30): coins and notes, 3-D shapes, glasses
// filled to a level, a balance, lengths on a shared frame, and turns.

const meta = {
  title: "Data/Measures",
  component: Money,
  parameters: { layout: "padded" },
  args: { pence: 20, className: "w-32" },
} satisfies Meta<typeof Money>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Every coin filling its box, then to scale beside the £2, then the notes. */
export const Coins: Story = {
  render: () => (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-3">
        {COINS.map((p) => (
          <Money key={p} pence={p} className="w-20" />
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {COINS.map((p) => (
          <Money key={p} pence={p} toScale className="w-20" />
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        {NOTES.map((p) => (
          <Money key={p} pence={p} className="w-40" />
        ))}
      </div>
    </div>
  ),
  tags: ["visual-wide"],
};

/** Every 3-D shape. */
export const Solids: Story = {
  render: () => (
    <div className="flex flex-wrap gap-4">
      {SOLID_SHAPES.map((s) => (
        <Solid key={s} shape={s} className="w-28" />
      ))}
    </div>
  ),
  tags: ["visual-wide"],
};

/** Empty, a quarter, half, three quarters and full. */
export const Glasses: Story = {
  render: () => (
    <div className="flex flex-wrap gap-4">
      {[0, 0.25, 0.5, 0.75, 1].map((l) => (
        <FillLevel key={l} level={l} className="w-28" />
      ))}
    </div>
  ),
};

/** Heavier on the left, on the right, and the same (words here: a story is drawn without an emoji face). */
export const Balances: Story = {
  render: () => (
    <div className="flex flex-wrap gap-4">
      <Balance left="rock" right="leaf" down="left" className="w-40" />
      <Balance left="cup" right="jug" down="right" className="w-40" />
      <Balance left="1" right="1" down="level" className="w-40" />
    </div>
  ),
};

/** Ribbons, pencils and cubes along, then towers stood up, on the same ten-cube frame. */
export const Lengths: Story = {
  render: () => (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {(["ribbon", "pencil", "cubes"] as const).flatMap((look) =>
          [3, 7].map((n) => <LengthBar key={`${look}${n}`} look={look} length={n} className="w-32" />),
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {[2, 5, 9].map((n) => (
          <LengthBar key={n} look="cubes" upright length={n} className="w-32" />
        ))}
        <LengthBar look="pencil" upright length={8} className="w-32" />
      </div>
    </div>
  ),
  tags: ["visual-wide"],
};

/** Each way an arrow points, then the turns: a quarter each way, a half, three quarters and a whole. */
export const Turns: Story = {
  render: () => (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {FACINGS.map((f) => (
          <TurnArrow key={f} facing={f} className="w-24" />
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <TurnArrow facing="up" turn={{ quarters: 1, clockwise: true }} className="w-24" />
        <TurnArrow facing="up" turn={{ quarters: 1, clockwise: false }} className="w-24" />
        <TurnArrow facing="right" turn={{ quarters: 2, clockwise: true }} className="w-24" />
        <TurnArrow facing="down" turn={{ quarters: 3, clockwise: true }} className="w-24" />
        <TurnArrow facing="left" turn={{ quarters: 4, clockwise: false }} className="w-24" />
      </div>
    </div>
  ),
  tags: ["visual-wide"],
};
