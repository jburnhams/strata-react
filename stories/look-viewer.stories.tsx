import type { Meta, StoryObj } from "@storybook/react-vite";
import { http, HttpResponse } from "msw";
import { LookViewer } from "../src/looks";
import burger from "./fixtures/looks/burger.json?url";
import arrays from "./fixtures/looks/burger.bin?url";
import box from "./fixtures/looks/bending-box.json?url";
import boxArrays from "./fixtures/looks/bending-box.bin?url";

// The looks are strata-python's own files (`model3d/looks/data`), copied: five of them, enough for one of each kind (the
// plain one, a painted one, one that works on paper, one of lines, and one laid over the plain one's picture). The burger
// is the ModelViewer's (KayKit, CC0), made ready by strata-python's `looks.scene.prepare`.
const files = import.meta.glob<string>("./fixtures/looks/*.{json,wgsl}", { query: "?raw", import: "default" });

const meta = {
  title: "Data/LookViewer",
  component: LookViewer,
  tags: ["visual-webgpu"],
  parameters: { layout: "padded" },
  args: {
    label: "Burger",
    look: "lamplit",
    looks: "/api/v1/looks/files/",
    scene: burger,
    data: arrays,
    className: "max-w-sm",
  },
  beforeEach: ({ msw }) =>
    msw.use(
      http.get("/api/v1/looks/files/:file", async ({ params }) => {
        const file = files[`./fixtures/looks/${String(params.file)}`];
        return file ? HttpResponse.text(await file()) : new HttpResponse(null, { status: 404 });
      }),
    ),
} satisfies Meta<typeof LookViewer>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A hand-painted thing in a dark room. Drag to turn it; the picture is the one the server draws. */
export const Lamplit: Story = {};

/** Washes on rough paper. */
export const Watercolour: Story = { args: { look: "watercolour" } };

/** Ink on a carved block, in a wide box. */
export const Woodcut: Story = { args: { look: "woodcut", aspect: "16/9", className: "max-w-xl" } };

/** A look laid over another's finished picture. */
export const LaidOverAnother: Story = { args: { look: "colour-halftone" } };

/** The same look under other numbers, as an app's sliders would give. */
export const OtherNumbers: Story = {
  args: { numbers: { lamp_light: [1, 2, 4], ink: [0, 0, 0.3], line_width: 7 } },
};

/** Cut out, so the page shows through. */
export const CutOut: Story = { args: { ground: "none" } };

/** A scene prepared with its moves plays them in any look. Here a box tips over; the shot is its first moment, as it opens paused under reduced motion. */
export const Moving: Story = {
  args: { label: "Box", scene: box, data: boxArrays, look: "standard", clip: "Tip over" },
};

/** The person picks the movement. */
export const MovementsToChoose: Story = {
  args: { label: "Box", scene: box, data: boxArrays, look: "woodcut" },
};

/** A look the server has not got: it says so, and offers another go. */
export const NoSuchLook: Story = { args: { look: "sparkles" } };
