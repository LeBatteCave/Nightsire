import * as THREE from "three";
import { terrainHeight } from "../world/Height";

export class FollowCamera {
  yaw = 0;
  pitch = 0.28;
  private readonly distance = 4.3;
  private readonly minPitch = -0.15;
  private readonly maxPitch = 1.05;
  private readonly sensitivity = 0.0022;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  applyLook(lookX: number, lookY: number): void {
    if (lookX === 0 && lookY === 0) return;
    this.yaw -= lookX * this.sensitivity;
    this.pitch += lookY * this.sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch, this.minPitch, this.maxPitch);
  }

  update(target: THREE.Vector3, lookHeight: number, dt: number): void {
    const focus = target.clone();
    focus.y += lookHeight;

    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    ).multiplyScalar(this.distance);

    const desired = focus.clone().add(offset);
    const ground = terrainHeight(desired.x, desired.z) + 0.45;
    if (desired.y < ground) desired.y = ground;

    const blend = 1 - Math.exp(-dt * 10);
    this.camera.position.lerp(desired, blend);
    this.camera.lookAt(focus);
  }

  snap(target: THREE.Vector3, lookHeight: number): void {
    this.camera.position.set(target.x, target.y + lookHeight, target.z);
    this.update(target, lookHeight, 1);
  }
}
