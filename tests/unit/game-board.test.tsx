import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { GameBoard, GameEngineBoard, type GameView } from "../../src/components/game-board";
import { renderWithStrata } from "../../src/testing";
import { gameViews } from "../../stories/fixtures/game-views";

const track: GameView = { ...gameViews.turtles, over: false, phase: "move", drawn: [3], turn: "p1" };

describe("GameBoard", () => {
  it("stamps an action with the turn it was chosen for", () => {
    const onAction = vi.fn();
    renderWithStrata(<GameBoard view={{ ...track, phase: "draw", drawn: null, turn_number: 3 }} onAction={onAction} />);
    fireEvent.click(screen.getByRole("button", { name: /throw|take a card/i }));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ type: "draw", player: track.turn, turn: 3 }));
  });

  it("asks for a card before a move", () => {
    const onAction = vi.fn();
    renderWithStrata(<GameBoard view={{ ...track, phase: "draw", drawn: null }} onAction={onAction} />);
    expect(screen.getByRole("button", { name: "I can't go" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Take a card" }));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ type: "draw" }));
  });

  it("sends any space tried, legal or not, and lights the legal ones", () => {
    const onAction = vi.fn();
    const { container } = renderWithStrata(
      <GameBoard view={{ ...track, legal: [{ piece: "p1", from: "r0", to: "r2" }] }} onAction={onAction} />,
    );
    expect(container.querySelector('[data-space="r2"]')).toHaveAttribute("data-legal", "true");
    fireEvent.click(container.querySelector('[data-space="r7"]')!);
    expect(onAction).toHaveBeenLastCalledWith(expect.objectContaining({ type: "move", to: "r7" }));
    fireEvent.click(screen.getByRole("button", { name: "I can't go" }));
    expect(onAction).toHaveBeenLastCalledWith(expect.objectContaining({ type: "pass" }));
  });

  it("names the counter moved when it was picked up", () => {
    const onAction = vi.fn();
    const { container } = renderWithStrata(<GameBoard view={track} onAction={onAction} />);
    fireEvent.click(screen.getByRole("button", { name: "Player 1 (red) counter" }));
    fireEvent.click(container.querySelector('[data-space="r2"]')!);
    expect(onAction).toHaveBeenLastCalledWith(expect.objectContaining({ type: "move", to: "r2", piece: "p1" }));
  });

  it("does nothing on the computer's turn, when over, or read-only", () => {
    const { unmount } = renderWithStrata(<GameBoard view={{ ...track, turn: "p2" }} onAction={vi.fn()} />);
    expect(screen.getByRole("button", { name: "I can't go" })).toBeDisabled();
    unmount();
    renderWithStrata(<GameBoard view={gameViews.over} onAction={vi.fn()} />);
    expect(screen.getByText(/won\. Well played|Game over/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Take a card" })).toBeDisabled();
  });

  it("draws every kind of board", () => {
    for (const view of Object.values(gameViews)) {
      const { container, unmount } = renderWithStrata(<GameBoard view={view} />);
      expect(container.querySelectorAll("[data-space]")).toHaveLength(view.spaces.length);
      unmount();
    }
  });
});

describe("GameEngineBoard", () => {
  const stimulus = { kind: "game_engine" as const, prompt: "Play.", seed: 5, view: { ...track, events: [] } };

  it("reports the log when the view changes, and submits only at the end", () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const { rerender } = renderWithStrata(
      <GameEngineBoard stimulus={stimulus} onChange={onChange} onSubmit={onSubmit} />,
    );
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    const view = { ...gameViews.over };
    rerender(<GameEngineBoard stimulus={stimulus} view={view} onChange={onChange} onSubmit={onSubmit} />);
    expect(onChange).toHaveBeenCalledWith({ rules: "hedgehog", seed: 5, events: view.events, finished: true });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(onSubmit).toHaveBeenCalled();
  });
});
