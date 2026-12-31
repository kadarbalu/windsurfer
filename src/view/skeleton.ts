import * as THREE from 'three';

const [y, z, x] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const axes = new THREE.Matrix4();

/** The turn that brings the y axis onto `along`, and the z axis as near to `side` as it can. */
export function facingTurn(along: THREE.Vector3, side: THREE.Vector3) {
  y.copy(along).normalize();
  z.copy(side).addScaledVector(y, -side.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(axes.makeBasis(x.crossVectors(y, z), y, z));
}

/**
 * Works out how something turned from how it rests, given two directions that belong to it: where they
 * point at rest, and later where they point now. The first is met exactly, the second as nearly as it can be.
 */
export function turnFromRest(restAlong: THREE.Vector3, restSide: THREE.Vector3) {
  const undone = facingTurn(restAlong, restSide).invert();
  return (along: THREE.Vector3, side: THREE.Vector3) => facingTurn(along, side).multiply(undone);
}

/** How much of its length a bent limb spans at most, so that its joint always has a side to bend to. */
const STRAIGHTEST = 0.998;

/** Where the joint goes between two bones of the given lengths that reach from `from` to `to`, bent towards `towards`. */
export function bendBetween(from: THREE.Vector3, to: THREE.Vector3, upper: number, lower: number, towards: THREE.Vector3) {
  const line = to.clone().sub(from);
  const distance = THREE.MathUtils.clamp(line.length(), Math.abs(upper - lower) + 0.01, (upper + lower) * STRAIGHTEST);
  line.normalize();
  const side = towards.clone().addScaledVector(line, -towards.dot(line)).normalize();
  const along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance);
  const joint = from.clone().addScaledVector(line, along).addScaledVector(side, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)));
  // Out of reach, the limb ends on the way there.
  return { joint, end: from.clone().addScaledVector(line, distance), side };
}

/**
 * The bones below `figure`, turned and placed in its frame whatever the bones above them do. It is made while
 * they rest and `figure` has not been put anywhere yet.
 */
export function createSkeleton(figure: THREE.Object3D) {
  figure.updateMatrixWorld(true);
  const bones = new Map<string, { bone: THREE.Bone; at: THREE.Vector3; turn: THREE.Quaternion; local: THREE.Quaternion; intoParent: THREE.Matrix4 }>();
  figure.traverse((bone) => {
    if (!(bone instanceof THREE.Bone)) return;
    const at = bone.getWorldPosition(new THREE.Vector3());
    const turn = bone.getWorldQuaternion(new THREE.Quaternion());
    const intoParent = bone.parent!.matrixWorld.clone().invert();
    bones.set(bone.name, { bone, at, turn, local: bone.quaternion.clone(), intoParent });
  });
  const find = (name: string) => {
    const found = bones.get(name);
    if (!found) throw new Error(`the windsurfer's skeleton has no bone called ${name}`);
    return found;
  };
  /** How everything above a bone is turned. */
  const turnAbove = (bone: THREE.Object3D, out = new THREE.Quaternion()) => {
    out.identity();
    for (let above = bone.parent; above && above !== figure; above = above.parent) out.premultiply(above.quaternion);
    return out;
  };
  const above = new THREE.Quaternion();
  const about = new THREE.Vector3();

  return {
    bone: (name: string) => find(name).bone,
    /** Where a bone begins at rest. */
    restingAt: (name: string): THREE.Vector3 => find(name).at,
    /** From where one bone begins at rest to where another does. */
    restingFrom: (from: string, to: string) => find(to).at.clone().sub(find(from).at),
    /** Where a bone begins now. */
    placeOf(name: string) {
      const { bone } = find(name);
      const at = bone.position.clone();
      for (let parent = bone.parent; parent && parent !== figure; parent = parent.parent) {
        at.multiply(parent.scale).applyQuaternion(parent.quaternion).add(parent.position);
      }
      return at;
    },
    /** Moves a bone to a place. Only for one whose parents never move. */
    place(name: string, at: THREE.Vector3) {
      const { bone, intoParent } = find(name);
      bone.position.copy(at).applyMatrix4(intoParent);
    },
    /** Turns a bone away from how it rests. */
    turn(name: string, turn: THREE.Quaternion) {
      const { bone, turn: rest } = find(name);
      bone.quaternion.copy(turnAbove(bone, above).invert()).multiply(turn).multiply(rest);
    },
    /** Bends a bone by `angle` from how it rests on the one above it, about an axis given as everything rests. */
    bend(name: string, axis: THREE.Vector3, angle: number) {
      const { bone, turn, local } = find(name);
      about.copy(axis).applyQuaternion(above.copy(turn).invert());
      bone.quaternion.copy(local).multiply(above.setFromAxisAngle(about, angle));
    },
  };
}

export type Skeleton = ReturnType<typeof createSkeleton>;
