import type { Meta, StoryObj } from "@storybook/react-vite";
import { CoinModelBoard, type CoinModelStimulus } from "../src/components/coin-model";
import { ManipulativesBoard } from "../src/components/manipulatives";
import { PartWholeBoard } from "../src/components/part-whole";
import { PatternContinueBoard } from "../src/components/pattern-continue";
import { PictureScene } from "../src/components/picture-scene";

// Feedback and the later states of the MEP component boards. The animations settle at once in screenshots (reduced
// motion), so these show where each one ends.

const meta = { title: "Exercises/MEP feedback", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const coins: CoinModelStimulus = {
  kind: "coin_model",
  task: "group",
  instruction: "Make groups of coins that are worth 7p each.",
  min_groups: 2,
  coins: [
    { id: "a", p: 5 },
    { id: "b", p: 2 },
    { id: "c", p: 1 },
    { id: "d", p: 2 },
  ],
};

/** A wrong group, counted on from the biggest coin. */
export const CoinsCountedOn: Story = {
  render: () => (
    <CoinModelBoard
      stimulus={coins}
      value={{ groups: [["b", "a", "c"], [], []] }}
      verdict={{
        correct: false,
        score: 0,
        item_statuses: ["wrong"],
        item_messages: ["This group makes 8p, we need 7p"],
      }}
    />
  ),
};

/** Coins dragged onto rows from a supply. */
export const CoinsToAdd: Story = {
  render: () => (
    <CoinModelBoard
      stimulus={{
        kind: "coin_model",
        task: "add",
        instruction: "Add coins to make each row up to its amount.",
        addable: [1, 2],
        rows: [{ id: "r1", coins: [{ id: "a", p: 5 }], target: 8 }],
      }}
    />
  ),
};

/** Purses to total and join. */
export const PursesToJoin: Story = {
  render: () => (
    <CoinModelBoard
      stimulus={{
        kind: "coin_model",
        task: "pair",
        instruction: "Write each total, then join two that make 10p.",
        holders: [
          { id: "h1", coins: [{ id: "a", p: 5 }] },
          { id: "h2", coins: [{ id: "b", p: 5 }] },
        ],
      }}
      value={{ totals: { h1: 5 }, pairs: [["h1", "h2"]] }}
    />
  ),
};

/** Eggs to colour, mirrored in a strip of dots, after a check that points at the box. */
export const ColouringAndDotStrip: Story = {
  render: () => (
    <ManipulativesBoard
      stimulus={{
        kind: "manipulatives",
        items: [
          { kind: "egg", supply: 0 },
          { kind: "egg-red", colour: "red" },
          { kind: "egg-blue", colour: "blue" },
        ],
        zones: [{ id: "z", label: "Eggs", preset: { egg: 7 }, paint: ["egg-red", "egg-blue"], dot_strip: true }],
      }}
      defaultValue={{ zones: { z: { egg: 4, "egg-red": 2, "egg-blue": 1 } }, sticks: [], inputs: {}, events: [] }}
      verdict={{ correct: false, zones: { z: "wrong" }, rules: [{ passed: false, message: "Colour every egg." }] }}
    />
  ),
};

/** Strips joined under their whole. */
export const Strips: Story = {
  render: () => (
    <PartWholeBoard
      stimulus={{
        kind: "part_whole",
        mode: "equal-strips",
        instruction: "Cut each strip into equal parts.",
        allow_impossible: false,
        rows: [
          { whole: 10, parts: [null, null] },
          { whole: 10, parts: [null, null, null, null, null] },
        ],
      }}
    />
  ),
};

/** Named parts, an open column, and the parts as two colours after a check. */
export const NamedAndOpenParts: Story = {
  render: () => (
    <PartWholeBoard
      stimulus={{
        kind: "part_whole",
        mode: "share",
        instruction: "Split the numbers.",
        allow_impossible: false,
        rows: [
          { whole: 8, parts: [null, null], names: ["Ann", "Ben"] },
          { whole: null, parts: [null, null] },
        ],
      }}
      value={{
        rows: [
          [5, 2],
          [3, 4, 7],
        ],
      }}
      verdict={{
        correct: false,
        score: 0.5,
        item_statuses: ["wrong", "correct"],
        item_messages: ["5 and 2 make 7, we need 8"],
      }}
    />
  ),
};

const rows = [{ shown: [{ token: "line" }, { token: "dot" }, { token: "line" }, { token: "dot" }], ask: 2 }];

/** A grid of cells to draw in, after a check: an arrow at the wrong slot and the unit said again. */
export const PatternPointedAt: Story = {
  render: () => (
    <PatternContinueBoard
      stimulus={{
        kind: "pattern_continue",
        mode: "strokes",
        input: "pen",
        instruction: "Carry on the pattern.",
        rows,
        bank: [{ token: "line" }, { token: "dot" }],
      }}
      value={{ rows: [["line", "line"]] }}
      verdict={{ correct: false, score: 0.5, item_statuses: [undefined, "wrong"] }}
    />
  ),
};

/** Objects and counted things. */
export const PatternOfObjects: Story = {
  render: () => (
    <PatternContinueBoard
      stimulus={{
        kind: "pattern_continue",
        mode: "objects",
        input: "choose",
        instruction: "Carry on the pattern.",
        rows: [{ shown: [{ token: "apple" }, { token: "dot", count: 3 }, { token: "apple" }], ask: 2 }],
        bank: [{ token: "apple" }, { token: "dot", count: 3 }],
      }}
    />
  ),
};

/** Feedback asked of a picture: things ringed, and numbered as a person counts along. */
export const CountedAlong: Story = {
  render: () => (
    <PictureScene
      scene={[{ kind: "duck", items: 4 }]}
      alt="Ducks"
      highlight={["g1-duck-4"]}
      numbered={["g1-duck-1", "g1-duck-2", "g1-duck-3"]}
    />
  ),
};
