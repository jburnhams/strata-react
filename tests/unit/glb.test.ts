import { expect, test } from "vite-plus/test";
import { readGlb, turned, type Vec } from "../../src/interactive/glb";

const glb = (nodes: object[]) => {
  const json = new TextEncoder().encode(JSON.stringify({ nodes }));
  const bytes = new Uint8Array(20 + json.length);
  new DataView(bytes.buffer).setUint32(12, json.length, true);
  bytes.set(json, 20);
  return bytes;
};
const near = (got: Vec, want: Vec) => want.forEach((v, i) => expect(got[i]).toBeCloseTo(v));

test("a half turn written as a matrix keeps which way round its parts go", () => {
  // Rows (0 -1 0), (-1 0 0), (0 0 -1): every difference across the middle is nought.
  const { places } = readGlb(glb([{ matrix: [0, -1, 0, 0, -1, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1] }]));
  near(turned([1, 0, 0], places[0]!.turn), [0, -1, 0]);
});

test("a turned child of an unevenly scaled parent stands where the matrices put it", () => {
  const half = Math.SQRT1_2;
  const { point } = readGlb(glb([{ scale: [2, 1, 1], children: [1] }, { rotation: [0, 0, half, half] }]));
  near(point(1, [1, 0, 0]), [0, 1, 0]);
});
