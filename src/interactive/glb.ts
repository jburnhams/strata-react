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

type Matrix = number[];
const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** Column-major `a` after `b`. */
const after = (a: Matrix, b: Matrix): Matrix =>
  b.map((_, k) => [0, 1, 2, 3].reduce((sum, i) => sum + a[i * 4 + (k % 4)]! * b[k - (k % 4) + i]!, 0));
const through = (m: Matrix, p: Vec): Vec =>
  [0, 1, 2].map((i) => m[i]! * p[0] + m[4 + i]! * p[1] + m[8 + i]! * p[2] + m[12 + i]!) as Vec;

/** A node's own matrix, from its matrix or its translation, rotation and scale. */
function own({ matrix, translation: t = [0, 0, 0], rotation = [0, 0, 0, 1], scale: s = [1, 1, 1] }: Node): Matrix {
  if (matrix) return matrix;
  const axes = [
    turned([s[0], 0, 0], rotation),
    turned([0, s[1], 0], rotation),
    turned([0, 0, s[2]], rotation),
  ] as const;
  return [...axes[0], 0, ...axes[1], 0, ...axes[2], 0, ...t, 1];
}

/** A turn matrix as a quaternion, worked from its largest part so that half turns keep their signs. */
function quat([a, d, g, b, e, h, c, f, i]: number[]): Quat {
  const trace = a! + e! + i!;
  if (trace > 0) {
    const s = 2 * Math.sqrt(1 + trace);
    return [(h! - f!) / s, (c! - g!) / s, (d! - b!) / s, s / 4];
  }
  if (a! >= e! && a! >= i!) {
    const s = 2 * Math.sqrt(1 + a! - e! - i!);
    return [s / 4, (b! + d!) / s, (c! + g!) / s, (h! - f!) / s];
  }
  if (e! >= i!) {
    const s = 2 * Math.sqrt(1 - a! + e! - i!);
    return [(b! + d!) / s, s / 4, (f! + h!) / s, (c! - g!) / s];
  }
  const s = 2 * Math.sqrt(1 - a! - e! + i!);
  return [(c! + g!) / s, (f! + h!) / s, s / 4, (d! - b!) / s];
}

/** A column-major matrix taken apart. A shear (a turned child of an unevenly scaled parent) is dropped. */
function apart(m: Matrix): Place {
  const size = [0, 4, 8].map((i) => Math.hypot(m[i]!, m[i + 1]!, m[i + 2]!)) as Vec;
  // A mirrored matrix has its flip put on x, so that what is left is a turn.
  if (dot(cross([m[0]!, m[1]!, m[2]!], [m[4]!, m[5]!, m[6]!]), [m[8]!, m[9]!, m[10]!]) < 0) size[0] = -size[0];
  // By columns, as `quat` reads it: a d g is the first.
  const turn = quat([0, 1, 2, 4, 5, 6, 8, 9, 10].map((k, n) => m[k]! / size[Math.floor(n / 3)]!));
  return { at: [m[12]!, m[13]!, m[14]!], turn, scale: size };
}

export function readGlb(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length))) as Json;
  const data = 20 + length + 8; // the binary chunk, past its own header
  const nodes = json.nodes ?? [];
  const places: Place[] = [];
  const matrices: Matrix[] = [];
  const children = new Set(nodes.flatMap((n) => n.children ?? []));
  const walk = (i: number, above: Matrix) => {
    const matrix = after(above, own(nodes[i]!));
    matrices[i] = matrix;
    places[i] = apart(matrix);
    for (const child of nodes[i]!.children ?? []) walk(child, matrix);
  };
  nodes.forEach((_, i) => {
    if (!children.has(i)) walk(i, IDENTITY);
  });

  /** A point of a node's own, in the world. */
  const point = (i: number, p: Vec): Vec => through(matrices[i]!, p);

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
        return point(i, local);
      });
    });
  };
  return { places, corners, point };
}
