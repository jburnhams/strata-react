import * as React from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { SceneViewport, useOrbitCamera, type SceneFrame } from "../src/scene";

// Issue #370: a frame for a 3D scene the app draws. The scene here is a coloured cube and a floor grid
// on a 2D canvas (no library): the point is that the app's `surface` is this small, and everything
// around it (pointer, wheel, keys, reset, resize, the words) is the viewport's. Resting
// stories are baselines, drawn in Chromium; the ones that move are skipped by the visual suite.

const meta = { title: "Data/SceneViewport", parameters: { layout: "padded" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

// A unit cube from 12 triangles (a colour per face), then the grid lines of a floor at y = -1.
function geometry() {
  const faces: [number[][], number[]][] = [
    [
      [
        [-1, -1, 1],
        [1, -1, 1],
        [1, 1, 1],
        [-1, 1, 1],
      ],
      [0.78, 0.28, 0.2],
    ],
    [
      [
        [1, -1, -1],
        [-1, -1, -1],
        [-1, 1, -1],
        [1, 1, -1],
      ],
      [0.2, 0.42, 0.72],
    ],
    [
      [
        [-1, 1, 1],
        [1, 1, 1],
        [1, 1, -1],
        [-1, 1, -1],
      ],
      [0.9, 0.7, 0.2],
    ],
    [
      [
        [-1, -1, -1],
        [1, -1, -1],
        [1, -1, 1],
        [-1, -1, 1],
      ],
      [0.35, 0.35, 0.4],
    ],
    [
      [
        [1, -1, 1],
        [1, -1, -1],
        [1, 1, -1],
        [1, 1, 1],
      ],
      [0.25, 0.6, 0.4],
    ],
    [
      [
        [-1, -1, -1],
        [-1, -1, 1],
        [-1, 1, 1],
        [-1, 1, -1],
      ],
      [0.55, 0.3, 0.6],
    ],
  ];
  const tri: number[] = [];
  for (const [q, c] of faces) for (const i of [0, 1, 2, 0, 2, 3]) tri.push(...q[i]!, ...c);
  const lines: number[] = [];
  for (let i = -6; i <= 6; i++) {
    const c = i === 0 ? [0.7, 0.7, 0.75] : [0.45, 0.47, 0.5];
    lines.push(i, -1, -6, ...c, i, -1, 6, ...c, -6, -1, i, ...c, 6, -1, i, ...c);
  }
  return { tri: new Float32Array(tri), lines: new Float32Array(lines) };
}

type Point = [number, number, number];

/** A world point on the canvas and its depth, or null when it is behind the eye. */
function project({ viewProjection: m, width, height }: SceneFrame, [x, y, z]: Point) {
  const at = (row: number) => m[row]! * x + m[4 + row]! * y + m[8 + row]! * z + m[12 + row]!;
  const w = at(3);
  return w <= 0.1 ? null : { x: (at(0) / w + 1) * (width / 2), y: (1 - at(1) / w) * (height / 2), depth: w };
}

function useScene() {
  const data = React.useMemo(geometry, []);
  return React.useCallback(
    (canvas: HTMLCanvasElement, frame: SceneFrame) => {
      canvas.width = frame.width;
      canvas.height = frame.height;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "rgb(31 33 41)";
      ctx.fillRect(0, 0, frame.width, frame.height);
      const corners = (values: Float32Array, i: number, n: number) =>
        Array.from({ length: n }, (_, k) => {
          const o = (i + k) * 6;
          return project(frame, [values[o]!, values[o + 1]!, values[o + 2]!]);
        });
      const colour = (values: Float32Array, i: number) =>
        `rgb(${[3, 4, 5].map((k) => Math.round(values[i * 6 + k]! * 255)).join(" ")})`;
      const draw = (points: { x: number; y: number }[], paint: string, fill: boolean) => {
        ctx.beginPath();
        points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.strokeStyle = ctx.fillStyle = paint;
        if (fill) ctx.fill();
        ctx.stroke();
      };
      // The floor, then the cube's triangles from the furthest: enough for one cube that stands on nothing.
      for (let i = 0; i < data.lines.length / 6; i += 2) {
        const [a, b] = corners(data.lines, i, 2);
        if (a && b) draw([a, b], colour(data.lines, i), false);
      }
      Array.from({ length: data.tri.length / 18 }, (_, t) => ({ i: t * 3, points: corners(data.tri, t * 3, 3) }))
        .flatMap(({ i, points }) =>
          points.every((p) => p !== null) ? [{ i, points, depth: points.reduce((d, p) => d + p.depth, 0) }] : [],
        )
        .sort((a, b) => b.depth - a.depth)
        .forEach(({ i, points }) => draw(points, colour(data.tri, i), true));
    },
    [data],
  );
}

function Scene({
  mode,
  yaw = 35,
  pitch = 25,
  distance = 7,
  fly,
}: {
  mode?: "orbit" | "fly";
  yaw?: number;
  pitch?: number;
  distance?: number;
  fly?: boolean;
}) {
  const { camera, setCamera, home } = useOrbitCamera(
    fly ? { target: [0, 0.5, -6], distance: 0, yaw: 180, pitch: 0 } : { distance, yaw, pitch },
    { minDistance: 1.5, maxDistance: 30 },
  );
  const surface = useScene();
  return (
    <SceneViewport
      label="Cube and floor"
      className="max-w-3xl"
      camera={camera}
      onCameraChange={setCamera}
      home={home}
      mode={mode}
      limits={fly ? { minDistance: 0 } : { minDistance: 1.5, maxDistance: 30 }}
      surface={surface}
    />
  );
}

/** Orbiting a cube from the front, a quarter up. Drag to orbit, right drag or Shift to pan, Ctrl/Cmd and the wheel (or a pinch) to zoom; arrows, `+` `-` and `0` from the keyboard; a plain wheel scrolls the page. The canvas is named by where it looks. */
export const Orbit: Story = { render: () => <Scene /> };

/** The same scene from the side and above. */
export const FromAbove: Story = { render: () => <Scene yaw={-70} pitch={55} distance={9} /> };

/** A fly camera, for a walkthrough: the eye is the camera. Drag looks, so do the arrows, W A S D walk, Q and E go down and up, Shift is faster. Interactive. */
export const Fly: Story = { tags: ["no-visual"], render: () => <Scene mode="fly" fly /> };
