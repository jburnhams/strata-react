import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ArrangePiecesBoard,
  type ArrangePiecesResponse,
  type ArrangePiecesStimulus,
} from "../src/components/arrange-pieces-board";
import { DrawCutBoard, type DrawCutStimulus } from "../src/components/draw-cut-board";
import type { GeoResponse } from "../src/components/geo-sheet";
import { MirrorFoldBoard, type MirrorFoldStimulus } from "../src/components/mirror-fold";
import { RulerBoard, type RulerStimulus } from "../src/components/ruler-board";
import { SymmetryBoard, type SymmetryStimulus } from "../src/components/symmetry-board";
import rounds from "./fixtures/geo-rounds.json";

// Ruler, draw-and-cut, arrange-pieces and symmetry rounds built by strata-python, with its own right answers.

const meta = { title: "Data/GeoBoards", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

type Name = keyof typeof rounds;
const stimulus = <T,>(name: Name) => rounds[name].stimulus as unknown as T;
const answer = <T,>(name: Name) => rounds[name].answer as unknown as T;
const check = () => {};

const ruler = (name: Name, answered = true): Story => ({
  render: () => (
    <RulerBoard
      stimulus={stimulus<RulerStimulus>(name)}
      value={answered ? answer<GeoResponse>(name) : undefined}
      onSubmit={check}
    />
  ),
});
const drawCut = (name: Name): Story => ({
  render: () => (
    <DrawCutBoard stimulus={stimulus<DrawCutStimulus>(name)} value={answer<GeoResponse>(name)} onSubmit={check} />
  ),
});
const arrange = (name: Name, answered = true): Story => ({
  render: () => (
    <ArrangePiecesBoard
      stimulus={stimulus<ArrangePiecesStimulus>(name)}
      value={answered ? answer<ArrangePiecesResponse>(name) : undefined}
      onSubmit={check}
    />
  ),
});
const symmetry = (name: Name, answered = true): Story => ({
  render: () => (
    <SymmetryBoard
      stimulus={stimulus<SymmetryStimulus>(name)}
      value={answered ? answer<GeoResponse>(name) : undefined}
      onSubmit={check}
    />
  ),
});

export const RulerEstimate: Story = ruler("ruler_estimate", false);
export const RulerMeasure: Story = ruler("ruler_estimate");
export const RulerPerimeter: Story = ruler("ruler_perimeter");
export const RulerDraw: Story = ruler("ruler_draw");
export const RulerInk: Story = ruler("ruler_ink");
export const RulerPlace: Story = ruler("ruler_place");
export const Shape: Story = drawCut("draw_cut_shape");
export const Cut: Story = drawCut("draw_cut_cut");
export const CutSquare: Story = drawCut("draw_cut_square");
export const CutRibbon: Story = drawCut("draw_cut_ribbon");
export const Edges: Story = drawCut("draw_cut_edges");
export const CutRight: Story = {
  render: () => (
    <DrawCutBoard
      stimulus={stimulus<DrawCutStimulus>("draw_cut_cut")}
      value={answer<GeoResponse>("draw_cut_cut")}
      verdict={{ correct: true, score: 1 }}
    />
  ),
};
export const Join: Story = arrange("arrange_join");
export const Outline: Story = arrange("arrange_outline", false);
export const Rabbits: Story = arrange("arrange_match");
export const Tiles: Story = arrange("arrange_tile");
export const Axes: Story = symmetry("mirror_axes");
export const AxesMissed: Story = {
  render: () => (
    <SymmetryBoard
      stimulus={stimulus<SymmetryStimulus>("mirror_axes")}
      verdict={{ correct: false, score: 0, feedback: "Is there another way to fold it?", highlight: ["a"] }}
    />
  ),
};
export const Design: Story = symmetry("mirror_design");
export const MirrorPiece: Story = symmetry("mirror_piece");
export const Colour: Story = {
  render: () => <MirrorFoldBoard stimulus={stimulus<MirrorFoldStimulus>("mirror_colour")} onSubmit={check} />,
};
