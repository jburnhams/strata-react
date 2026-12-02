import type { Meta, StoryObj } from "@storybook/react-vite";
import { SpecimenDeck, Status, type SpecimenSlide } from "../src";

const slides: SpecimenSlide[] = [
  {
    id: "diarize",
    label: "Diarisation A/B",
    content: (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Status tone="success">Adopt: nemotron-3</Status>
          <span className="font-mono type-caption text-muted-foreground">-4.6 pts DER · 6x faster</span>
        </div>
        <p className="type-body-sm text-muted-foreground">
          Nemotron 3 Diarization eliminates speaker confusion (4.5% to 0.0%) on simulated VHS conversations while
          running in under 1 GB VRAM.
        </p>
      </div>
    ),
  },
  {
    id: "ocr",
    label: "Historical OCR",
    content: (
      <div className="space-y-2">
        <Status tone="info">Ward 1874 &amp; Collier 1828</Status>
        <p className="type-body-sm text-muted-foreground">
          Tesseract provides exact word/line bounding boxes while a VLM second pass repairs broken ligatures and foxed
          display type.
        </p>
      </div>
    ),
  },
  {
    id: "image-gen",
    label: "1 MP Image Gen",
    content: (
      <div className="space-y-2">
        <Status tone="success">Adopt: gemini-flash-image</Status>
        <p className="type-body-sm text-muted-foreground">
          Across 412 blind pairwise comparisons, Gemini Flash Image beat the local FLUX.3 Klein baseline by +50.0 pts.
        </p>
      </div>
    ),
  },
];

function Stage({ defaultActiveId = "diarize" }) {
  return (
    <div className="w-full max-w-4xl">
      <SpecimenDeck
        label="Interactive A/B specimens"
        slides={slides}
        defaultActiveId={defaultActiveId}
        autoAdvanceMs={7000}
      />
    </div>
  );
}

const meta = { title: "Data/SpecimenDeck", component: Stage, tags: ["visual-wide"] } satisfies Meta<typeof Stage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** First specimen active with pill tabs, play/pause and prev/next controls. */
export const Resting: Story = {};

/** Second specimen active. */
export const SecondSlide: Story = { args: { defaultActiveId: "ocr" } };
