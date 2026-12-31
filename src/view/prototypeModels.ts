// PROTOTYPE, throwaway (issue #36): two downloaded bodies on the rig beside today's windsurfer,
// switchable with `?model=` and the bar at the bottom. Not code to merge.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { SailColours } from './sails';

export const MODELS = ['today', 'quaternius', 'makehuman'] as const;
export type ModelName = (typeof MODELS)[number];

/** What today's windsurfer works out each frame, handed on to a skeleton. */
export interface Joints {
  readonly hips: THREE.Vector3;
  readonly chest: THREE.Vector3;
  readonly shoulders: THREE.Vector3;
  readonly facing: THREE.Vector3;
  readonly look: THREE.Euler;
  readonly boom: THREE.Vector3;
  readonly mast: THREE.Vector3;
  /** Left, right. */
  readonly sides: readonly {
    readonly knee: THREE.Vector3;
    readonly ankle: THREE.Vector3;
    readonly toes: THREE.Vector3;
    readonly elbow: THREE.Vector3;
    readonly grip: THREE.Vector3;
    onMast: number;
  }[];
}

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const createJoints = (): Joints => ({
  hips: v(), chest: v(), shoulders: v(), facing: v(), look: new THREE.Euler(), boom: v(0, 0, 1), mast: v(0, 1, 0),
  sides: [0, 1].map(() => ({ knee: v(), ankle: v(), toes: v(), elbow: v(), grip: v(), onMast: 0 })),
});

interface Fit {
  readonly url: string;
  readonly scale: number;
  /** Multiplies the skin texture. */
  readonly skin: number;
  /** Raises the hips above today's, because these legs are longer. */
  readonly raise: number;
  /** Eye height, in the model's own metres. */
  readonly eyes: number;
}
const FITS: Record<Exclude<ModelName, 'today'>, Fit> = {
  quaternius: { url: new URL('../../prototype/models/quaternius.glb', import.meta.url).href, scale: 0.92, skin: 0xffffff, raise: 0.11, eyes: 1.686 },
  makehuman: { url: new URL('../../prototype/models/makehuman.glb', import.meta.url).href, scale: 0.92, skin: 0xdcc09c, raise: 0.11, eyes: 1.688 },
};

/** The turn that takes `along` to the y axis and `side`, as nearly as it can, to the z axis, undone. */
function frame(along: THREE.Vector3, side: THREE.Vector3) {
  const y = along.clone().normalize();
  const z = side.clone().addScaledVector(y, -side.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v().crossVectors(y, z), y, z));
}

const ball = (size: readonly [number, number, number], at: readonly [number, number, number], turned = 0) =>
  new THREE.SphereGeometry(1, 20, 14).scale(...size).rotateY(turned).translate(...at);

