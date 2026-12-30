import type { Meta, StoryObj } from "@storybook/react-vite";
import { http, HttpResponse } from "msw";
import {
  BUNDLE_MEDIA_TYPE,
  EtchAssetsProvider,
  EtchImage,
  type FetchLike,
  packBundle,
  Picture,
  PictureSources,
} from "../src";

const enc = new TextEncoder();

function svgBytes(bg: string, fg: string, shape: string): Uint8Array {
  return enc.encode(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">` +
      `<rect width="96" height="96" fill="${bg}"/>` +
      `<g fill="${fg}">${shape}</g>` +
      `</svg>`,
  );
}

const ART: Record<string, Uint8Array> = {
  fox: svgBytes(
    "#fde6d2",
    "#c85a17",
    '<polygon points="24,28 38,44 24,52"/><polygon points="72,28 58,44 72,52"/><circle cx="48" cy="54" r="22"/>',
  ),
  owl: svgBytes(
    "#e3e7f7",
    "#3b4c8c",
    '<circle cx="48" cy="50" r="24"/><circle cx="39" cy="46" r="6" fill="#fff"/><circle cx="57" cy="46" r="6" fill="#fff"/>',
  ),
  bear: svgBytes(
    "#efe4d8",
    "#6d4528",
    '<circle cx="30" cy="30" r="10"/><circle cx="66" cy="30" r="10"/><circle cx="48" cy="52" r="24"/>',
  ),
  frog: svgBytes(
    "#dcf2dc",
    "#2f7d32",
    '<circle cx="34" cy="32" r="9"/><circle cx="62" cy="32" r="9"/><ellipse cx="48" cy="56" rx="26" ry="20"/>',
  ),
  duck: svgBytes(
    "#fef3c7",
    "#b7791f",
    '<circle cx="48" cy="48" r="22"/><polygon points="62,48 80,54 62,60" fill="#d97706"/>',
  ),
  whale: svgBytes(
    "#dbeafe",
    "#1d4ed8",
    '<ellipse cx="44" cy="54" rx="26" ry="18"/><polygon points="66,54 84,38 80,68"/>',
  ),
  "noto:cat": svgBytes(
    "#fef3c7",
    "#b45309",
    '<polygon points="26,30 40,42 26,48"/><polygon points="70,30 56,42 70,48"/><circle cx="48" cy="54" r="22"/>',
  ),
};

const FALLBACK_DATA_URL = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="#e5e7eb"/><path d="M28 66 L44 46 L56 58 L64 48 L72 66 Z" fill="#9ca3af"/></svg>`,
)}`;

const BUNDLED_DOG_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">` +
  `<rect width="96" height="96" fill="#efe4d8"/>` +
  `<ellipse cx="26" cy="46" rx="11" ry="18" fill="#6d4528"/>` +
  `<ellipse cx="70" cy="46" rx="11" ry="18" fill="#6d4528"/>` +
  `<circle cx="48" cy="50" r="24" fill="#9c6644"/>` +
  `<ellipse cx="48" cy="60" rx="12" ry="9" fill="#f3e5d8"/>` +
  `<circle cx="40" cy="44" r="3.5" fill="#1f2937"/>` +
  `<circle cx="56" cy="44" r="3.5" fill="#1f2937"/>` +
  `<ellipse cx="48" cy="56" rx="5" ry="3.5" fill="#1f2937"/>` +
  `</svg>`;

const bundleFetch: FetchLike = async (_input, init) => {
  const { paths } = JSON.parse(String(init?.body ?? "{}")) as { paths: string[] };
  const entries = paths.map((path) => {
    const rawName = path.split("?")[0]!.split("/").pop() ?? "";
    const name = decodeURIComponent(rawName);
    const body = ART[name];
    if (!body) {
      return {
        path,
        status: 404,
        contentType: "application/json",
        body: enc.encode('{"detail":"missing"}'),
        headers: { "Cache-Control": "no-store" },
      };
    }
    return {
      path,
      status: 200,
      contentType: "image/svg+xml",
      body,
      headers: { "Cache-Control": "public, max-age=300" },
    };
  });
  return new Response(packBundle(entries), { status: 200, headers: { "Content-Type": BUNDLE_MEDIA_TYPE } });
};

const pendingFetch: FetchLike = () => new Promise<Response>(() => undefined);

