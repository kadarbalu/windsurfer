import * as THREE from 'three';
import { Limb } from './limb';

const FOOT_HEIGHT = 0.14;

/** The person riding the rig, posed each frame to hold the boom. */
export function createWindsurfer() {
  const figure = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xc98a5f, roughness: 0.8 });
  const wetsuit = new THREE.MeshStandardMaterial({ color: 0x17324d, roughness: 0.7 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 1 });

  const limb = (radius: number, material: THREE.Material) => {
    const part = new Limb(radius, material);
    figure.add(part);
    return part;
  };
  const sides = [0, 1].map(() => ({
    thigh: limb(0.075, wetsuit),
    shin: limb(0.055, skin),
    arm: limb(0.04, skin),
  }));
  const torso = limb(0.14, wetsuit);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), skin);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.133, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hair);
  head.add(cap);
  figure.add(head);

  const hips = new THREE.Vector3();
  const shoulders = new THREE.Vector3();
  const knee = new THREE.Vector3();
  const foot = new THREE.Vector3();
  const shoulder = new THREE.Vector3();

  return {
    figure,
    /**
     * `hands` are the two grips on the boom, front first, and `windward` points
     * away from the sail. `pull` is how hard the sail pulls, from 0 to 1.
     */
    pose(hands: readonly [THREE.Vector3, THREE.Vector3], windward: THREE.Vector3, pull: number) {
      const lean = 0.18 + 0.4 * pull;
      hips.set(windward.x * (0.12 + lean * 0.75), 0.92 - 0.1 * pull, 0.48 + windward.z * 0.12);
      shoulders.set(windward.x * (0.1 + lean * 1.25), 1.42 - 0.12 * pull, 0.4 + windward.z * 0.15);
      torso.stretch(hips, shoulders);
      head.position.copy(shoulders).add(shoulder.set(-windward.x * 0.05, 0.27, -0.05));

      sides.forEach(({ thigh, shin, arm }, i) => {
        const end = i === 0 ? -1 : 1;
        foot.set(windward.x * 0.16, FOOT_HEIGHT, 0.45 + end * 0.24);
        knee.addVectors(hips, foot).multiplyScalar(0.5);
        knee.x -= windward.x * 0.07;
        knee.z += end * 0.06;
        thigh.stretch(hips, knee);
        shin.stretch(knee, foot);
        shoulder.copy(shoulders);
        shoulder.z += end * 0.17;
        arm.stretch(shoulder, hands[i]!);
      });
    },
  };
}