/** Today's cap, hair and sunglasses, copied from head.ts, in the frame of today's head. */
function createHeadgear(cap: THREE.Material, brim: THREE.Material) {
  const hat = new THREE.Group();
  const crown = new THREE.SphereGeometry(0.128, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  hat.add(new THREE.Mesh(mergeGeometries([crown.scale(0.92, 0.94, 1.02).rotateX(0.1).translate(0, 0.043, 0.01), ball([0.013, 0.007, 0.013], [0, 0.163, 0.022])]), cap));
  const outline = new THREE.Shape();
  outline.absellipse(0, 0, 0.1, 0.13, 0, Math.PI, false, 0);
  const peak = new THREE.ExtrudeGeometry(outline, { depth: 0.006, bevelSize: 0.005, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 20 });
  peak.rotateX(Math.PI / 2 + 0.38);
  const points = peak.getAttribute('position');
  for (let i = 0; i < points.count; i++) points.setY(i, points.getY(i) - 2.4 * points.getX(i) ** 2);
  peak.computeVertexNormals();
  hat.add(new THREE.Mesh(peak.translate(0, 0.046, 0.088), brim));
  hat.add(new THREE.Mesh(ball([0.092, 0.07, 0.07], [0, -0.012, 0.052]), new THREE.MeshStandardMaterial({ color: 0x4a2c1b, roughness: 0.75 })));
  const dark = new THREE.MeshStandardMaterial({ color: 0x15202b, roughness: 0.25 });
  const arms = [-1, 1].map((s) => new THREE.BoxGeometry(0.006, 0.01, 0.1).rotateY(s * 0.17).translate(s * 0.094, 0.022, -0.035));
  const lenses = [-1, 1].map((s) => ball([0.034, 0.025, 0.014], [s * 0.043, 0.018, -0.098], s * -0.42));
  const glasses = new THREE.Mesh(mergeGeometries([...lenses, ...arms, new THREE.BoxGeometry(0.03, 0.008, 0.008).translate(0, 0.024, -0.112)]), dark);
  return { hat, glasses };
}

const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const UP = v(0, 1, 0);

async function loadModel({ url, scale, skin, raise, eyes }: Fit) {
  const { scene } = await new GLTFLoader().loadAsync(url);
  const figure = new THREE.Group();
  scene.scale.setScalar(scale);
  figure.add(scene);
  figure.updateMatrixWorld(true);

  const materials: Record<string, THREE.MeshStandardMaterial> = {};
  const meshes: THREE.SkinnedMesh[] = [];
  const bones = new Map<string, THREE.Object3D>();
  scene.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) {
      o.frustumCulled = false;
      const m = o.material as THREE.MeshStandardMaterial;
      m.roughness = 0.75;
      m.metalness = 0;
      materials[m.name] = m;
      meshes.push(o);
    } else bones.set(o.name.toLowerCase(), o);
  });
  materials.skin!.color.set(skin);
  materials.shorts!.color.set(0x1d3550);
  materials.harness!.color.set(0x22262b);
  const cap = new THREE.MeshStandardMaterial({ roughness: 0.75 });
  const brim = new THREE.MeshStandardMaterial({ roughness: 0.75 });

  const bone = (name: string) => bones.get(name)!;
  // How everything stands before it is posed.
  const rest = new Map<THREE.Object3D, { at: THREE.Vector3; turn: THREE.Quaternion; local: THREE.Quaternion }>();
  for (const b of bones.values()) {
    rest.set(b, { at: b.getWorldPosition(v()), turn: b.getWorldQuaternion(new THREE.Quaternion()), local: b.quaternion.clone() });
  }
  const restAt = (name: string) => rest.get(bone(name))!.at;
  const between = (from: string, to: string) => restAt(to).clone().sub(restAt(from));
  const lengthOf = (from: string, to: string) => between(from, to).length();

  // The cap and glasses, made to fit this head and carried by its bone.
  {
    let [wide, front, back, top] = [0, -9, 9, 0];
    const p = v();
    for (const mesh of meshes) {
      const points = mesh.geometry.getAttribute('position');
      for (let i = 0; i < points.count; i++) {
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).divideScalar(scale);
        top = Math.max(top, p.y);
        if (p.y < eyes + 0.035 || p.y > eyes + 0.08) continue;
        [wide, front, back] = [Math.max(wide, Math.abs(p.x)), Math.max(front, p.z), Math.min(back, p.z)];
      }
    }
    const { hat, glasses } = createHeadgear(cap, brim);
    const [across, high, deep] = [(wide + 0.011) / 0.118, (top + 0.012 - eyes) / 0.145, (front - back + 0.024) / 0.261];
    hat.scale.set(across, high, deep);
    glasses.scale.set(across * 0.94, 1, deep);
    glasses.position.z = -0.008;
    const middle = v(0, eyes - 0.018, (front + back) / 2 + 0.01 * deep);
    const gear = new THREE.Group();
    hat.position.set(0, 0.018 * (1 - high), 0);
    gear.add(hat, glasses);
    // Today's head looks along -z, and the models along +z.
    gear.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(middle).premultiply(new THREE.Matrix4().makeScale(scale, scale, scale)));
    figure.add(gear);
    figure.updateMatrixWorld(true);
    bone('head').attach(gear);
  }

  const parentTurn = (b: THREE.Object3D): THREE.Quaternion =>
    b.parent === figure || !b.parent ? new THREE.Quaternion() : parentTurn(b.parent).multiply(b.parent.quaternion);
  const place = (b: THREE.Object3D): THREE.Vector3 => {
    const at = b.position.clone();
    for (let p = b.parent; p && p !== figure; p = p.parent) at.multiply(p.scale).applyQuaternion(p.quaternion).add(p.position);
    return at;
  };
  /** Turns a bone from how it rests by `turn`, whatever its parents do. */
  const turnBone = (name: string, turn: THREE.Quaternion) => {
    const b = bone(name);
    b.quaternion.copy(parentTurn(b).invert().multiply(turn).multiply(rest.get(b)!.turn));
  };
  const swing = (name: string, restAlong: THREE.Vector3, restSide: THREE.Vector3, along: THREE.Vector3, side: THREE.Vector3) =>
    turnBone(name, frame(along, side).multiply(frame(restAlong, restSide).invert()));

  const AHEAD = v(0, 0, 1);
  const restHips = restAt('thigh_l').clone().add(restAt('thigh_r')).multiplyScalar(0.5);
  const restTorso = restAt('neck_01').clone().sub(restHips).setX(0);
  const pelvisFromHips = restAt('pelvis').clone().sub(restHips);
  const pelvis = bone('pelvis');
  const rootTurn = parentTurn(pelvis).invert();
  const rootAt = place(pelvis.parent!);
  const rootScale = pelvis.parent!.getWorldScale(v());

  const arms = ['l', 'r'].map((s) => {
    const upper = between(`upperarm_${s}`, `lowerarm_${s}`);
    const lower = between(`lowerarm_${s}`, `hand_${s}`);
    const line = upper.clone().add(lower).normalize();
    // Where the resting elbow stands out to, which the joint is made for.
    const elbow = upper.clone().addScaledVector(line, -upper.dot(line)).normalize();
    const fingers = between(`hand_${s}`, `middle_01_${s}`);
    const knuckles = between(`pinky_01_${s}`, `index_01_${s}`);
    const palm = v().crossVectors(fingers, knuckles).multiplyScalar(s === 'l' ? 1 : -1).normalize();
    const curl = (names: string[], along: THREE.Vector3, angles: number[]) => {
      const axis = v().crossVectors(along, palm).normalize();
      names.forEach((name, i) => {
        const b = bones.get(name);
        if (!b) return;
        const { turn, local } = rest.get(b)!;
        b.quaternion.copy(local).multiply(new THREE.Quaternion().setFromAxisAngle(axis.clone().applyQuaternion(turn.clone().invert()), angles[i]!));
      });
    };
    for (const f of FINGERS) curl([1, 2, 3].map((n) => `${f}_0${n}_${s}`), fingers, [1.05, 1.45, 0.9]);
    curl([1, 2, 3].map((n) => `thumb_0${n}_${s}`), between(`thumb_01_${s}`, `thumb_03_${s}`), [0, 0.25, 0.3]);
    return { s, upper, lower, elbow, fingers, knuckles };
  });

  const armLength = arms[0]!.upper.length() + arms[0]!.lower.length();
  const thigh = lengthOf('thigh_l', 'calf_l');
  const calf = lengthOf('calf_l', 'foot_l');
  /** Between the wrist and the middle of the closed hand. */
  const PALM = arms[0]!.fingers.length() * 0.92;

  /** Where the middle joint of a limb goes, drawn towards `by`. */
  const bendAt = (from: THREE.Vector3, to: THREE.Vector3, a: number, b: number, by: THREE.Vector3) => {
    const line = to.clone().sub(from);
    const d = Math.min(line.length(), (a + b) * 0.998);
    line.normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    const side = by.clone().sub(from);
    side.addScaledVector(line, -side.dot(line)).normalize();
    return { joint: from.clone().addScaledVector(line, along).addScaledVector(side, Math.sqrt(Math.max(0, a * a - along * along))), side };
  };

  return {
    figure,
    meshes,
    dress({ main, accent, pale }: SailColours) {
      for (const m of [materials.shirt!, cap]) m.color.set(main);
      materials.stripe!.color.set(pale);
      brim.color.set(accent);
    },
    pose(j: Joints) {
      const hips = j.hips.clone();
      hips.y += raise;
      const chest = j.chest.clone();
      chest.y += raise;
      const DECK = 0.108;
      const ankles = j.sides.map(({ ankle }) => ankle.clone().setY(ankle.y - 0.2 + DECK + restAt('foot_l').y));

      const hands = j.sides.map(({ grip, onMast }, i) => {
        // Knuckles in line with what is held: index fingers towards each other on the boom, and up on the mast.
        const inwards = j.shoulders.clone().multiplyScalar(i === 0 ? 1 : -1);
        const boom = j.boom.clone().multiplyScalar(Math.sign(j.boom.dot(inwards)) || 1);
        const knuckles = boom.lerp(j.mast, onMast).normalize();
        const fingers = j.facing.clone().addScaledVector(UP, 0.7 * (1 - onMast));
        // Around the mast the palms come from their own sides.
        fingers.addScaledVector(inwards, 0.6 * onMast).addScaledVector(knuckles, -fingers.dot(knuckles)).normalize();
        const back = v().crossVectors(knuckles, fingers).multiplyScalar(i === 0 ? 1 : -1);
        const wrist = grip.clone().addScaledVector(fingers, -PALM).addScaledVector(back, 0.026);
        return { wrist, fingers, knuckles };
      });

      // The body comes along where an arm or leg can't reach.
      for (let round = 0; round < 6; round++) {
        const torso = chest.clone().sub(hips);
        swing('pelvis', restTorso, AHEAD, torso, j.facing);
        const turn = frame(torso, j.facing).multiply(frame(restTorso, AHEAD).invert());
        const at = hips.clone().add(pelvisFromHips.clone().applyQuaternion(turn));
        pelvis.position.copy(at.sub(rootAt).applyQuaternion(rootTurn).divide(rootScale));
        for (const n of ['spine_01', 'spine_02', 'spine_03']) turnBone(n, turn);
        ankles.forEach((ankle, i) => {
          const pull = ankle.clone().sub(place(bone(`thigh_${'lr'[i]}`)));
          const over = pull.length() - (thigh + calf) * 0.985;
          if (over > 0) hips.addScaledVector(pull.normalize(), over);
        });
        hands.forEach(({ wrist }, i) => {
          const pull = wrist.clone().sub(place(bone(`upperarm_${'lr'[i]}`)));
          const over = pull.length() - armLength * 0.985;
          if (over > 0) chest.addScaledVector(pull.normalize(), over * 0.8);
        });
      }

      const look = new THREE.Quaternion().setFromEuler(j.look).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI));
      const torsoTurn = frame(chest.clone().sub(hips), j.facing).multiply(frame(restTorso, AHEAD).invert());
      turnBone('neck_01', torsoTurn.clone().slerp(look, 0.45));
      turnBone('head', look);

      j.sides.forEach((side, i) => {
        const s = 'lr'[i]!;
        const hip = place(bone(`thigh_${s}`));
        const ankle = ankles[i]!;
        const leg = bendAt(hip, ankle, thigh, calf, side.knee);
        swing(`thigh_${s}`, between(`thigh_${s}`, `calf_${s}`), AHEAD, leg.joint.clone().sub(hip), leg.side);
        swing(`calf_${s}`, between(`calf_${s}`, `foot_${s}`), AHEAD, ankle.clone().sub(leg.joint), leg.side);
        swing(`foot_${s}`, UP, between(`foot_${s}`, `ball_${s}`), UP, side.toes);

        const { upper, lower, elbow, fingers, knuckles } = arms[i]!;
        const hand = hands[i]!;
        const shoulder = place(bone(`upperarm_${s}`));
        // Elbows hang down and a little outwards.
        const out = side.elbow.clone().addScaledVector(j.shoulders, (i === 0 ? -1 : 1) * 0.06);
        out.y -= 0.05;
        const arm = bendAt(shoulder, hand.wrist, upper.length(), lower.length(), out);
        swing(`upperarm_${s}`, upper, elbow, arm.joint.clone().sub(shoulder), arm.side);
        const reach = hand.wrist.clone().sub(arm.joint);
        // The forearm shares half the twist of the hand.
        const byElbow = frame(reach, arm.side).multiply(frame(lower, elbow).invert());
        const byHand = frame(reach, hand.knuckles).multiply(frame(lower, knuckles).invert());
        turnBone(`lowerarm_${s}`, byElbow.slerp(byHand, 0.5));
        swing(`hand_${s}`, fingers, knuckles, hand.fingers, hand.knuckles);
      });
    },
  };
}

