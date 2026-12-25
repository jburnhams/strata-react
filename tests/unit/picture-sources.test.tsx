import { describe, expect, it } from "vite-plus/test";
import { fireEvent, render, screen } from "@testing-library/react";
import { Picture, PictureSources } from "../../src";

const served = (name: string) => (name === "noto:dog" ? null : `/library/${name}`);
const src = () => screen.getByRole("img").getAttribute("src");

describe("PictureSources", () => {
  it("draws from the library, by the name an alias stands for", () => {
    render(
      <PictureSources source={served}>
        <Picture name="kitty" label="Cat" />
      </PictureSources>,
    );
    expect(src()).toBe("/library/noto:cat");
  });

  it("uses the bundled file where the source has none, or its address fails, and asks again for the next name", () => {
    const show = (name: string) => (
      <PictureSources source={served}>
        <Picture name={name} label="it" />
      </PictureSources>
    );
    const view = render(show("noto:dog"));
    expect(src()).toContain("pictures/noto/dog.svg");
    view.rerender(show("noto:cat"));
    fireEvent.error(screen.getByRole("img"));
    expect(src()).toContain("pictures/noto/cat.svg");
    view.rerender(show("noto:frog"));
    expect(src()).toBe("/library/noto:frog");
  });
});
