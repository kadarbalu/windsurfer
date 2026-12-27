import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const along = new THREE.Vector3();

/** A rounded rod that can be stretched between two points. */
export class Limb extends THREE.Mesh {
  constructor(radius: number, material: THREE.Material) {
    super(new THREE.CylinderGeometry(radius, radius, 1, 10), material);
    const joint = new THREE.SphereGeometry(radius, 10, 8);
    this.start = new THREE.Mesh(joint, material);
    this.end = new THREE.Mesh(joint, material);
    this.start.position.y = -0.5;
    this.end.position.y = 0.5;
    this.add(this.start, this.end);
  }

  private readonly start: THREE.Mesh;
  private readonly end: THREE.Mesh;

  stretch(from: THREE.Vector3, to: THREE.Vector3) {
    along.subVectors(to, from);
    const length = Math.max(along.length(), 0.001);
    this.position.addVectors(from, to).multiplyScalar(0.5);
    this.quaternion.setFromUnitVectors(UP, along.divideScalar(length));
    this.scale.set(1, length, 1);
    this.start.scale.y = this.end.scale.y = 1 / length;
    return this;
  }
}