type Loaded = Awaited<ReturnType<typeof loadModel>>;

/** The bodies to compare. Until one is loaded, or for `today`, today's windsurfer shows. */
export function createModels(today: THREE.Object3D, parent: THREE.Object3D) {
  const models = new Map<ModelName, Loaded>();
  let shown: ModelName = 'today';
  let colours: SailColours | undefined;
  const show = (name: ModelName) => {
    shown = name;
    today.visible = !models.has(name);
    for (const [key, { figure }] of models) figure.visible = key === name;
  };
  const ready = Promise.all(
    Object.entries(FITS).map(async ([name, fit]) => {
      const model = await loadModel(fit);
      models.set(name as ModelName, model);
      if (colours) model.dress(colours);
      parent.add(model.figure);
      show(shown);
    }),
  );
  return {
    ready,
    show,
    dress(sail: SailColours) {
      colours = sail;
      for (const model of models.values()) model.dress(sail);
    },
    pose(joints: Joints) {
      models.get(shown)?.pose(joints);
    },
    /** Triangles of each figure as it is drawn. */
    triangles() {
      const count = (root: THREE.Object3D) => {
        let sum = 0;
        root.traverse((o) => {
          if (o instanceof THREE.Mesh) sum += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3;
        });
        return sum;
      };
      return { today: count(today), ...Object.fromEntries([...models].map(([n, m]) => [n, count(m.figure)])) };
    },
  };
}
