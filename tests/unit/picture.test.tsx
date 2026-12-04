import { describe, expect, it } from "vite-plus/test";
import { screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PICTURE_ALIASES as ALIASES, Picture, pictureRef } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Picture draws a named icon from the two sets strata-react ships. The set files are checked here against the npm
// packages themselves, so an alias that points at a missing icon fails the suite and not a child's screen.

const setIcons = (set: string) =>
  JSON.parse(readFileSync(join(process.cwd(), "node_modules/@iconify-json", set, "icons.json"), "utf8"))
    .icons as Record<string, unknown>;

describe("pictureRef", () => {
  it("reads set:icon names as written", () => {
    expect(pictureRef("noto:cat")).toEqual({ set: "noto", icon: "cat" });
    expect(pictureRef("lucide:clock")).toEqual({ set: "lucide", icon: "clock" });
  });

  it("resolves an alias to the icon it stands for", () => {
    expect(pictureRef("kitty")).toEqual(pictureRef("noto:cat"));
  });

  it("refuses a name it cannot draw rather than drawing nothing", () => {
    expect(() => pictureRef("cat")).toThrow(/not a set:icon name or an alias/);
    expect(() => pictureRef("unknown:thing")).toThrow();
    expect(() => pictureRef("noto:")).toThrow();
  });

  it("points every alias at an icon the packages have", () => {
    for (const target of Object.values(ALIASES) as string[]) {
      const { set, icon } = pictureRef(target);
      expect(setIcons(set)[icon], `${target} is not in @iconify-json/${set}`).toBeDefined();
    }
  });
});

describe("Picture", () => {
  it("draws the icon as an image named by its label", () => {
    renderWithStrata(<Picture name="noto:cat" label="Cat" size={48} />);
    const img = screen.getByRole("img", { name: "Cat" });
    expect(img.getAttribute("src")).toMatch(/pictures\/noto\/cat\.svg$/);
    expect(img.getAttribute("width")).toBe("48");
  });

  it("hides a decorative picture from the accessibility tree", () => {
    const { container } = renderWithStrata(<Picture name="lucide:clock" label="" />);
    const img = container.querySelector("img");
    expect(img?.getAttribute("aria-hidden")).toBe("true");
    expect(img?.getAttribute("alt")).toBe("");
  });

  it("throws at render for a name it cannot draw", () => {
    expect(() => renderWithStrata(<Picture name="nope" label="Nope" />)).toThrow();
  });
});
