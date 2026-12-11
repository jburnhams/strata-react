import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SceneStage, stageStateAt, type SceneStageHandle, type StageEntity, type StageEvent } from "../../src";
import { renderWithStrata } from "../../src/testing";

// A picture that acts out a story's events (issue #534): the state after a sentence is a pure function.

const entities: StageEntity[] = [
  { id: "hat", label: "the hat", picture: "🎩", at: { x: 0.3, y: 0.6 } },
  { id: "frog", label: "the frog", picture: "🐸", at: { x: 0.3, y: 0.6 }, hidden: true, place: true },
];
const events: StageEvent[] = [
  { entity: "hat", action: "jump", sentenceId: "s1" },
  { entity: "frog", action: "appear", target: { x: 0.35, y: 0.5 }, sentenceId: "s2" },
  { entity: "frog", action: "moveTo", target: { x: 0.8, y: 0.7 }, sentenceId: "s3" },
  { entity: "hat", action: "grow", sentenceId: "s3" },
];

describe("stageStateAt", () => {
  it("is the starting state before anything, and the state after each sentence", () => {
    expect(stageStateAt(entities, events, null).frog).toMatchObject({ visible: false, x: 0.3 });
    expect(stageStateAt(entities, events, "s1").frog.visible).toBe(false);
    expect(stageStateAt(entities, events, "s2").frog).toMatchObject({ visible: true, x: 0.35, y: 0.5 });
    const end = stageStateAt(entities, events, "s3");
    expect(end.frog).toMatchObject({ x: 0.8, y: 0.7 });
    expect(end.hat.scale).toBe(1.5);
  });

  it("falls to its target or a quarter of the stage, and tucks smaller", () => {
    const e: StageEvent[] = [
      { entity: "hat", action: "fall", sentenceId: "a" },
      { entity: "hat", action: "tuck", sentenceId: "b" },
      { entity: "hat", action: "disappear", sentenceId: "c" },
    ];
    expect(stageStateAt(entities, e, "a").hat.y).toBeCloseTo(0.85);
    expect(stageStateAt(entities, e, "b").hat.scale).toBeCloseTo(0.6);
    expect(stageStateAt(entities, e, "c").hat.visible).toBe(false);
  });

  it("refuses a sentence or an entity it does not know", () => {
    expect(() => stageStateAt(entities, events, "nope")).toThrow(RangeError);
    expect(() => stageStateAt(entities, [{ entity: "cow", action: "jump", sentenceId: "s1" }], "s1")).toThrow(
      RangeError,
    );
  });

  it("orders sentences by `sentences` when some have no events", () => {
    const order = ["s1", "quiet", "s2", "s3"];
    expect(stageStateAt(entities, events, "quiet", order).frog.visible).toBe(false);
    expect(stageStateAt(entities, events, "s2", order).frog.visible).toBe(true);
  });
});

describe("SceneStage", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows the state after a sentence and says it in words", () => {
    const { rerender } = renderWithStrata(
      <SceneStage label="The frog's morning" entities={entities} events={events} sentenceId="s1" />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("The hat jumps. Showing the hat.");
    rerender(<SceneStage label="The frog's morning" entities={entities} events={events} sentenceId="s2" />);
    expect(screen.getByRole("status")).toHaveTextContent("The frog appears. Showing the hat, the frog.");
  });

  it("draws a hidden entity as a dotted place", () => {
    const { container } = renderWithStrata(<SceneStage label="Stage" entities={entities} events={events} />);
    expect(container.querySelector("[data-entity='frog'].border-dashed")).not.toBeNull();
    expect(container.querySelector("[data-entity='frog'][data-visible]")).toBeNull();
  });

  it("plays the events in order, tells the app, and ends", () => {
    const onEvent = vi.fn();
    const onEnd = vi.fn();
    const ref = React.createRef<SceneStageHandle>();
    renderWithStrata(
      <SceneStage
        ref={ref}
        label="Stage"
        entities={entities}
        events={events}
        onEvent={onEvent}
        onEnd={onEnd}
        stepMs={100}
      />,
    );
    act(() => ref.current!.play());
    expect(onEvent).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(100));
    expect(onEvent).toHaveBeenLastCalledWith(events[1], 1);
    expect(screen.getByRole("status")).toHaveTextContent("The frog appears.");
    act(() => void vi.advanceTimersByTime(300));
    expect(onEvent).toHaveBeenCalledTimes(4);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("follows the app's sentence again once a run has finished", () => {
    const ref = React.createRef<SceneStageHandle>();
    const props = { label: "Stage", entities, events, stepMs: 100 };
    const { rerender } = renderWithStrata(<SceneStage ref={ref} {...props} sentenceId="s1" />);
    act(() => ref.current!.play());
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.getByRole("status")).toHaveTextContent("The hat grows.");
    rerender(<SceneStage ref={ref} {...props} sentenceId="s2" />);
    expect(screen.getByRole("status")).toHaveTextContent("The frog appears.");
  });

  it("stops, and resets to the state after a sentence", () => {
    const onEvent = vi.fn();
    const ref = React.createRef<SceneStageHandle>();
    renderWithStrata(
      <SceneStage ref={ref} label="Stage" entities={entities} events={events} onEvent={onEvent} stepMs={100} />,
    );
    act(() => ref.current!.play());
    act(() => ref.current!.stop());
    act(() => void vi.advanceTimersByTime(1000));
    expect(onEvent).toHaveBeenCalledTimes(1);
    act(() => ref.current!.resetTo("s2"));
    expect(screen.getByRole("status")).toHaveTextContent("The frog appears. Showing the hat, the frog.");
  });

  it("makes entities named buttons only when asked, and only while they show", async () => {
    vi.useRealTimers();
    const onPress = vi.fn();
    const { rerender } = renderWithStrata(
      <SceneStage label="Stage" entities={entities} events={events} sentenceId="s1" onPress={onPress} />,
    );
    expect(screen.queryByRole("button", { name: "the frog" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "the hat" }));
    expect(onPress).toHaveBeenCalledWith(entities[0]);
    rerender(<SceneStage label="Stage" entities={entities} events={events} sentenceId="s2" onPress={onPress} />);
    expect(screen.getByRole("button", { name: "the frog" })).toBeInTheDocument();
  });
});
