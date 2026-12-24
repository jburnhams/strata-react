import type { Meta, StoryObj } from "@storybook/react-vite";
import { HttpResponse, http } from "msw";
import { AssetLibrary, EmptyState, fetchJson, type ApiPage, type AssetTileSize } from "../src";
import { bookPages, needsLook } from "./fixtures/book";

// The body of a library screen (Etch's pictures, strata-threedee's models): filters and a search in
// the URL, then tiles that each open one, a page at a time. The scans stand in for the assets.

type Asset = { id: string; name: string; image: string; waiting: boolean };
const assets: Asset[] = bookPages.map((p) => ({
  id: p.id,
  name: `Page ${p.scan}`,
  image: p.src,
  waiting: needsLook.has(p.id),
}));

const url = "/api/assets";
const all = http.get(url, () => HttpResponse.json({ items: assets, next: null } satisfies ApiPage<Asset>));

function Library({ tileSize }: { tileSize?: AssetTileSize }) {
  return (
    <AssetLibrary
      label="Scans"
      moreLabel="Show more scans"
      end="That is every scan that fits."
      fields={[
        {
          param: "status",
          label: "Status",
          any: "Any status",
          options: [
            { value: "candidate", label: "Waiting" },
            { value: "approved", label: "Approved" },
          ],
        },
      ]}
      search={{ param: "q", label: "Search", placeholder: "a name, or a word it goes with" }}
      queryKey={["assets"]}
      load={({ chosen, signal }) =>
        fetchJson<ApiPage<Asset>>(`${url}?${new URLSearchParams(chosen).toString()}`, { signal })
      }
      itemKey={(a) => a.id}
      tile={(a) => ({
        to: `/assets/${a.id}`,
        image: a.image,
        name: a.name,
        detail: a.waiting ? "Waiting" : "Approved",
        attention: a.waiting,
      })}
      empty={<EmptyState title="No scans match">Nothing in the library fits that search. Try fewer words.</EmptyState>}
      tileSize={tileSize}
    />
  );
}

const meta = {
  title: "Data/AssetLibrary",
  component: Library,
  parameters: { layout: "padded" },
  beforeEach: ({ msw }) => msw.use(all),
} satisfies Meta<typeof Library>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Small tiles for flat pictures. A tile waiting for a decision says so. */
export const Pictures: Story = {};

/** Large tiles for stills with detail in them. */
export const Stills: Story = { args: { tileSize: "lg" } };

/** Placeholders in the tiles' own shape, so nothing moves when they arrive. */
export const Loading: Story = {
  beforeEach: ({ msw }) =>
    msw.use(
      http.get(url, async () => {
        await new Promise(() => undefined);
        return HttpResponse.json(null);
      }),
    ),
};

/** Nothing fits: what to try. */
export const Empty: Story = {
  beforeEach: ({ msw }) => msw.use(http.get(url, () => HttpResponse.json({ items: [], next: null }))),
};

/** The server failed: what happened, and Try again. */
export const Failed: Story = {
  beforeEach: ({ msw }) => msw.use(http.get(url, () => new HttpResponse(null, { status: 500 }))),
};
