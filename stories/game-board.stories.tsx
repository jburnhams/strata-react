import type { Meta, StoryObj } from "@storybook/react-vite";
import { GameBoard, GameEngineBoard } from "../src/components/game-board";
import { gameViews } from "./fixtures/game-views";

// Dot-card and dice games, drawn from views the Python engine made.

const meta = { title: "Data/GameBoard", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const act = () => undefined;

/** A ring track with a throw made. */
export const Turtles: Story = { render: () => <GameBoard view={gameViews.turtles} onAction={act} /> };
/** Circles to fill, one row a player. */
export const Hedgehog: Story = { render: () => <GameBoard view={gameViews.hedgehog} onAction={act} /> };
/** Snails with places for counters. */
export const Snails: Story = { render: () => <GameBoard view={gameViews.snails} onAction={act} /> };
/** A square board, on a phone. */
export const Grid: Story = { tags: ["visual-phone"], render: () => <GameBoard view={gameViews.grid} onAction={act} /> };
/** Baskets of raspberries. */
export const Baskets: Story = { render: () => <GameBoard view={gameViews.baskets} onAction={act} /> };
/** The game is over. */
export const Finished: Story = { render: () => <GameBoard view={gameViews.over} onAction={act} /> };
/** Read-only. */
export const ReadOnly: Story = { render: () => <GameBoard view={gameViews.turtles} /> };
/** The round wrapper with a marked verdict. */
export const Marked: Story = {
  render: () => (
    <GameEngineBoard
      stimulus={{
        kind: "game_engine",
        prompt: "Take a card and fill that many circles.",
        seed: 7,
        view: gameViews.over,
      }}
      verdict={{ correct: true, score: 1, feedback: "You followed every rule." }}
    />
  ),
};
