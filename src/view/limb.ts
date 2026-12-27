import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const along = new THREE.Vector3();

/** A rounded rod that can be stretched between two points, and may be thinner at one end. */
export class Limb extends THREE.Mesh {
  private readonly ends: readonly THREE.Mesh[];

  constructor(startRadius: number, endRadius: number, material: THREE.Material) {
    super(new THREE.CylinderGeometry(endRadius, startRadius, 1, 14), material);
    this.ends = [startRadius, endRadius].map((radius, i) => {
      const end = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 10), material);
      end.position.y = i - 0.5;
      return end;
    });
    this.add(...this.ends);
  }

  stretch(from: THREE.Vector3, to: THREE.Vector3) {
    along.subVectors(to, from);
    const length = Math.max(along.length(), 0.001);
    this.position.addVectors(from, to).multiplyScalar(0.5);
    this.quaternion.setFromUnitVectors(UP, along.divideScalar(length));
    this.scale.set(1, length, 1);
    for (const end of this.ends) end.scale.y = 1 / length;
    return this;
  }
}
