import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { ChoiceGrid, FEELINGS, FEELING_WORDS, FeelingFace, type Feeling } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Faces for "how did they feel?" (issue #531): a picture in a ChoiceGrid, named by its word.

describe("FeelingFace", () => {
  it("is an image named by its feeling, one drawing for each of the eight", () => {
    const drawn = new Set<string>();
    for (const feeling of FEELINGS) {
      const { container, unmount } = renderWithStrata(<FeelingFace feeling={feeling} />);
      expect(screen.getByRole("img", { name: `${FEELING_WORDS[feeling]} face` })).toHaveAttribute(
        "data-feeling",
        feeling,
      );
      drawn.add(container.querySelector("svg")!.innerHTML);
      unmount();
    }
    expect(drawn.size).toBe(FEELINGS.length);
  });

  it("takes the name the app gives it", () => {
    renderWithStrata(<FeelingFace feeling="sad" label="Duck, sad" />);
    expect(screen.getByRole("img", { name: "Duck, sad" })).toBeInTheDocument();
  });

  it("draws no colour of its own: only theme roles", () => {
    const { container } = renderWithStrata(<FeelingFace feeling="proud" />);
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}|rgb\(/i);
  });

  it("is a choice of faces in a ChoiceGrid, each tile named by its word", async () => {
    const chosen: Feeling[] = [];
    function Round() {
      const [picked, setPicked] = React.useState<Feeling | null>(null);
      return (
        <ChoiceGrid
          label="How did the duck feel?"
          items={["happy", "sad", "scared"] as Feeling[]}
          itemKey={(f) => f}
          itemLabel={(f) => FEELING_WORDS[f]}
          renderPicture={(f) => <FeelingFace feeling={f} />}
          state={(f) => (f === picked ? "picked" : "open")}
          marks={{ picked: "Picked" }}
          onChoose={(f) => {
            chosen.push(f);
            setPicked(f);
          }}
        />
      );
    }
    renderWithStrata(<Round />);
    await userEvent.click(screen.getByRole("row", { name: "sad" }));
    expect(chosen).toEqual(["sad"]);
    expect(screen.getByRole("row", { name: "sad, picked" })).toBeInTheDocument();
  });
});
