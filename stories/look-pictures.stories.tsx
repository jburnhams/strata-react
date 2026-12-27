import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { http, HttpResponse } from "msw";
import { LOOK_CAMERA, LookPicture, LookPictures, LookViewer } from "../src/looks";
import type { OrbitCamera } from "../src/scene/camera";
import burger from "./fixtures/looks/burger.json?url";
import arrays from "./fixtures/looks/burger.bin?url";

const files = import.meta.glob<string>("./fixtures/looks/*.{json,wgsl}", { query: "?raw", import: "default" });
const LOOKS = ["standard", "lamplit", "watercolour", "woodcut", "colour-halftone"];
const source = { looks: "/api/v1/looks/files/", scene: burger, data: arrays };

const meta = {
  title: "Data/LookPictures",
  component: LookPictures,
  tags: ["visual-webgpu"],
  parameters: { layout: "padded" },
  args: { ...source, children: null },
  render: (args) => (
    <LookPictures {...args}>
      <div className="grid max-w-xl grid-cols-3 gap-3">
        {LOOKS.map((name) => (
          <LookPicture key={name} look={name} label={`Burger, ${name}`} />
        ))}
      </div>
    </LookPictures>
  ),
  beforeEach: ({ msw }) =>
    msw.use(
      http.get("/api/v1/looks/files/:file", async ({ params }) => {
        const file = files[`./fixtures/looks/${String(params.file)}`];
        return file ? HttpResponse.text(await file()) : new HttpResponse(null, { status: 404 });
      }),
    ),
} satisfies Meta<typeof LookPictures>;
export default meta;
type Story = StoryObj<typeof meta>;

/** One scene in every look, all drawn in the browser on one GPU device. */
export const APageOfLooks: Story = {};

/** The small ones turn with the big one. */
export const TurnedWithAViewer: Story = {
  tags: ["no-visual"],
  render: function Turned(args) {
    const [view, setView] = React.useState<OrbitCamera>(LOOK_CAMERA);
    return (
      <div className="grid max-w-xl gap-4">
        <LookViewer {...source} label="Burger" look="lamplit" view={view} onViewChange={setView} />
        <LookPictures {...args} view={view}>
          <div className="grid grid-cols-5 gap-2">
            {LOOKS.map((name) => (
              <LookPicture key={name} look={name} label={`Burger, ${name}`} />
            ))}
          </div>
        </LookPictures>
      </div>
    );
  },
};

/** A look the server has not got, with no still to fall back on. */
export const NoSuchLook: Story = {
  render: (args) => (
    <LookPictures {...args}>
      <LookPicture look="sparkles" label="Burger, sparkles" className="max-w-40" />
    </LookPictures>
  ),
};
