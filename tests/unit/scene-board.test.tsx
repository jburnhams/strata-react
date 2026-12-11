import { describe, expect, it, vi } from "vite-plus/test";
import * as React from "react";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SceneBoard, sceneOrder, scenePlacement, type SceneMove, type ScenePiece, type SceneTarget } from "../../src";
import { renderWithStrata } from "../../src/testing";

// Pieces moved about a scene to named places (issue #527): the log is the answer.

const pieces: ScenePiece[] = [
  { id: "bag", label: "the blue bag", start: { x: 0.1, y: 0.8 }, picture: "👜" },
  { id: "bell", label: "the bell", say: "bell", start: { x: 0.3, y: 0.8 }, picture: "🔔" },
];
const targets: SceneTarget[] = [
  { id: "on", label: "the bench", relation: "on", region: { x0: 0.5, y0: 0.2, x1: 0.9, y1: 0.4 } },
  { id: "under", label: "the bench", relation: "under", region: { x0: 0.5, y0: 0.5, x1: 0.9, y1: 0.7 } },
  { id: "duck", label: "the duck", relation: "to", region: { x0: 0.0, y0: 0.1, x1: 0.2, y1: 0.4 } },
];
const marks = { held: "Picked up" };

function Round({
  onSayName,
  check,
  initial = [],
  locked,
}: {
  onSayName?: (n: { kind: string; id: string; say: string }) => void;
  check?: React.ComponentProps<typeof SceneBoard>["check"];
  initial?: SceneMove[];
  locked?: boolean;
}) {
  const [log, setLog] = React.useState<SceneMove[]>(initial);
  return (
    <>
      <SceneBoard
        label="Put the bag under the bench"
        pieces={pieces}
        targets={targets}
        log={log}
        onMove={(m) => setLog((l) => [...l, m])}
        onSayName={onSayName}
        marks={marks}
        check={check}
        locked={locked}
      />
      <output aria-label="log">{JSON.stringify(log)}</output>
    </>
  );
}
const log = () => JSON.parse(screen.getByLabelText("log").textContent!) as SceneMove[];
const piece = (id: string) => document.querySelector(`[data-piece="${id}"]`) as HTMLElement;

