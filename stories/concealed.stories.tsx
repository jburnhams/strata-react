import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Concealed, Thumbnail, useRevealed } from "../src";
import { piecePhotos } from "./fixtures/kiln";

// Content covered until a person chooses to see it. The server does the covering (it sends a blurred
// picture, and the real one only when asked), so nothing is hidden by CSS alone in an app: the stories
// blur the sample photos with a filter only because they have no server that would.

const meta = { title: "Data/Concealed", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const photo = piecePhotos[0];

function Tile({
  id,
  concealed,
  revealed,
  set,
}: {
  id: string;
  concealed: boolean;
  revealed: boolean;
  set: (v: boolean) => void;
}) {
  return (
    <Concealed
      concealed={concealed}
      reason="Sensitive: 0.93"
      label={`${id}.jpg`}
      revealed={revealed}
      onRevealedChange={set}
    >
      <div className={concealed && !revealed ? "blur-xl" : undefined}>
        <Thumbnail src={photo.photo} alt={`${id}.jpg`} missing="Photo not found" aspect="4/3" />
      </div>
    </Concealed>
  );
}

/** Covered by default: the reason in words and a Show button named for the picture. */
export const Covered: Story = {
  render: () => {
    const [revealed, setRevealed] = React.useState(false);
    return (
      <div className="w-64">
        <Tile id="IMG_0412" concealed revealed={revealed} set={setRevealed} />
      </div>
    );
  },
};

/** Revealed: the real picture, the reason kept, and Hide to cover it again. */
export const Revealed: Story = {
  render: () => {
    const [revealed, setRevealed] = React.useState(true);
    return (
      <div className="w-64">
        <Tile id="IMG_0412" concealed revealed={revealed} set={setRevealed} />
      </div>
    );
  },
};

/** A grid maps every item through the same component; only the flagged ones have the cover. `useRevealed` keeps the choices for this visit, with a show-all switch for the toolbar. */
export const InAGrid: Story = {
  render: () => {
    const r = useRevealed();
    const items = [
      { id: "IMG_0410", concealed: false },
      { id: "IMG_0411", concealed: true },
      { id: "IMG_0412", concealed: true },
      { id: "IMG_0413", concealed: false },
    ];
    return (
      <div className="grid max-w-xl gap-3">
        <div>
          <Button variant="outline" onPress={() => r.setAll(!r.all)}>
            {r.all ? "Hide all flagged" : "Show all flagged"}
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {items.map((i) => (
            <Tile
              key={i.id}
              id={i.id}
              concealed={i.concealed}
              revealed={r.isRevealed(i.id)}
              set={(v) => r.set(i.id, v)}
            />
          ))}
        </div>
      </div>
    );
  },
};
