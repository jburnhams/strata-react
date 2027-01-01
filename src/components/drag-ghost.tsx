import * as React from "react";
import { createPortal } from "react-dom";
import type { PickPlace } from "./use-pick-place";

// The copy of a thing that follows the finger while `usePickPlace` drags it, and that flies home when it is let go
// nowhere. The MEP boards that move things need it: a drag that shows nothing moving reads as a failed tap. Kept apart
// from the hook so a board that moves its own art (`PlaceBoard`) is not changed. Decoration only (`aria-hidden`): the
// moved thing is reported by the board's own names. Drawn on the page's body: `fixed` is measured from the nearest
// transformed ancestor, so inside a board an app has scaled to fit the screen the copy was off the finger. There it has lost that scale, so it is given it back.
// A page in full screen shows only what is inside the full-screen element, so then the copy goes there. The return is a CSS transition, so reduced motion ends it at once.

/** A drop that missed: what, from where the pointer let go, to where the thing sits. */
export type DragReturn = { id: string; x: number; y: number; toX: number; toY: number; w: number; h: number };

/** The return of a missed drag, from `usePickPlace`'s `onMiss`. */
export function dragReturn(id: string, at: { x: number; y: number }, from: DOMRect): DragReturn {
  return { id, ...at, toX: from.left + from.width / 2, toY: from.top + from.height / 2, w: from.width, h: from.height };
}

const COPY = "pointer-events-none fixed top-0 left-0 layer-overlay flex items-center justify-center";

const layer = () => document.fullscreenElement ?? document.body;

/** The picture at the size its board is drawn, in a box already that size. */
function Scaled({ w, h, scale, children }: { w: number; h: number; scale: number; children: React.ReactNode }) {
  if (Math.abs(scale - 1) < 0.01) return <>{children}</>;
  return (
    <span className="flex shrink-0 items-center justify-center" style={{ width: w / scale, height: h / scale, scale }}>
      {children}
    </span>
  );
}

function Homing({ back, onDone, children }: { back: DragReturn; onDone: () => void; children: React.ReactNode }) {
  const [gone, setGone] = React.useState(false);
  const done = React.useRef(onDone);
  done.current = onDone;
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => setGone(true));
    // A transition that never runs (reduced motion, nothing to move) sends no `transitionend`.
    const timer = setTimeout(() => done.current(), 500);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);
  const [x, y] = gone ? [back.toX, back.toY] : [back.x, back.y];
  return createPortal(
    <span
      aria-hidden
      data-drag-return={back.id}
      className={COPY}
      onTransitionEnd={() => done.current()}
      style={{
        width: back.w,
        height: back.h,
        translate: `${x - back.w / 2}px ${y - back.h / 2}px`,
        transition: "translate var(--motion-spatial) var(--ease-effects)",
      }}
    >
      {children}
    </span>,
    layer(),
  );
}

/** The dragged copy under the finger (lifted), or the copy flying home after a miss. */
export function DragGhost({
  drag,
  back,
  onReturned,
  children,
}: {
  drag: PickPlace["drag"];
  back?: DragReturn | null;
  onReturned?: () => void;
  /** The picture of a source. */
  children: (id: string) => React.ReactNode;
}) {
  const scale = React.useRef(1); // a return follows the drag it ends, so it is drawn at that drag's
  if (drag) scale.current = drag.scale;
  if (drag)
    return createPortal(
      <span
        aria-hidden
        data-drag-ghost={drag.id}
        className={`${COPY} scale-110`}
        style={{ width: drag.w, height: drag.h, translate: `${drag.x - drag.w / 2}px ${drag.y - drag.h / 2}px` }}
      >
        <Scaled w={drag.w} h={drag.h} scale={drag.scale}>
          {children(drag.id)}
        </Scaled>
      </span>,
      layer(),
    );
  if (!back) return null;
  return (
    <Homing key={`${back.id}:${back.x}:${back.y}`} back={back} onDone={() => onReturned?.()}>
      <Scaled w={back.w} h={back.h} scale={scale.current}>
        {children(back.id)}
      </Scaled>
    </Homing>
  );
}
