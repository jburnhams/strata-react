import type { Meta, StoryObj } from "@storybook/react-vite";
import * as React from "react";
import { Bell, Briefcase, Egg } from "lucide-react";
import { SceneBoard, type SceneMove, type ScenePiece, type SceneTarget } from "../src";

// Pieces moved about a scene to named places from a spoken instruction (Flashtap's story rounds). The scene art is the
// app's: here a few shapes in theme roles. The log of moves is the answer; these keep it in state.

const icon = (I: typeof Bell) => <I aria-hidden className="size-10" strokeWidth={1.5} />;
const pieces: ScenePiece[] = [
  { id: "bag", label: "the blue bag", start: { x: 0.12, y: 0.82 }, picture: icon(Briefcase) },
  { id: "bell", label: "the bell", start: { x: 0.32, y: 0.82 }, picture: icon(Bell) },
  { id: "egg", label: "the egg", start: { x: 0.52, y: 0.82 }, picture: icon(Egg) },
];
const targets: SceneTarget[] = [
  { id: "on", label: "the bench", relation: "on", region: { x0: 0.45, y0: 0.18, x1: 0.95, y1: 0.4 } },
  { id: "under", label: "the bench", relation: "under", region: { x0: 0.45, y0: 0.5, x1: 0.95, y1: 0.7 } },
  { id: "basket", label: "the basket", relation: "in", region: { x0: 0.03, y0: 0.4, x1: 0.3, y1: 0.7 } },
];
const marks = { held: "Picked up" };

function Scene() {
  return (
    <svg viewBox="0 0 400 300" className="size-full" preserveAspectRatio="none">
      <rect x={180} y={90} width={200} height={14} className="fill-muted-foreground" />
      <rect x={190} y={104} width={10} height={80} className="fill-muted-foreground" />
      <rect x={360} y={104} width={10} height={80} className="fill-muted-foreground" />
      <rect x={0} y={250} width={400} height={50} className="fill-muted" />
    </svg>
  );
}

function Round({ initial = [], showNames, locked }: { initial?: SceneMove[]; showNames?: boolean; locked?: boolean }) {
  const [log, setLog] = React.useState<SceneMove[]>(initial);
  return (
    <SceneBoard
      label="Put the blue bag under the bench"
      pieces={pieces}
      targets={targets}
      log={log}
      onMove={(m) => setLog((l) => [...l, m])}
      onSayName={() => {}}
      marks={marks}
      showNames={showNames}
      locked={locked}
      check={{ label: "Check", onCheck: () => {}, untilMoved: ["bag"] }}
    >
      <Scene />
    </SceneBoard>
  );
}

const meta = { title: "Data/SceneBoard", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** At the start: the pieces where the app put them, each place a dashed outline, the Check greyed. */
export const Start: Story = { render: () => <Round /> };

/** Names printed on the outlines, for a round that reads them. */
export const ShowNames: Story = { render: () => <Round showNames /> };

/** After three moves, the third a correction of the first: the bag was put on the bench, then under it; the bell is in the basket. */
export const Moved: Story = {
  render: () => (
    <Round
      initial={[
        { piece: "bag", target: "on" },
        { piece: "bell", target: "basket" },
        { piece: "bag", target: "under" },
      ]}
    />
  ),
};

/** Two pieces at one place sit side by side. */
export const TwoTogether: Story = {
  render: () => (
    <Round
      initial={[
        { piece: "bag", target: "on" },
        { piece: "egg", target: "on" },
      ]}
    />
  ),
};

/** The round is over: nothing moves. */
export const Locked: Story = { render: () => <Round locked initial={[{ piece: "bag", target: "under" }]} /> };

/** On a phone. */
export const Phone: Story = {
  tags: ["visual-phone"],
  render: () => <Round initial={[{ piece: "bag", target: "under" }]} />,
};
