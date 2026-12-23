import type { Meta, StoryObj } from "@storybook/react-vite";
import { BasketAdditionsBoard, type BasketStimulus } from "../src/components/basket-additions";
import { ChanceListsBoard, type ChanceListsResponse, type ChanceListsStimulus } from "../src/components/chance-lists";
import { EquationFromPictureBoard } from "../src/components/equation-from-picture";
import { HeardCountBoard, type HeardCountStimulus } from "../src/components/heard-count";
import { MarkCorrectBoard, type MarkCorrectResponse, type MarkCorrectStimulus } from "../src/components/mark-correct";
import { NumberCrosswordBoard, type CrosswordStimulus } from "../src/components/number-crossword";
import { OwnSortBoard, type OwnSortStimulus } from "../src/components/own-sort";
import { PenCanvasBoard, type PenCanvasStimulus } from "../src/components/pen-canvas";
import { ProductPuzzlesBoard, type ProductPuzzleStimulus } from "../src/components/product-puzzles";
import { RoundRouteBoard, type RoundRouteStimulus } from "../src/components/round-route";
import type { TimesResponse, TimesStimulus } from "../src/components/times-composer";
import rounds from "./fixtures/list-rounds.json";

// Tallies and lists, own-rule sorting, the small interactions, product puzzles, the times composer and ring-groups, on
// stimuli strata-python built.

const meta = { title: "Data/ListBoards", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const s = <T,>(name: keyof typeof rounds) => rounds[name].stimulus as unknown as T;
const answer = <T,>(name: keyof typeof rounds) => (rounds[name] as { answer?: unknown }).answer as T;
const go = () => {};
const chance = (name: keyof typeof rounds): Story => ({
  render: () => (
    <ChanceListsBoard stimulus={s<ChanceListsStimulus>(name)} value={answer<ChanceListsResponse>(name)} onSubmit={go} />
  ),
});

export const Tally: Story = chance("tally");
export const Coin: Story = chance("coin");
export const Die: Story = chance("die");
export const Marbles: Story = chance("marbles");
export const Stairs: Story = chance("sequence");
export const Orders: Story = chance("order");
export const Pairs: Story = chance("pairs");
export const Columns: Story = chance("columns");
export const SortNumbers: Story = {
  render: () => <OwnSortBoard stimulus={s<OwnSortStimulus>("sort_numbers")} onSubmit={go} />,
};
export const SortShapesRight: Story = {
  render: () => (
    <OwnSortBoard
      stimulus={s<OwnSortStimulus>("sort_shapes")}
      value={answer("sort_shapes")}
      verdict={{ correct: true, score: 1 }}
    />
  ),
};
export const Heard: Story = {
  render: () => <HeardCountBoard stimulus={s<HeardCountStimulus>("heard")} onSubmit={go} />,
};
export const Mark: Story = {
  render: () => (
    <MarkCorrectBoard
      stimulus={s<MarkCorrectStimulus>("mark")}
      value={answer<MarkCorrectResponse>("mark")}
      onSubmit={go}
    />
  ),
};
export const Basket: Story = {
  render: () => <BasketAdditionsBoard stimulus={s<BasketStimulus>("basket")} value={answer("basket")} onSubmit={go} />,
};
export const Crossword: Story = {
  render: () => (
    <NumberCrosswordBoard stimulus={s<CrosswordStimulus>("crossword")} value={answer("crossword")} onSubmit={go} />
  ),
};
export const Route: Story = {
  render: () => <RoundRouteBoard stimulus={s<RoundRouteStimulus>("route")} value={answer("route")} onSubmit={go} />,
};
const puzzle = (name: keyof typeof rounds): Story => ({
  render: () => <ProductPuzzlesBoard stimulus={s<ProductPuzzleStimulus>(name)} value={answer(name)} onSubmit={go} />,
});
export const Pyramid: Story = puzzle("pyramid");
export const SeveralNumbers: Story = puzzle("several");
export const Shapes: Story = puzzle("shapes");
export const Lattice: Story = puzzle("lattice");
const times = (name: keyof typeof rounds): Story => ({
  render: () => (
    <EquationFromPictureBoard stimulus={s<TimesStimulus>(name)} value={answer<TimesResponse>(name)} onSubmit={go} />
  ),
});
export const TimesPicture: Story = times("times_picture");
export const TimesSigns: Story = times("times_signs");
export const TimesRule: Story = times("times_rule");
export const TimesTable: Story = times("times_table");
export const TimesColour: Story = times("times_colour");
export const RingGroups: Story = {
  render: () => <PenCanvasBoard stimulus={s<PenCanvasStimulus>("ring")} onSubmit={go} />,
};
export const ExchangeCoins: Story = {
  render: () => (
    <PenCanvasBoard
      stimulus={s<PenCanvasStimulus>("exchange")}
      value={{
        kind: "canvas",
        version: 1,
        submittedAt: 0,
        events: [{ seq: 1, t: 0, type: "stamp", id: "s1", kind: "2p", at: [500, 250] }],
      }}
      onSubmit={go}
    />
  ),
};
