import * as THREE from 'three';

interface SheetOptions {
  /** Whether the last point of each row joins up with the first. */
  readonly ring?: boolean;
  /** Numbers that go with each point for the shaders, by attribute name. */
  readonly extra?: Readonly<Record<string, readonly (readonly number[])[][]>>;
}

/**
 * A smooth surface through rows of equally many points. It shows its front to whoever sees
 * the rows run to the right and follow each other upwards.
 */
export function createSheet(rows: readonly (readonly THREE.Vector3[])[], { ring = false, extra = {} }: SheetOptions = {}) {
  const wide = rows[0]!.length;
  const indices: number[] = [];
  for (let i = 0; i + 1 < rows.length; i++) {
    for (let j = 0; j < (ring ? wide : wide - 1); j++) {
      const next = (j + 1) % wide;
      const [a, b, c, d] = [i * wide + j, i * wide + next, (i + 1) * wide + j, (i + 1) * wide + next];
      indices.push(a, b, d, a, d, c);
    }
  }
  const sheet = new THREE.BufferGeometry().setFromPoints(rows.flat());
  sheet.setIndex(indices);
  for (const [name, values] of Object.entries(extra)) {
    sheet.setAttribute(name, new THREE.Float32BufferAttribute(values.flat(2), values[0]![0]!.length));
  }
  sheet.computeVertexNormals();
  return sheet;
}

/** `count` + 1 even steps from `from` to `to`, both included. */
export const steps = (from: number, to: number, count: number) =>
  Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
