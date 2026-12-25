import type { Meta, StoryObj } from "@storybook/react-vite";
import { delay, http, HttpResponse } from "msw";
import { FileBrowser } from "../src";

const at = 1_795_000_000;
const entry = (name: string, kind: string, size: number | null = 2_400_000) => ({
  name,
  path: name,
  kind,
  size: kind === "folder" ? null : size,
  modified: at,
});
const entries = [
  entry("Holiday", "folder"),
  entry("Scans", "folder"),
  entry("clip.mkv", "video", 8_400_000_000),
  entry("letter.docx", "office", 38_000),
  entry("notes.txt", "text", 1200),
  entry("photos.zip", "archive", 33_000_000),
  entry("tune.flac", "audio", 24_000_000),
];
const listing = (found: unknown[]) => http.get("/api/files", () => HttpResponse.json({ path: "", entries: found }));

const meta = {
  title: "Data/FileBrowser",
  component: FileBrowser,
  args: { api: "/api/files" },
  parameters: { layout: "padded" },
} satisfies Meta<typeof FileBrowser>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Listing: Story = {
  beforeEach: ({ msw }) => void msw.use(listing(entries)),
};
export const Empty: Story = {
  beforeEach: ({ msw }) => void msw.use(listing([])),
};
export const Loading: Story = {
  beforeEach: ({ msw }) => void msw.use(http.get("/api/files", () => delay("infinite"))),
};