describe("SceneBoard", () => {
  it("picks a piece up, puts it at a named target with the instruction's words, and logs the move", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Round />);
    await user.click(screen.getByRole("button", { name: "the blue bag" }));
    expect(screen.getByRole("button", { name: "the blue bag, picked up" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Put the blue bag under the bench" }));
    expect(log()).toEqual([{ piece: "bag", target: "under" }]);
    expect(screen.getByRole("button", { name: "the blue bag, under the bench" })).toBeInTheDocument();
  });

  it("puts a moved piece in its target's region, side by side with the others there, and a start spot before", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Round />);
    expect(piece("bag").style.left).toBe("10%");
    await user.click(screen.getByRole("button", { name: "the blue bag" }));
    await user.click(screen.getByRole("button", { name: "Put the blue bag on the bench" }));
    expect(piece("bag").style.left).toBe("70%");
    expect(piece("bag").style.top).toBe("30%");
    await user.click(screen.getByRole("button", { name: "the bell" }));
    await user.click(screen.getByRole("button", { name: "Put the bell on the bench" }));
    expect([piece("bag").style.left, piece("bell").style.left]).toEqual(["60%", "80%"]);
  });

  it("lets the targets be pressed only while a piece is held", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Round />);
    expect(screen.getByRole("button", { name: "to the duck" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "the bell" }));
    expect(screen.getByRole("button", { name: "Put the bell to the duck" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "the bell, picked up" }));
    expect(screen.getByRole("button", { name: "to the duck" })).toBeDisabled();
  });

  it("works by keyboard, and focus follows the piece to where it went", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Round />);
    screen.getByRole("button", { name: "the bell" }).focus();
    await user.keyboard("{Enter}");
    await user.tab();
    await user.keyboard("{Enter}");
    expect(log()).toEqual([{ piece: "bell", target: "on" }]);
    expect(screen.getByRole("button", { name: /^the bell, on the bench/ })).toHaveFocus();
  });

  it("moves a piece again as a correction, and the final pairs and order come from the log", async () => {
    const user = userEvent.setup();
    renderWithStrata(<Round />);
    for (const [who, where] of [
      ["the blue bag", "Put the blue bag on the bench"],
      ["the bell", "Put the bell to the duck"],
      ["the blue bag, on the bench", "Put the blue bag under the bench"],
    ] as const) {
      await user.click(screen.getByRole("button", { name: who }));
      await user.click(screen.getByRole("button", { name: where }));
    }
    expect(log()).toHaveLength(3);
    expect(scenePlacement(log())).toEqual({ bag: "under", bell: "duck" });
    expect(sceneOrder(log())).toEqual(["bell", "bag"]); // the bag was last moved last
  });

  it("drags a piece by pointer to a target and logs the drop; a drop on nothing logs nothing", () => {
    renderWithStrata(<Round />);
    const scene = document.querySelector("[data-scene]") as HTMLElement;
    scene.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 400,
      bottom: 300,
      width: 400,
      height: 300,
      x: 0,
      y: 0,
      toJSON() {},
    });
    // jsdom lays nothing out: every target's rectangle is given by hand, as a browser would measure it.
    for (const t of document.querySelectorAll("[data-target]"))
      t.getBoundingClientRect = () => ({
        left: 900,
        top: 900,
        right: 950,
        bottom: 950,
        width: 50,
        height: 50,
        x: 900,
        y: 900,
        toJSON() {},
      });
    const under = document.querySelector('[data-target="under"]') as HTMLElement;
    under.getBoundingClientRect = () => ({
      left: 200,
      top: 150,
      right: 360,
      bottom: 210,
      width: 160,
      height: 60,
      x: 200,
      y: 150,
      toJSON() {},
    });
    const press = piece("bag");
    fireEvent.pointerDown(press, { pointerId: 1, isPrimary: true, button: 0, clientX: 40, clientY: 240 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 100, clientY: 200 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 200 });
    expect(log()).toEqual([]);
    fireEvent.pointerDown(press, { pointerId: 2, isPrimary: true, button: 0, clientX: 40, clientY: 240 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 280, clientY: 180 });
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 280, clientY: 180 });
    expect(log()).toEqual([{ piece: "bag", target: "under" }]);
  });

  it("does not log a drag that ends on the target the piece is already at", () => {
    renderWithStrata(<Round initial={[{ piece: "bag", target: "under" }]} />);
    const scene = document.querySelector("[data-scene]") as HTMLElement;
    const rect = (l: number, t: number, w: number, h: number) =>
      ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h, x: l, y: t, toJSON() {} }) as DOMRect;
    scene.getBoundingClientRect = () => rect(0, 0, 400, 300);
    for (const t of document.querySelectorAll("[data-target]")) t.getBoundingClientRect = () => rect(900, 900, 50, 50);
    (document.querySelector('[data-target="under"]') as HTMLElement).getBoundingClientRect = () =>
      rect(200, 150, 160, 60);
    fireEvent.pointerDown(piece("bag"), { pointerId: 1, isPrimary: true, button: 0, clientX: 280, clientY: 180 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: 190 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: 190 });
    expect(log()).toEqual([{ piece: "bag", target: "under" }]);
  });

  it("a drag let go over the region the piece is already in, where regions overlap, stays there", () => {
    renderWithStrata(<Round initial={[{ piece: "bag", target: "under" }]} />);
    const rect = (l: number, t: number, w: number, h: number) =>
      ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h, x: l, y: t, toJSON() {} }) as DOMRect;
    (document.querySelector("[data-scene]") as HTMLElement).getBoundingClientRect = () => rect(0, 0, 400, 300);
    for (const t of document.querySelectorAll("[data-target]")) t.getBoundingClientRect = () => rect(900, 900, 50, 50);
    // "under" is drawn after "on", so it is on top of it where they overlap.
    (document.querySelector('[data-target="on"]') as HTMLElement).getBoundingClientRect = () => rect(200, 150, 160, 60);
    (document.querySelector('[data-target="under"]') as HTMLElement).getBoundingClientRect = () =>
      rect(200, 150, 160, 60);
    fireEvent.pointerDown(piece("bag"), { pointerId: 1, isPrimary: true, button: 0, clientX: 280, clientY: 180 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 300, clientY: 190 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: 190 });
    expect(log()).toEqual([{ piece: "bag", target: "under" }]);
  });

  it("asks the app to say a name when a piece is picked up", async () => {
    const said: string[] = [];
    renderWithStrata(<Round onSayName={(n) => said.push(`${n.kind}:${n.say}`)} />);
    // By keyboard, so no pointer comes over it first: the pick-up is what says the name.
    screen.getByRole("button", { name: "the bell" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(said).toEqual(["piece:bell"]);
  });

  it("says a name once for a mouse click: the pointer coming over it did, the pick-up does not", async () => {
    const said: string[] = [];
    renderWithStrata(<Round onSayName={(n) => said.push(`${n.kind}:${n.say}`)} />);
    await userEvent.click(screen.getByRole("button", { name: "the bell" }));
    expect(said).toEqual(["piece:bell"]);
  });

  it("keeps the Check greyed until every named piece has been moved once", async () => {
    const user = userEvent.setup();
    const onCheck = vi.fn();
    renderWithStrata(<Round check={{ label: "Check", onCheck, untilMoved: true }} />);
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "the blue bag" }));
    await user.click(screen.getByRole("button", { name: "Put the blue bag on the bench" }));
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled(); // one piece still not moved
    await user.click(screen.getByRole("button", { name: "the bell" }));
    await user.click(screen.getByRole("button", { name: "Put the bell on the bench" }));
    expect(screen.getByRole("button", { name: "Check" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(onCheck).toHaveBeenCalledTimes(1);
  });

  it("is ready at once without untilMoved, and a locked board moves nothing", () => {
    const { unmount } = renderWithStrata(<Round check={{ label: "Check", onCheck: () => {} }} />);
    expect(screen.getByRole("button", { name: "Check" })).toBeEnabled();
    unmount();
    renderWithStrata(<Round locked />);
    expect(screen.getByRole("button", { name: "the bell" })).toBeDisabled();
  });
});

describe("scenePlacement and sceneOrder", () => {
  it("take the last move of each piece, ordered by when it was made", () => {
    const moves: SceneMove[] = [
      { piece: "a", target: "x" },
      { piece: "b", target: "y" },
      { piece: "a", target: "z" },
    ];
    expect(scenePlacement(moves)).toEqual({ a: "z", b: "y" });
    expect(sceneOrder(moves)).toEqual(["b", "a"]);
    expect(sceneOrder([])).toEqual([]);
  });
});
