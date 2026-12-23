import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { BranchingKey, type KeyNode } from "../src/components/branching-key";
import { CircuitBench, type CircuitPart, type CircuitWire } from "../src/components/circuit-bench";
import { FoodWeb, type FoodArrow } from "../src/components/food-web";
import {
  ParticleChange,
  ParticleModel,
  type ParticleSetting,
  type ParticleSettings,
} from "../src/components/particle-model";

const meta = { title: "Data/ScienceBoards", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const parts: CircuitPart[] = [
  { id: "c", kind: "cell", label: "Cell", x: 0.5, y: 0.18 },
  { id: "s", kind: "switch", label: "Switch", x: 0.22, y: 0.7 },
  { id: "l", kind: "lamp", label: "Lamp", x: 0.78, y: 0.7 },
];
const loop: CircuitWire[] = [
  ["c.a", "s.a"],
  ["s.b", "l.a"],
  ["l.b", "c.b"],
];

function Bench({ start, lit, short }: { start: CircuitWire[]; lit?: boolean; short?: boolean }) {
  const [wires, setWires] = React.useState(start);
  const [closed, setClosed] = React.useState<string[]>(lit ? ["s"] : []);
  return (
    <div className="max-w-xl">
      <CircuitBench
        label="Make the lamp light"
        parts={parts}
        wires={wires}
        onWiresChange={setWires}
        closed={closed}
        onToggle={(id) => setClosed((c) => (c.includes(id) ? [] : [id]))}
        lit={lit === undefined ? undefined : lit ? ["l"] : []}
        short={short}
      />
    </div>
  );
}

/** A gap to close. */
export const CircuitGap: Story = { render: () => <Bench start={loop.slice(0, 2)} /> };
/** Switched on, lamp lit. */
export const CircuitLit: Story = { tags: ["visual-phone"], render: () => <Bench start={loop} lit /> };
/** A wire across the cell. */
export const CircuitShort: Story = { render: () => <Bench start={[...loop, ["c.a", "c.b"]]} lit={false} short /> };

const living = [
  { id: "grass", label: "Grass", x: 0.15, y: 0.82 },
  { id: "rabbit", label: "Rabbit", x: 0.3, y: 0.45 },
  { id: "mouse", label: "Mouse", x: 0.7, y: 0.55 },
  { id: "fox", label: "Fox", x: 0.45, y: 0.14 },
  { id: "owl", label: "Owl", x: 0.85, y: 0.18 },
];

function Web({ start, effects }: { start: FoodArrow[]; effects?: boolean }) {
  const [arrows, setArrows] = React.useState(start);
  return (
    <div className="max-w-xl">
      <FoodWeb
        label="Who eats what?"
        organisms={living}
        arrows={arrows}
        onArrowsChange={effects ? undefined : setArrows}
        changed={effects ? { id: "grass", change: "fewer" } : undefined}
        effects={effects ? { rabbit: "fewer", mouse: "fewer", fox: "fewer", owl: "same" } : undefined}
        wrong={start.filter(([a]) => a === "fox")}
      />
    </div>
  );
}

/** Arrows being drawn, one the wrong way round. */
export const FoodWebDrawing: Story = {
  tags: ["visual-phone"],
  render: () => (
    <Web
      start={[
        ["grass", "rabbit"],
        ["fox", "mouse"],
      ]}
    />
  ),
};
/** What a drop in grass does. */
export const FoodWebEffects: Story = {
  render: () => (
    <Web
      effects
      start={[
        ["grass", "rabbit"],
        ["grass", "mouse"],
        ["rabbit", "fox"],
        ["mouse", "owl"],
      ]}
    />
  ),
};

function Key({ start, follow }: { start: KeyNode; follow?: boolean }) {
  const [value, setValue] = React.useState(start);
  return (
    <div className="max-w-xl">
      <BranchingKey
        label="Sort the garden finds"
        features={[
          { id: "legs", question: "Has it got legs?" },
          { id: "wings", question: "Has it got wings?" },
        ]}
        names={[
          { id: "bee", label: "Bee" },
          { id: "ant", label: "Ant" },
          { id: "worm", label: "Worm" },
        ]}
        specimens={[
          { id: "bee", label: "Bee" },
          { id: "ant", label: "Ant" },
          { id: "worm", label: "Worm" },
        ]}
        value={value}
        onChange={setValue}
        follow={follow ? { specimen: "ant", path: [true, false] } : undefined}
      />
    </div>
  );
}

/** Nothing asked yet. */
export const KeyEmpty: Story = { render: () => <Key start={{ name: "" }} /> };
/** A finished key with one card's route. */
export const KeyFollowed: Story = {
  tags: ["visual-phone"],
  render: () => (
    <Key
      follow
      start={{ ask: "legs", yes: { ask: "wings", yes: { name: "bee" }, no: { name: "ant" } }, no: { name: "worm" } }}
    />
  ),
};

function Model({ start }: { start: ParticleSettings }) {
  const [value, setValue] = React.useState(start);
  return <ParticleModel label="Show the particles" value={value} onChange={setValue} />;
}

/** As a solid. */
export const ParticlesSolid: Story = {
  render: () => <Model start={{ spacing: "close", arrangement: "pattern", motion: "vibrate" }} />,
};
/** As a gas. */
export const ParticlesGas: Story = {
  tags: ["visual-phone"],
  render: () => <Model start={{ spacing: "apart", arrangement: "jumbled", motion: "fly" }} />,
};
function Change() {
  const [value, setValue] = React.useState<ParticleSetting[]>(["motion"]);
  return <ParticleChange label="What changes when ice melts?" value={value} onChange={setValue} />;
}

/** Predicting a change. */
export const ParticlesChange: Story = {
  render: () => <Change />,
};
