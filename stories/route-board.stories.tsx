import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Bird } from "lucide-react";
import { RouteBoard, type RoutePlace } from "../src";

// A token taken along a route between named places (Flashtap's follow the route, story map). The visits are the app's; these keep them in state.

const places: RoutePlace[] = [
  { id: "home", label: "home", x: 0.12, y: 0.6 },
  { id: "bridge", label: "the bridge", x: 0.45, y: 0.6 },
  { id: "pond", label: "the pond", x: 0.85, y: 0.6 },
  { id: "hill", label: "the hill", x: 0.45, y: 0.18 },
];
const paths: [string, string][] = [
  ["home", "bridge"],
  ["bridge", "pond"],
  ["bridge", "hill"],
];

function Round({ initial = [], ...rest }: { initial?: string[] } & Partial<React.ComponentProps<typeof RouteBoard>>) {
  const [visited, setVisited] = React.useState(initial);
  return (
    <RouteBoard
      label="Take the duck to the pond"
      places={places}
      paths={paths}
      token={{ label: "the duck", picture: <Bird aria-hidden className="size-8" /> }}
      start="home"
      visited={visited}
      onVisit={(p) => setVisited((v) => [...v, p])}
      marks={{ held: "Picked up", at: "here" }}
      check={{ label: "Check", expected: ["bridge", "pond"], onCheck: () => {} }}
      {...rest}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full">
        <rect x={0} y={78} width={100} height={22} className="fill-muted" />
      </svg>
    </RouteBoard>
  );
}

const meta = { title: "Data/RouteBoard", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** At the start: the token at home, the paths dashed. */
export const Start: Story = { render: () => <Round /> };

/** Part of the way, with the trail drawn. */
export const Trail: Story = { render: () => <Round showTrail initial={["bridge", "hill"]} /> };

/** Strict: a place that is not joined to where the token is cannot be chosen. */
export const Strict: Story = { render: () => <Round strict initial={["bridge"]} /> };

/** The round is over: nothing moves. */
export const Locked: Story = { render: () => <Round locked showTrail initial={["bridge", "pond"]} /> };

/** On a phone. */
export const Phone: Story = { tags: ["visual-phone"], render: () => <Round showTrail initial={["bridge", "pond"]} /> };