const meta = {
  title: "Data/EtchImage",
  component: EtchImage,
  parameters: { layout: "padded" },
} satisfies Meta<typeof EtchImage>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Six thumbnails coalesced into a single `POST /etch/api/v1/bundle` call via ref-counted blob URLs. */
export const Gallery: Story = {
  render: () => (
    <EtchAssetsProvider baseUrl="/etch/api" fetch={bundleFetch} batchWindowMs={1}>
      <div className="grid max-w-md grid-cols-3 gap-4">
        {["fox", "owl", "bear", "frog", "duck", "whale"].map((name) => (
          <figure key={name} className="flex flex-col items-center gap-1">
            <EtchImage
              src={`/etch/api/v1/pictures/${name}?format=svg`}
              alt={name}
              width={96}
              height={96}
              className="size-24 rounded-surface border border-border"
            />
            <figcaption className="type-caption text-muted-foreground capitalize">{name}</figcaption>
          </figure>
        ))}
      </div>
    </EtchAssetsProvider>
  ),
};

/** `<Picture>` inside `<EtchAssetsProvider>` + `<PictureSources>`: approved Etch SVG plus 404 bundled fallback. */
export const WithPictureSources: Story = {
  beforeEach: ({ msw }) =>
    msw.use(
      http.get(
        "*/pictures/noto/dog.svg",
        () => new HttpResponse(BUNDLED_DOG_SVG, { headers: { "Content-Type": "image/svg+xml" } }),
      ),
    ),
  render: () => (
    <EtchAssetsProvider baseUrl="/etch/api" fetch={bundleFetch} batchWindowMs={1}>
      <PictureSources source={(name) => `/etch/api/v1/pictures/${encodeURIComponent(name)}?format=svg`}>
        <div className="flex items-center gap-6">
          <figure className="flex flex-col items-center gap-1">
            <Picture
              name="noto:cat"
              label="Cat (from Etch)"
              size={64}
              className="size-16 rounded-surface border border-border"
            />
            <figcaption className="type-caption text-muted-foreground">From Etch</figcaption>
          </figure>
          <figure className="flex flex-col items-center gap-1">
            <Picture
              name="noto:dog"
              label="Dog (bundled fallback)"
              size={64}
              className="size-16 rounded-surface border border-border"
            />
            <figcaption className="type-caption text-muted-foreground">404 fallback</figcaption>
          </figure>
        </div>
      </PictureSources>
    </EtchAssetsProvider>
  ),
};

/** Pending bundle request shows accessible pulsing placeholders sized to match the images. */
export const Loading: Story = {
  render: () => (
    <EtchAssetsProvider baseUrl="/etch/api" fetch={pendingFetch} batchWindowMs={1}>
      <div className="flex gap-4">
        <EtchImage src="/etch/api/v1/pictures/fox?format=svg" alt="Fox" width={96} height={96} className="size-24" />
        <EtchImage src="/etch/api/v1/pictures/owl?format=svg" alt="Owl" width={96} height={96} className="size-24" />
        <EtchImage src="/etch/api/v1/pictures/bear?format=svg" alt="Bear" width={96} height={96} className="size-24" />
      </div>
    </EtchAssetsProvider>
  ),
};

/** Missing (404) images degrade cleanly via `fallbackSrc`, custom `fallback`, or the default neutral tile. */
export const Fallback: Story = {
  render: () => (
    <EtchAssetsProvider baseUrl="/etch/api" fetch={bundleFetch} batchWindowMs={1}>
      <div className="flex items-start gap-4">
        <EtchImage
          src="/etch/api/v1/pictures/missing-one?format=svg"
          fallbackSrc={FALLBACK_DATA_URL}
          alt="Fallback image"
          width={96}
          height={96}
          className="size-24 rounded-surface border border-border"
        />
        <EtchImage
          src="/etch/api/v1/pictures/missing-two?format=svg"
          fallback={
            <span className="inline-flex size-24 items-center justify-center rounded-surface border border-dashed border-border bg-card type-caption text-muted-foreground">
              No art
            </span>
          }
          alt="Custom fallback"
        />
        <EtchImage
          src="/etch/api/v1/pictures/missing-three?format=svg"
          alt="Missing badge"
          width={96}
          height={96}
          className="size-24 rounded-surface"
        />
      </div>
    </EtchAssetsProvider>
  ),
};
