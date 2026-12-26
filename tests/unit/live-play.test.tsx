import RAPIER from "@dimforge/rapier2d-deterministic-compat";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { LivePlay } from "../../src/play";
import { createWorld, type LiveBody, type LiveScene } from "../../src/play/world";
import { renderWithStrata } from "../../src/testing";
import { playable } from "../../stories/fixtures/animations";

const scene: LiveScene = { width: 600, height: 400, floor: 350, pixelsPerMetre: 250, x: 0.6, y: 0.8 };
const body: LiveBody = { radius: 0.16, mass: 0.1, squash: { perMetrePerSecond: 0.085, max: 0.3, seconds: 0.13 } };
/** Where the thing's centre is when it lies on the floor, in pixels. */
const FLOOR = 350 - 0.16 * 250;

beforeAll(() => RAPIER.init());

describe("the live world", () => {
  it("falls, flattens, is heard softer each bounce and comes to rest on the floor", () => {
    const hits: number[] = [];
    const world = createWorld(RAPIER, scene, body, (speed) => hits.push(speed));
    let flattest = 0;
    for (let i = 0; i < 1200 && !world.resting(); i++) {
      world.advance(1 / 60);
      flattest = Math.max(flattest, world.pose().squash);
    }
    expect(world.resting()).toBe(true);
    expect(world.pose().y).toBeCloseTo(FLOOR, 0);
    expect(hits.length).toBeGreaterThan(2);
    expect(hits[1]).toBeLessThan(hits[0]!);
    expect(flattest).toBeGreaterThan(0.1);
    world.free();
  });

  it("is taken hold of only on the thing, follows the hand and is thrown by letting go", () => {
    const hits: number[] = [];
    const world = createWorld(RAPIER, scene, body, (speed) => hits.push(speed));
    const start = world.pose();
    expect(world.grab(start.x + 200, start.y)).toBe(false);
    expect(world.grab(start.x, start.y)).toBe(true);
    world.move(300, 100);
    world.advance(0.5);
    expect(world.pose().x).toBeCloseTo(300, 0);
    expect(world.pose().y).toBeCloseTo(100, 0);
    expect(hits).toEqual([]);
    world.move(450, 100);
    world.advance(0.05);
    world.release();
    const let_go = world.pose().x;
    world.advance(0.2);
    expect(world.pose().x).toBeGreaterThan(let_go + 20);
    world.free();
  });

  it("stays on the stage however hard it is thrown, and sounds off the walls", () => {
    const hits: number[] = [];
    const world = createWorld(RAPIER, scene, body, (speed) => hits.push(speed));
    world.throw(50, 50);
    for (let i = 0; i < 180; i++) {
      world.advance(1 / 60);
      const { x, y } = world.pose();
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(600);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(351);
    }
    expect(hits.length).toBeGreaterThan(1);
    world.free();
  });
});

describe("LivePlay", () => {
  it("draws the thing where the scene starts it, and moves it once thrown", async () => {
    const user = userEvent.setup();
    renderWithStrata(<LivePlay label="Ball" svg={playable} scene={scene} body={body} />);
    const frame = screen.getByTitle<HTMLIFrameElement>("Ball");
    expect(frame.getAttribute("srcdoc")).toContain("animation:none!important");
    // jsdom does not load `srcdoc`: the part the player moves is put in the frame's document by hand.
    const part = frame.contentDocument!.createElement("div");
    part.id = "etch-move";
    frame.contentDocument!.body.append(part);
    const button = screen.getByRole("button", { name: "Throw right" });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.load(frame);
    expect(part.style.transform).toBe("translate(150px, 150px)");
    await user.click(button);
    await waitFor(() => expect(part.style.transform).not.toBe("translate(150px, 150px)"));
  });
});
