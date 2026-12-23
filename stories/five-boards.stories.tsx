import type { Meta, StoryObj } from "@storybook/react-vite";
import { CalendarDaysBoard, type CalendarDaysStimulus } from "../src/components/calendar-days";
import { ClockSetBoard, type ClockSetStimulus } from "../src/components/clock-set";
import { CubeBuildBoard, type CubesStimulus } from "../src/components/cube-build";
import { GuessBoard, type GuessView } from "../src/components/guess-board";
import { NumberLineMarkingBoard, type NumberLineMarkingStimulus } from "../src/components/number-line-marking";
import { PathCountBoard, type PathCountStimulus } from "../src/components/path-count";
import { RodBuildBoard, type RodsStimulus } from "../src/components/rod-build";
import rounds from "./fixtures/five-rounds.json";

// Number-line drawing, a clock and calendar, a guessing game, routes and building, on stimuli strata-python built.

const meta = { title: "Data/FiveBoards", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const s = <T,>(name: keyof typeof rounds) => rounds[name].stimulus as unknown as T;
const view = (name: "guess_a_number" | "guess_a_shape") => s<{ view: GuessView }>(name).view;
const line = (name: keyof typeof rounds) => s<NumberLineMarkingStimulus>(name);

export const UnequalJumps: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={line("number_line_jumps_of_unequal_size")}
      value={{
        jumps: [
          [
            [7, 10],
            [10, 12],
          ],
        ],
      }}
      onSubmit={() => {}}
    />
  ),
};
export const AskedTicks: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={line("number_line_label_asked_ticks")}
      value={{ labels: [{ "3": 3, "8": 8 }] }}
      onSubmit={() => {}}
    />
  ),
};
export const Pairs: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={line("number_line_join_pairs")}
      value={{
        joins: [
          [0, 10],
          [2, 8],
          [4, 6],
        ],
      }}
      onSubmit={() => {}}
    />
  ),
};
export const Steps: Story = {
  tags: ["visual-phone"],
  render: () => (
    <NumberLineMarkingBoard
      stimulus={line("number_line_steps")}
      value={{ steps: { cockerel: 4, duck: 7 }, answers: { cockerel: 6 } }}
      onSubmit={() => {}}
    />
  ),
};
export const Clock: Story = {
  render: () => (
    <ClockSetBoard
      stimulus={s<ClockSetStimulus>("clock_set_to_9")}
      value={{ hour: 9, minute: 0, events: [] }}
      onSubmit={() => {}}
    />
  ),
};
export const Today: Story = {
  render: () => <CalendarDaysBoard stimulus={s<CalendarDaysStimulus>("calendar_today_resolved")} onSubmit={() => {}} />,
};
export const TodayUnresolved: Story = {
  render: () => <CalendarDaysBoard stimulus={s<CalendarDaysStimulus>("calendar_today")} />,
};
export const GuessNumber: Story = {
  tags: ["visual-phone"],
  render: () => (
    <GuessBoard
      view={{
        ...view("guess_a_number"),
        turn_number: 3,
        crossed: [0, 2, 4],
        wrong_guesses: [7],
        events: [
          { type: "ask", value: ["odd"], answer: true },
          { type: "guess", value: [7], answer: false },
        ],
      }}
      onAction={() => {}}
    />
  ),
};
export const GuessShape: Story = {
  render: () => <GuessBoard view={view("guess_a_shape")} onAction={() => {}} />,
};
export const Exits: Story = {
  render: () => (
    <PathCountBoard
      stimulus={s<PathCountStimulus>("path_count_exits")}
      value={{
        paths: [
          ["s0", "g0"],
          ["s1", "g2"],
        ],
        exits: { s0: "g0", s1: "g2" },
      }}
      onSubmit={() => {}}
    />
  ),
};
export const DifferentWays: Story = {
  render: () => (
    <PathCountBoard
      stimulus={s<PathCountStimulus>("path_count_different_ways")}
      value={{ paths: [["s", "a", "m", "e", "g"]] }}
      onSubmit={() => {}}
    />
  ),
};
export const Rods: Story = {
  render: () => (
    <RodBuildBoard
      stimulus={s<RodsStimulus>("build_with_rods")}
      value={{
        sticks: [
          { slot: "h-0-0", colour: "red" },
          { slot: "v-0-0", colour: "blue" },
        ],
        inputs: {},
        events: [],
      }}
      onSubmit={() => {}}
    />
  ),
};
export const CubesCopy: Story = {
  tags: ["visual-phone"],
  render: () => (
    <CubeBuildBoard
      stimulus={s<CubesStimulus>("cubes_copy")}
      value={{
        heights: [
          [1, 2, 0],
          [0, 1, 0],
        ],
      }}
      onSubmit={() => {}}
    />
  ),
};
export const CubesFromTopView: Story = {
  render: () => <CubeBuildBoard stimulus={s<CubesStimulus>("cubes_from_top_view")} onSubmit={() => {}} />,
};
export const LandingBoxes: Story = {
  render: () => (
    <NumberLineMarkingBoard
      stimulus={line("number_line_printed_jumps_and_landings")}
      value={{ jumps: [[[150, 200]]], labels: [{ "200": 200 }] }}
      onSubmit={() => {}}
    />
  ),
};
export const LongLineJoin: Story = {
  tags: ["visual-phone"],
  render: () => (
    <NumberLineMarkingBoard
      stimulus={line("number_line_join_on_a_long_line")}
      value={{ joins: [{ card: "c1", value: 19 }] }}
      onSubmit={() => {}}
    />
  ),
};
