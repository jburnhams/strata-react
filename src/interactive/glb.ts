// What the physics needs of a GLB, read from the file itself and so owed to no renderer: each node's place in the world
// as the file stands, and its mesh's corners.

export type Vec = [number, number, number];
export type Quat = [number, number, number, number];
/** A node's place: where, how turned and how scaled, in the world. */
export type Place = { at: Vec; turn: Quat; scale: Vec };

type Node = {
  name?: string;
  children?: number[];
  mesh?: number;
  translation?: Vec;
  rotation?: Quat;
  scale?: Vec;
  matrix?: number[];
};
type Accessor = { bufferView?: number; byteOffset?: number; count: number; componentType: number; type: string };
type Json = {
  nodes?: Node[];
  meshes?: { primitives: { attributes: { POSITION?: number } }[] }[];
  accessors?: Accessor[];
  bufferViews?: { byteOffset?: number; byteStride?: number }[];
};

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const times = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const inverse = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
export const turned = (v: Vec, q: Quat): Vec => {
  const axis: Vec = [q[0], q[1], q[2]];
  const t = scale(cross(axis, v), 2);
  return add(add(v, scale(t, q[3])), cross(axis, t));
};

/** A column-major matrix without shear, taken apart. */
function apart(m: number[]): Place {
  const size = [0, 4, 8].map((i) => Math.hypot(m[i]!, m[i + 1]!, m[i + 2]!)) as Vec;
  // A mirrored matrix has its flip put on x, so that what is left is a turn.
  if (dot(cross([m[0]!, m[1]!, m[2]!], [m[4]!, m[5]!, m[6]!]), [m[8]!, m[9]!, m[10]!]) < 0) size[0] = -size[0];
  const [a, b, c, d, e, f, g, h, i] = [0, 4, 8, 1, 5, 9, 2, 6, 10].map((k, n) => m[k]! / size[n % 3]!) as number[] & {
    length: 9;
  };
  const w = Math.sqrt(Math.max(0, 1 + a! + e! + i!)) / 2;
  const x = Math.sqrt(Math.max(0, 1 + a! - e! - i!)) / 2;
  const y = Math.sqrt(Math.max(0, 1 - a! + e! - i!)) / 2;
  const z = Math.sqrt(Math.max(0, 1 - a! - e! + i!)) / 2;
  const turn: Quat = [Math.sign(h! - f!) * x || x, Math.sign(c! - g!) * y || y, Math.sign(d! - b!) * z || z, w];
  return { at: [m[12]!, m[13]!, m[14]!], turn, scale: size };
}

export function readGlb(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length))) as Json;
  const data = 20 + length + 8; // the binary chunk, past its own header
  const nodes = json.nodes ?? [];
  const places: Place[] = [];
  const children = new Set(nodes.flatMap((n) => n.children ?? []));
  const walk = (i: number, above: Place) => {
    const node = nodes[i]!;
    const own = node.matrix
      ? apart(node.matrix)
      : {
          at: node.translation ?? ([0, 0, 0] as Vec),
          turn: node.rotation ?? ([0, 0, 0, 1] as Quat),
          scale: node.scale ?? ([1, 1, 1] as Vec),
        };
    const place: Place = {
      at: point(above, own.at),
      turn: times(above.turn, own.turn),
      scale: [above.scale[0] * own.scale[0], above.scale[1] * own.scale[1], above.scale[2] * own.scale[2]],
    };
    places[i] = place;
    for (const child of node.children ?? []) walk(child, place);
  };
  nodes.forEach((_, i) => {
    if (!children.has(i)) walk(i, { at: [0, 0, 0], turn: [0, 0, 0, 1], scale: [1, 1, 1] });
  });

  /** The corners of a node's own mesh, in the world. */
  const corners = (i: number): Vec[] => {
    const mesh = json.meshes?.[nodes[i]?.mesh ?? -1];
    return (mesh?.primitives ?? []).flatMap((p) => {
      const accessor = json.accessors?.[p.attributes.POSITION ?? -1];
      if (!accessor) return [];
      // Positions are floats by the specification; a compressed file is not read, here as by the loader.
      if (accessor.componentType !== 5126) throw new Error("The model's positions are not plain numbers.");
      const from = json.bufferViews![accessor.bufferView!]!;
      const start = data + (from.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
      const stride = from.byteStride ?? 12;
      return Array.from({ length: accessor.count }, (_, k): Vec => {
        const at = start + k * stride;
        const local: Vec = [view.getFloat32(at, true), view.getFloat32(at + 4, true), view.getFloat32(at + 8, true)];
        return point(places[i]!, local);
      });
    });
  };
  return { places, corners };
}

/** A point of a node's own, in the world. */
export const point = ({ at, turn, scale: s }: Place, p: Vec): Vec =>
  add(at, turned([p[0] * s[0], p[1] * s[1], p[2] * s[2]], turn));
