import * as THREE from 'three';

/** The head at rest, in the model's own metres. */
export interface Scalp {
  /** The skin where a level line towards `inside` first meets it, and how much it moves with each of `bones`. */
  skinTowards(inside: THREE.Vector3, from: THREE.Vector3): { readonly at: THREE.Vector3; readonly weights: readonly number[] };
  /** What moves the skin of the head and neck. The head itself is the first. */
  readonly bones: readonly THREE.Bone[];
}

/** Nothing below this belongs to the head, in the model's own metres. */
const LOWEST = 1.55;

/** Finds the way around the skin of the resting head, whose model is drawn at `scale`. */
export function createScalp(skin: THREE.SkinnedMesh, bones: readonly THREE.Bone[], scale: number): Scalp {
  const { geometry } = skin;
  const points = Array.from({ length: geometry.getAttribute('position').count }, (_, i) =>
    skin.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(skin.matrixWorld).divideScalar(scale),
  );
  const corners = [...geometry.getIndex()!.array];
  const head = new THREE.BufferGeometry().setFromPoints(points);
  head.setIndex(corners.filter((_, i) => points[corners[i - (i % 3)]!]!.y > LOWEST));
  const surface = new THREE.Mesh(head, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));

  const skinIndex = geometry.getAttribute('skinIndex');
  const skinWeight = geometry.getAttribute('skinWeight');
  /** How much a corner moves with each of `bones`. */
  const weightsOf = (corner: number) =>
    bones.map((bone) => {
      const at = skin.skeleton.bones.indexOf(bone);
      return [0, 1, 2, 3].reduce((sum, i) => sum + (skinIndex.getComponent(corner, i) === at ? skinWeight.getComponent(corner, i) : 0), 0);
    });

  const ray = new THREE.Raycaster();
  return {
    bones,
    skinTowards(inside, from) {
      ray.set(from, inside.clone().sub(from).normalize());
      const [hit] = ray.intersectObject(surface);
      if (!hit?.face) throw new Error('the windsurfer has no skin where the hair should grow');
      const { a, b, c } = hit.face;
      const shares = THREE.Triangle.getBarycoord(hit.point, points[a]!, points[b]!, points[c]!, new THREE.Vector3())!.toArray();
      const weights = [a, b, c].map(weightsOf);
      const blended = bones.map((_, i) => weights.reduce((sum, corner, j) => sum + corner[i]! * shares[j]!, 0));
      const total = blended.reduce((sum, weight) => sum + weight, 0);
      return { at: hit.point, weights: blended.map((weight) => weight / total) };
    },
  };
}
