import type { Meta, StoryObj } from "@storybook/react-vite";
import { CalendarDaysBoard } from "../src/components/calendar-days";
import { ComparisonCountBoard } from "../src/components/comparison-count";
import { InequalitySetBoard } from "../src/components/inequality-set";
import { PositionOrdinalBoard } from "../src/components/position-ordinal";
import { audit } from "./fixtures/mep-audit";

// Feedback after a verdict (screenshots show it complete, as reduced motion does) and the drag and stroke states.

const meta = { title: "Data/MepFeedback", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const wrong = { correct: false, score: 0 };

/** Round the wheel, past Sunday. */
export const WheelWrap: Story = {
  render: () => <CalendarDaysBoard stimulus={audit.wrap} value={{ answer: "Friday", events: [] }} verdict={wrong} />,
};
/** Round the months. */
export const MonthWheel: Story = {
  render: () => <CalendarDaysBoard stimulus={audit.months} verdict={wrong} />,
};
/** Each counted day. */
export const SpanDays: Story = {
  render: () => <CalendarDaysBoard stimulus={audit.span} value={{ answer: 6, events: [] }} verdict={wrong} />,
};
/** A whole year of months. */
export const Year: Story = { render: () => <CalendarDaysBoard stimulus={audit.year} /> };
/** The weekend question. */
export const Weekend: Story = { render: () => <CalendarDaysBoard stimulus={audit.weekend} /> };
/** Order places, one filled. */
export const OrderPlaces: Story = {
  render: () => <CalendarDaysBoard stimulus={audit.order} value={{ answer: ["Monday", "", ""], events: [] }} />,
};
/** Counted across two groups. */
export const CountedTotal: Story = {
  render: () => <ComparisonCountBoard stimulus={audit.total} value={{ n: 4 }} verdict={wrong} />,
};
/** Sides paired off. */
export const Paired: Story = {
  tags: ["visual-phone"],
  render: () => <ComparisonCountBoard stimulus={audit.compare} verdict={wrong} />,
};
/** The wide opening. */
export const WideOpening: Story = {
  render: () => <ComparisonCountBoard stimulus={audit.signs} value={{ signs: [[">"]] }} verdict={wrong} />,
};
/** Lengths from one start. */
export const StartLine: Story = {
  render: () => <ComparisonCountBoard stimulus={audit.lengths} verdict={wrong} />,
};
/** A set being made. */
export const MakeSet: Story = {
  render: () => <ComparisonCountBoard stimulus={audit.make} value={{ n: 3 }} />,
};
/** Joined groups. */
export const Joined: Story = {
  render: () => <ComparisonCountBoard stimulus={audit.match} value={{ pairs: [["ball", "duck"]] }} />,
};
/** Coloured things. */
export const Coloured: Story = { render: () => <ComparisonCountBoard stimulus={audit.colours} /> };
/** Numbered from the named end. */
export const CountedFromRight: Story = {
  render: () => (
    <PositionOrdinalBoard stimulus={audit.nth} value={{ answer: { ids: ["b"] }, events: [] }} verdict={wrong} />
  ),
};
/** A figure's own hands. */
export const OwnHands: Story = { render: () => <PositionOrdinalBoard stimulus={audit.hands} /> };
/** A false statement asked back. */
export const AskedBack: Story = {
  render: () => <InequalitySetBoard stimulus={audit.balance} value={{ values: { a: 5 } }} verdict={wrong} />,
};
/** Part of a solution set. */
export const SomeMissing: Story = {
  render: () => <InequalitySetBoard stimulus={audit.all} value={{ set: { n: [10] } }} verdict={wrong} />,
};
/** Counters in a pot. */
export const Pot: Story = { render: () => <InequalitySetBoard stimulus={audit.pots} value={{ values: { a: 3 } }} /> };
/** Counters in an oval. */
export const Oval: Story = { render: () => <InequalitySetBoard stimulus={audit.ovals} value={{ values: { a: 2 } }} /> };
